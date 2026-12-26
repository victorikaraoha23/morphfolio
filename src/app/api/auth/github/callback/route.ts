import { NextRequest, NextResponse } from "next/server";
import {
  exchangeGitHubOAuthCode,
  fetchGitHubOwnerIdentity,
  githubOAuthCallbackUrl
} from "@/lib/auth/github-oauth";
import { isAuthorizedGitHubOwner, safeEqualState } from "@/lib/auth/oauth-security.mjs";
import {
  createDatabaseOwnerSession
} from "@/lib/auth/database-session";
import { sealOwnerSession, setOwnerSessionCookie, shouldUseDatabaseOwnerSessions } from "@/lib/auth/session";
import { normalizeOwnerEmail } from "@/lib/auth/email";

export const runtime = "nodejs";

const STATE_COOKIE = "morphfolio_github_oauth_state";

function signInRedirect(request: NextRequest, error: string) {
  const response = NextResponse.redirect(new URL(`/sign-in?error=${error}`, request.nextUrl.origin));
  response.cookies.set(STATE_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/auth/github/callback",
    maxAge: 0
  });
  return response;
}

export async function GET(request: NextRequest) {
  const providerError = request.nextUrl.searchParams.get("error");
  if (providerError) return signInRedirect(request, "github-auth-cancelled");

  const code = request.nextUrl.searchParams.get("code");
  const suppliedState = request.nextUrl.searchParams.get("state");
  const expectedState = request.cookies.get(STATE_COOKIE)?.value;
  if (!code || code.length > 2_048 || !suppliedState || !expectedState ||
      !safeEqualState(expectedState, suppliedState)) {
    return signInRedirect(request, "github-auth-invalid-state");
  }

  const configuredOwnerId = process.env.MORPHFOLIO_OWNER_GITHUB_ID?.trim();
  const configuredOwnerLogin = process.env.MORPHFOLIO_OWNER_GITHUB_LOGIN?.trim();
  const configuredOwnerEmail = process.env.MORPHFOLIO_OWNER_EMAIL?.trim();
  if (!configuredOwnerId || !/^[0-9]+$/.test(configuredOwnerId) || !configuredOwnerEmail) {
    return signInRedirect(request, "oauth-not-configured");
  }

  try {
    const redirectUri = githubOAuthCallbackUrl(request.nextUrl.origin);
    const accessToken = await exchangeGitHubOAuthCode(code, redirectUri);
    const identity = await fetchGitHubOwnerIdentity(accessToken);
    if (!isAuthorizedGitHubOwner(identity, configuredOwnerId, configuredOwnerLogin)) {
      return signInRedirect(request, "github-account-not-authorized");
    }

    const sessionInput = {
      githubUserId: String(identity.id),
      login: identity.login,
      email: normalizeOwnerEmail(configuredOwnerEmail),
      ...(identity.avatar_url ? { avatarUrl: identity.avatar_url } : {})
    };
    const sessionToken = shouldUseDatabaseOwnerSessions()
      ? await createDatabaseOwnerSession(sessionInput)
      : sealOwnerSession(sessionInput);

    const response = NextResponse.redirect(new URL("/owner/cms", request.nextUrl.origin));
    setOwnerSessionCookie(response, sessionToken);
    response.cookies.set(STATE_COOKIE, "", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/api/auth/github/callback",
      maxAge: 0
    });
    return response;
  } catch {
    return signInRedirect(request, "github-auth-failed");
  }
}
