import { and, eq, gt, isNull } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { hashLoginToken, normalizeOwnerEmail } from "@/lib/auth/email";
import { sealOwnerSession, setOwnerSessionCookie } from "@/lib/auth/session";
import { getDatabase } from "@/lib/db";
import { ownerLoginChallenges } from "@/lib/db/schema";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("token") ?? "";
  if (!/^[A-Za-z0-9_-]{40,60}$/.test(token)) {
    return NextResponse.redirect(new URL("/sign-in?error=invalid-link", request.nextUrl.origin));
  }
  const url = new URL("/sign-in/verify", request.nextUrl.origin);
  url.searchParams.set("token", token);
  const response = NextResponse.redirect(url);
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (origin) {
    try {
      if (new URL(origin).origin !== request.nextUrl.origin) {
        return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
      }
    } catch {
      return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
    }
  }
  const body = await request.json().catch(() => null) as { token?: unknown } | null;
  const token = typeof body?.token === "string" ? body.token : "";
  if (!/^[A-Za-z0-9_-]{40,60}$/.test(token)) {
    return NextResponse.json({ error: "This sign-in link is invalid." }, { status: 400 });
  }

  const ownerEmail = process.env.MORPHFOLIO_OWNER_EMAIL?.trim();
  const githubUserId = process.env.MORPHFOLIO_OWNER_GITHUB_ID?.trim();
  const githubLogin = process.env.MORPHFOLIO_OWNER_GITHUB_LOGIN?.trim() || "owner";
  if (!ownerEmail || !githubUserId || !/^[0-9]+$/.test(githubUserId)) {
    return NextResponse.json({ error: "Owner sign-in is not fully configured." }, { status: 503 });
  }

  try {
    const db = getDatabase();
    const now = new Date();
    const [challenge] = await db.update(ownerLoginChallenges)
      .set({ consumedAt: now })
      .where(and(
        eq(ownerLoginChallenges.tokenHash, hashLoginToken(token)),
        eq(ownerLoginChallenges.email, normalizeOwnerEmail(ownerEmail)),
        isNull(ownerLoginChallenges.consumedAt),
        gt(ownerLoginChallenges.expiresAt, now)
      ))
      .returning({ email: ownerLoginChallenges.email });
    if (!challenge) return NextResponse.json({ error: "This sign-in link has expired or has already been used." }, { status: 410 });

    const response = NextResponse.json({ success: true, redirectTo: "/owner" });
    setOwnerSessionCookie(response, sealOwnerSession({
      githubUserId, login: githubLogin, email: normalizeOwnerEmail(challenge.email)
    }));
    return response;
  } catch {
    return NextResponse.json({ error: "We could not verify this sign-in link." }, { status: 500 });
  }
}
