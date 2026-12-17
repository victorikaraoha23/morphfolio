import "server-only";

import { createSign } from "node:crypto";
import { z } from "zod";

const GITHUB_API_BASE = "https://api.github.com";
const GITHUB_API_VERSION = "2022-11-28";
const TOKEN_REFRESH_SKEW_MS = 60_000;
const MAX_INSTALLATION_TOKEN_TTL_MS = 60 * 60 * 1000;

const installationTokenResponseSchema = z.object({
  token: z.string().min(1),
  expires_at: z.iso.datetime({ offset: true }),
  permissions: z.record(z.string(), z.string()).optional()
});

const repositorySchema = z.object({
  id: z.number().int().positive(),
  node_id: z.string(),
  name: z.string().min(1),
  full_name: z.string().min(1),
  private: z.boolean(),
  html_url: z.url(),
  description: z.string().nullable(),
  homepage: z.string().nullable().optional(),
  default_branch: z.string().min(1).nullable(),
  archived: z.boolean(),
  disabled: z.boolean().optional().default(false),
  fork: z.boolean(),
  visibility: z.enum(["public", "private", "internal"]).optional(),
  owner: z.object({
    login: z.string().min(1),
    id: z.number().int().positive(),
    type: z.enum(["User", "Organization"])
  })
});

const installationRepositoriesSchema = z.object({
  total_count: z.number().int().nonnegative(),
  repositories: z.array(repositorySchema)
});

export type GitHubInstallationRepository = z.infer<typeof repositorySchema>;

type CachedInstallationToken = {
  token: string;
  expiresAt: number;
};

const installationTokenCache = new Map<number, CachedInstallationToken>();

function getGitHubAppConfig() {
  const appId = process.env.GITHUB_APP_ID?.trim();
  const privateKeyValue = process.env.GITHUB_APP_PRIVATE_KEY;

  if (!appId || !/^\d+$/.test(appId)) {
    throw new Error("GITHUB_APP_ID must be a numeric GitHub App ID.");
  }

  if (!privateKeyValue?.trim()) {
    throw new Error("GITHUB_APP_PRIVATE_KEY is not configured.");
  }

  const privateKey = privateKeyValue.replace(/\\n/g, "\n");

  if (!privateKey.includes("-----BEGIN") || !privateKey.includes("PRIVATE KEY-----")) {
    throw new Error("GITHUB_APP_PRIVATE_KEY is not a valid PEM private key.");
  }

  return { appId, privateKey };
}

function createAppJwt(): string {
  const { appId, privateKey } = getGitHubAppConfig();
  const now = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: "RS256", typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(JSON.stringify({
    iat: now - 60,
    exp: now + 9 * 60,
    iss: appId
  })).toString("base64url");
  const unsignedToken = `${header}.${payload}`;
  const signer = createSign("RSA-SHA256");
  signer.update(unsignedToken);
  signer.end();

  return `${unsignedToken}.${signer.sign(privateKey).toString("base64url")}`;
}

