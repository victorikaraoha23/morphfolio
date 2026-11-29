import { and, count, eq, gt } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { createLoginToken, hashLoginToken, normalizeOwnerEmail, sendOwnerLoginEmail } from "@/lib/auth/email";
import { getDatabase } from "@/lib/db";
import { ownerLoginChallenges } from "@/lib/db/schema";

export const runtime = "nodejs";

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

  const ownerEmail = process.env.MORPHFOLIO_OWNER_EMAIL?.trim();
  if (!ownerEmail || !process.env.RESEND_API_KEY?.trim() || !process.env.MORPHFOLIO_EMAIL_FROM?.trim()) {
    return NextResponse.json({ error: "Email sign-in is not configured yet. Owner email delivery settings are required." }, { status: 503 });
  }

  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (contentLength > 2048) return NextResponse.json({ error: "Request is too large." }, { status: 413 });
  const body = await request.json().catch(() => null) as { email?: unknown } | null;
  if (!body || typeof body.email !== "string" || body.email.length > 320) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }
  const email = normalizeOwnerEmail(body.email);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }

  const accepted = NextResponse.json({ success: true, message: "If this address is authorized, a sign-in link will arrive shortly." });
  if (email !== normalizeOwnerEmail(ownerEmail)) return accepted;

  try {
    const db = getDatabase();
    const since = new Date(Date.now() - 15 * 60 * 1000);
    const [recent] = await db.select({ total: count() }).from(ownerLoginChallenges)
      .where(and(eq(ownerLoginChallenges.email, email), gt(ownerLoginChallenges.createdAt, since)));
    if ((recent?.total ?? 0) >= 3) return accepted;

    const token = createLoginToken();
    const now = new Date();
    const [challenge] = await db.insert(ownerLoginChallenges).values({
      email, tokenHash: hashLoginToken(token), expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      requestIpHash: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ? hashLoginToken(request.headers.get("x-forwarded-for")!.split(",")[0].trim()) : null
    }).returning({ id: ownerLoginChallenges.id });
    if (!challenge) throw new Error("Could not create login challenge.");

    const baseUrl = process.env.NEXT_PUBLIC_APP_URL?.trim() || request.nextUrl.origin;
    const verificationUrl = new URL("/api/auth/email/verify", baseUrl);
    verificationUrl.searchParams.set("token", token);
    try {
      await sendOwnerLoginEmail(email, verificationUrl.toString());
    } catch (error) {
      await db.update(ownerLoginChallenges).set({ consumedAt: now }).where(eq(ownerLoginChallenges.id, challenge.id));
      throw error;
    }
    return accepted;
  } catch {
    return NextResponse.json({ error: "We could not send the sign-in email. Please try again later." }, { status: 502 });
  }
}
