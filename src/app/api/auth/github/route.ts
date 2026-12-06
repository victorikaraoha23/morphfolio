import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { githubOAuthCallbackUrl } from "@/lib/auth/github-oauth";

export const runtime = "nodejs";

const STATE_COOKIE = "morphfolio_github_oauth_state";

export function GET(request: NextRequest) {
  const clientId = process.env.GITHUB_APP_CLIENT_ID?.trim();
  if (!clientId) {
    return NextResponse.redirect(new URL("/sign-in?error=oauth-not-configured", request.nextUrl.origin));
  }

  try {
    const state = randomBytes(32).toString("base64url");
    const redirectUri = githubOAuthCallbackUrl(request.nextUrl.origin);
    const authorizationUrl = new URL("https://github.com/login/oauth/authorize");
    authorizationUrl.searchParams.set("client_id", clientId);
    authorizationUrl.searchParams.set("redirect_uri", redirectUri);
    authorizationUrl.searchParams.set("scope", "read:user");
    authorizationUrl.searchParams.set("state", state);

    const response = NextResponse.redirect(authorizationUrl);
    response.cookies.set(STATE_COOKIE, state, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/api/auth/github/callback",
      maxAge: 10 * 60
    });
    return response;
  } catch {
    return NextResponse.redirect(new URL("/sign-in?error=oauth-not-configured", request.nextUrl.origin));
  }
}
