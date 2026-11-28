import { NextRequest, NextResponse } from "next/server";
import {
  exchangeGitHubOAuthCode,
  fetchGitHubOwnerIdentity,
  githubOAuthCallbackUrl,
  safeEqualState
} from "@/lib/auth/github-oauth";
import { isConfiguredOwner, sealOwnerSession, setOwnerSessionCookie } from "@/lib/auth/session";

export const runtime = "nodejs";

function failure(request: NextRequest, reason: string) {
  const response = NextResponse.redirect(new URL(`/?auth=${encodeURIComponent(reason)}`, request.nextUrl.origin));
  response.cookies.set("morphfolio_oauth_state", "", { path: "/api/auth/github/callback", maxAge: 0 });
  return response;
}

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const code = searchParams.get("code");
  const state = searchParams.get("state");
  const expectedState = request.cookies.get("morphfolio_oauth_state")?.value;

  if (searchParams.has("error")) return failure(request, "cancelled");
  if (!code || !state || !expectedState || !safeEqualState(expectedState, state)) {
    return failure(request, "invalid_state");
  }

  try {
    const accessToken = await exchangeGitHubOAuthCode(code, githubOAuthCallbackUrl(request.nextUrl.origin));
    const identity = await fetchGitHubOwnerIdentity(accessToken);

    if (!isConfiguredOwner(identity.id, identity.login)) {
      return failure(request, "not_authorized");
    }

    const response = NextResponse.redirect(new URL("/?auth=success", request.nextUrl.origin));
    response.cookies.set("morphfolio_oauth_state", "", { path: "/api/auth/github/callback", maxAge: 0 });
    setOwnerSessionCookie(response, sealOwnerSession({
      githubUserId: String(identity.id),
      login: identity.login,
      ...(identity.avatar_url ? { avatarUrl: identity.avatar_url } : {})
    }));
    return response;
  } catch {
    return failure(request, "failed");
  }
}
