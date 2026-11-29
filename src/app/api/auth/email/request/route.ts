import { NextRequest, NextResponse } from "next/server";
import { isSameOriginRequest } from "@/lib/security/request-origin.mjs";
import { normalizeOwnerEmail } from "@/lib/auth/email";
import { sealOwnerSession, setOwnerSessionCookie } from "@/lib/auth/session";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request.headers.get("origin"), request.nextUrl.origin)) {
    return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  }

  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (contentLength > 2048) {
    return NextResponse.json({ error: "Request is too large." }, { status: 413 });
  }

  const body = await request.json().catch(() => null) as { email?: unknown } | null;
  if (!body || typeof body.email !== "string" || body.email.length > 320) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }

  const email = normalizeOwnerEmail(body.email);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }

  const ownerEmail = process.env.MORPHFOLIO_OWNER_EMAIL?.trim();
  const githubUserId = process.env.MORPHFOLIO_OWNER_GITHUB_ID?.trim();
  const githubLogin = process.env.MORPHFOLIO_OWNER_GITHUB_LOGIN?.trim() || "owner";

  if (!ownerEmail || !githubUserId || !/^[0-9]+$/.test(githubUserId)) {
    return NextResponse.json({ error: "Owner sign-in is not configured." }, { status: 503 });
  }

  if (email !== normalizeOwnerEmail(ownerEmail)) {
    return NextResponse.json({ error: "That email address is not authorized for owner access." }, { status: 401 });
  }

  const response = NextResponse.json({ success: true, redirectTo: "/owner" });
  setOwnerSessionCookie(response, sealOwnerSession({ githubUserId, login: githubLogin, email }));
  return response;
}