async function githubRequest<T>(
  path: string,
  options: { method?: "GET" | "POST"; token: string; body?: unknown },
  schema: z.ZodType<T>
): Promise<T> {
  const response = await fetch(`${GITHUB_API_BASE}${path}`, {
    method: options.method ?? "GET",
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${options.token}`,
      "X-GitHub-Api-Version": GITHUB_API_VERSION,
      ...(options.body ? { "Content-Type": "application/json" } : {})
    },
    ...(options.body ? { body: JSON.stringify(options.body) } : {}),
    cache: "no-store",
    signal: AbortSignal.timeout(15_000)
  });

  if (!response.ok) {
    // Do not include response bodies: GitHub error payloads may contain sensitive context.
    throw new Error(`GitHub API request failed with status ${response.status}.`);
  }

  const payload: unknown = await response.json();
  return schema.parse(payload);
}

export type InstallationTokenScope = {
  repositoryIds?: number[];
  permissions?: Record<string, "read" | "write">;
};

/** Source sync defaults to cached read-only tokens; write tokens must be repository-scoped and are never cached. */
export async function getInstallationAccessToken(
  installationId: number,
  scope: InstallationTokenScope = { permissions: { contents: "read" } }
): Promise<string> {
  if (!Number.isSafeInteger(installationId) || installationId <= 0) {
    throw new Error("A valid GitHub installation ID is required.");
  }

  const permissions = scope.permissions ?? { contents: "read" as const };
  const hasWritePermission = Object.values(permissions).some((permission) => permission === "write");
  if (hasWritePermission && (!scope.repositoryIds?.length || scope.repositoryIds.some((id) => !Number.isSafeInteger(id) || id <= 0))) {
    throw new Error("A write token must be restricted to valid repository IDs.");
  }
  if (scope.repositoryIds && (scope.repositoryIds.length === 0 || new Set(scope.repositoryIds).size !== scope.repositoryIds.length)) {
    throw new Error("Installation token repository scope is invalid.");
  }
  const cacheable = !scope.repositoryIds && !hasWritePermission;
  const cached = cacheable ? installationTokenCache.get(installationId) : undefined;
  if (cached && cached.expiresAt - Date.now() > TOKEN_REFRESH_SKEW_MS) return cached.token;

  const jwt = createAppJwt();
  const requestBody = {
    ...(scope.repositoryIds ? { repository_ids: scope.repositoryIds } : {}),
    permissions
  };
  const tokenResponse = await githubRequest(
    `/app/installations/${installationId}/access_tokens`,
    { method: "POST", token: jwt, body: requestBody },
    installationTokenResponseSchema
  );

  const expiresAt = Date.parse(tokenResponse.expires_at);
  if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
    throw new Error("GitHub returned an invalid installation-token expiry.");
  }

  if (cacheable) {
    installationTokenCache.set(installationId, {
      token: tokenResponse.token,
      expiresAt: Math.min(expiresAt, Date.now() + MAX_INSTALLATION_TOKEN_TTL_MS)
    });
  }

  return tokenResponse.token;
}

export async function listInstallationRepositories(
  installationId: number
): Promise<GitHubInstallationRepository[]> {
  const token = await getInstallationAccessToken(installationId);
  const repositories: GitHubInstallationRepository[] = [];
  let page = 1;

  while (true) {
    const result = await githubRequest(
      `/installation/repositories?per_page=100&page=${page}`,
      { token },
      installationRepositoriesSchema
    );

    repositories.push(...result.repositories);

    if (result.repositories.length < 100 || repositories.length >= result.total_count) {
      break;
    }

    page += 1;
  }

  return repositories;
}

/** Clears only this process's cached token; useful when an installation is removed. */
export function invalidateInstallationAccessToken(installationId: number): void {
  installationTokenCache.delete(installationId);
}

const installationDetailsSchema = z.object({
  id: z.number().int().positive(),
  app_id: z.number().int().positive(),
  account: z.object({
    id: z.number().int().positive(),
    login: z.string().min(1),
    type: z.enum(["User", "Organization"])
  }),
  permissions: z.record(z.string(), z.string()),
  suspended_at: z.string().nullable().optional()
});

export type GitHubInstallationDetails = z.infer<typeof installationDetailsSchema>;

/** Fetches authoritative installation ownership and permission metadata using an App JWT. */

/** Lists active installations belonging to this GitHub App. */
export async function findOwnerInstallation(ownerGithubId: number): Promise<GitHubInstallationDetails | null> {
  if (!Number.isSafeInteger(ownerGithubId) || ownerGithubId <= 0) {
    throw new Error("A valid GitHub owner ID is required.");
  }

  const installations: GitHubInstallationDetails[] = [];
  for (let page = 1; page <= 10; page += 1) {
    const batch = await githubRequest(
      `/app/installations?per_page=100&page=${page}`,
      { token: createAppJwt() },
      z.array(installationDetailsSchema)
    );
    installations.push(...batch);
    if (batch.length < 100) break;
  }

  return installations.find((installation) =>
    installation.account.id === ownerGithubId &&
    installation.account.type === "User" &&
    !installation.suspended_at
  ) ?? null;
}

/** Uninstalls this GitHub App from an account using the App JWT. */
export async function uninstallGitHubAppInstallation(installationId: number): Promise<void> {
  if (!Number.isSafeInteger(installationId) || installationId <= 0) {
    throw new Error("A valid GitHub installation ID is required.");
  }
  const response = await fetch(`${GITHUB_API_BASE}/app/installations/${installationId}`, {
    method: "DELETE",
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${createAppJwt()}`,
      "X-GitHub-Api-Version": GITHUB_API_VERSION
    },
    cache: "no-store",
    signal: AbortSignal.timeout(15_000)
  });
  if (response.status !== 202 && response.status !== 404) {
    throw new Error(`GitHub App uninstall failed with status ${response.status}.`);
  }
  invalidateInstallationAccessToken(installationId);
}

export async function getInstallationDetails(installationId: number): Promise<GitHubInstallationDetails> {
  if (!Number.isSafeInteger(installationId) || installationId <= 0) {
    throw new Error("A valid GitHub installation ID is required.");
  }

  return githubRequest(
    `/app/installations/${installationId}`,
    { token: createAppJwt() },
    installationDetailsSchema
  );
}

