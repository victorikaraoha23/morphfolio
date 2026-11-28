import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { githubOAuthCallbackUrl } from "@/lib/auth/github-oauth";

export const runtime = "nodejs";

export function GET(request: NextRequest) {
  const clientId = process.env.GITHUB_APP_CLIENT_ID?.trim();
  if (!clientId) {
    return NextResponse.json({ error: "GitHub sign-in is not configured." }, { status: 503 });
  }

  const state = randomBytes(32).toString("base64url");
  const authorizeUrl = new URL("https://github.com/login/oauth/authorize");
  authorizeUrl.searchParams.set("client_id", clientId);
  authorizeUrl.searchParams.set("redirect_uri", githubOAuthCallbackUrl(request.nextUrl.origin));
  authorizeUrl.searchParams.set("state", state);
  authorizeUrl.searchParams.set("allow_signup", "false");

  const response = NextResponse.redirect(authorizeUrl);
  response.cookies.set("morphfolio_oauth_state", state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/auth/github/callback",
    maxAge: 600
  });
  return response;
}
