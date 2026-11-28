import "server-only";

import { timingSafeEqual } from "node:crypto";
import { z } from "zod";

const tokenSchema = z.object({ access_token: z.string().min(1), token_type: z.string().optional() });
const userSchema = z.object({
  id: z.number().int().positive(),
  login: z.string().min(1),
  avatar_url: z.string().url().optional()
});

export type GitHubOwnerIdentity = z.infer<typeof userSchema>;

function oauthConfig() {
  const clientId = process.env.GITHUB_APP_CLIENT_ID?.trim();
  const clientSecret = process.env.GITHUB_APP_CLIENT_SECRET;
  if (!clientId || !clientSecret) throw new Error("GitHub App OAuth credentials are not configured.");
  return { clientId, clientSecret };
}

export function githubOAuthCallbackUrl(origin: string): string {
  const configuredOrigin = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (!configuredOrigin && process.env.NODE_ENV === "production") {
    throw new Error("NEXT_PUBLIC_APP_URL must be configured in production.");
  }

  const baseUrl = new URL(configuredOrigin || origin);
  if (process.env.NODE_ENV === "production" && baseUrl.protocol !== "https:") {
    throw new Error("The production GitHub OAuth callback URL must use HTTPS.");
  }

  return new URL("/api/auth/github/callback", baseUrl.origin).toString();
}

export function safeEqualState(expected: string, actual: string): boolean {
  const left = Buffer.from(expected);
  const right = Buffer.from(actual);
  return left.length === right.length && timingSafeEqual(left, right);
}

export async function exchangeGitHubOAuthCode(code: string, redirectUri: string): Promise<string> {
  const { clientId, clientSecret } = oauthConfig();
  const response = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: clientId,
      client_secret: clientSecret,
      code,
      redirect_uri: redirectUri
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(15_000)
  });
  if (!response.ok) throw new Error("GitHub OAuth token exchange failed.");
  const parsed = tokenSchema.safeParse(await response.json());
  if (!parsed.success) throw new Error("GitHub OAuth returned an invalid token response.");
  return parsed.data.access_token;
}

export async function fetchGitHubOwnerIdentity(accessToken: string): Promise<GitHubOwnerIdentity> {
  const response = await fetch("https://api.github.com/user", {
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${accessToken}`,
      "X-GitHub-Api-Version": "2022-11-28"
    },
    cache: "no-store",
    signal: AbortSignal.timeout(15_000)
  });
  if (!response.ok) throw new Error("GitHub owner identity lookup failed.");
  return userSchema.parse(await response.json());
}