/** Confirms the existing MorphFolio installation can publish for its authenticated owner. */
export async function verifyPublishingInstallation(installationId: number, expectedOwnerId: number) {
  const installation = await getInstallationDetails(installationId);
  if (!Number.isSafeInteger(expectedOwnerId) || expectedOwnerId <= 0 ||
      installation.account.id !== expectedOwnerId || installation.account.type !== "User" ||
      installation.suspended_at) throw new Error("installation_not_owned_or_active");
  if (installation.permissions.metadata !== "read" || installation.permissions.contents !== "write") {
    throw new Error("publishing_permissions_insufficient");
  }
  return installation;
}


const repositoryReadmeSchema = z.object({
  name: z.string().min(1).max(255),
  path: z.string().min(1).max(1_000),
  sha: z.string().regex(/^[a-f0-9]{40}$/i),
  size: z.number().int().nonnegative(),
  encoding: z.literal("base64"),
  content: z.string()
});
const repositoryHeadSchema = z.object({ commit: z.object({ sha: z.string().regex(/^[a-f0-9]{40}$/i) }) });

/** Fetches the README selected by GitHub for the specified branch, with a strict content limit. */
export async function getInstallationRepositoryReadme(
  installationId: number, owner: string, repository: string, ref: string
): Promise<{ path: string; sha: string; content: string } | null> {
  const token = await getInstallationAccessToken(installationId);
  const path = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}/readme?ref=${encodeURIComponent(ref)}`;
  const response = await fetch(`${GITHUB_API_BASE}${path}`, {
    headers: {
      Accept: "application/vnd.github+json", Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": GITHUB_API_VERSION
    },
    cache: "no-store", signal: AbortSignal.timeout(15_000)
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`github_readme_fetch_${response.status}`);
  const raw = await response.text();
  if (raw.length > 600_000) throw new Error("readme_response_too_large");
  let json: unknown;
  try { json = JSON.parse(raw); } catch { throw new Error("github_readme_response_invalid"); }
  const parsed = repositoryReadmeSchema.safeParse(json);
  if (!parsed.success) throw new Error("github_readme_response_invalid");
  if (parsed.data.size > 200_000) throw new Error("readme_too_large");
  const bytes = Buffer.from(parsed.data.content.replace(/\\s/g, ""), "base64");
  if (bytes.length > 200_000) throw new Error("readme_too_large");
  const content = bytes.toString("utf8");
  if (!content.trim()) throw new Error("readme_empty");
  return { path: parsed.data.path, sha: parsed.data.sha, content };
}

/** Resolves the current commit at the configured default branch. */
export async function getInstallationRepositoryHeadCommit(
  installationId: number, owner: string, repository: string, branch: string
): Promise<string> {
  const token = await getInstallationAccessToken(installationId);
  const path = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}/branches/${encodeURIComponent(branch)}`;
  const response = await fetch(`${GITHUB_API_BASE}${path}`, {
    headers: {
      Accept: "application/vnd.github+json", Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": GITHUB_API_VERSION
    },
    cache: "no-store", signal: AbortSignal.timeout(15_000)
  });
  if (!response.ok) throw new Error(`github_head_fetch_${response.status}`);
  const raw = await response.text();
  if (raw.length > 100_000) throw new Error("github_head_response_invalid");
  let json: unknown;
  try { json = JSON.parse(raw); } catch { throw new Error("github_head_response_invalid"); }
  const parsed = repositoryHeadSchema.safeParse(json);
  if (!parsed.success) throw new Error("github_head_response_invalid");
  return parsed.data.commit.sha;
}


/** Re-fetches current repository metadata before any content access or AI work. */
export async function getInstallationRepositoryMetadata(
  installationId: number, owner: string, repository: string
): Promise<GitHubInstallationRepository | null> {
  const token = await getInstallationAccessToken(installationId);
  const path = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}`;
  const response = await fetch(`${GITHUB_API_BASE}${path}`, {
    headers: {
      Accept: "application/vnd.github+json", Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": GITHUB_API_VERSION
    },
    cache: "no-store", signal: AbortSignal.timeout(15_000)
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`github_repository_fetch_${response.status}`);
  const raw = await response.text();
  if (raw.length > 250_000) throw new Error("github_repository_response_too_large");
  let json: unknown;
  try { json = JSON.parse(raw); } catch { throw new Error("github_repository_response_invalid"); }
  const parsed = repositorySchema.safeParse(json);
  if (!parsed.success) throw new Error("github_repository_response_invalid");
  return parsed.data;
}
