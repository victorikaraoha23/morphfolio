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

  const ownerEmail = process.env.MORPHFOLIO_OWNER_EMAIL?.trim();
  const githubUserId = process.env.MORPHFOLIO_OWNER_GITHUB_ID?.trim();
  const githubLogin = process.env.MORPHFOLIO_OWNER_GITHUB_LOGIN?.trim();
  if (!ownerEmail || !githubUserId || !/^[0-9]+$/.test(githubUserId) || !githubLogin) {
    return NextResponse.redirect(new URL("/sign-in?error=not-configured", request.nextUrl.origin));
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
    if (!challenge) {
      return NextResponse.redirect(new URL("/sign-in?error=expired-link", request.nextUrl.origin));
    }

    const response = NextResponse.redirect(new URL("/owner", request.nextUrl.origin));
    setOwnerSessionCookie(response, sealOwnerSession({
      githubUserId, login: githubLogin, email: normalizeOwnerEmail(challenge.email)
    }));
    return response;
  } catch {
    return NextResponse.redirect(new URL("/sign-in?error=verification-failed", request.nextUrl.origin));
  }
}
