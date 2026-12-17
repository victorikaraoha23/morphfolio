import "server-only";

import { createSign } from "node:crypto";
import { z } from "zod";

const API = "https://api.github.com";
const VERSION = "2022-11-28";

const installationSchema = z.object({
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

const repositoriesSchema = z.object({
  total_count: z.number().int().nonnegative(),
  repositories: z.array(z.object({
    id: z.number().int().positive(),
    name: z.string().min(1),
    full_name: z.string().min(1),
    private: z.boolean(),
    visibility: z.enum(["public", "private", "internal"]).optional(),
    html_url: z.url(),
    archived: z.boolean(),
    disabled: z.boolean().optional().default(false),
    owner: z.object({ login: z.string().min(1), id: z.number().int().positive() })
  }))
});

export type PublishingRepository = z.infer<typeof repositoriesSchema>["repositories"][number];

function publishingAppConfig() {
  const appId = process.env.MORPHFOLIO_PUBLISHING_GITHUB_APP_ID?.trim();
  const privateKeyValue = process.env.MORPHFOLIO_PUBLISHING_GITHUB_APP_PRIVATE_KEY;
  const slug = process.env.MORPHFOLIO_PUBLISHING_GITHUB_APP_SLUG?.trim();

  if (!appId || !/^\d+$/.test(appId) || !privateKeyValue?.trim() || !slug || !/^[a-z0-9-]+$/i.test(slug)) {
    throw new Error("publishing_app_not_configured");
  }
  const privateKey = privateKeyValue.replace(/\\n/g, "\n");
  if (!privateKey.includes("-----BEGIN") || !privateKey.includes("PRIVATE KEY-----")) {
    throw new Error("publishing_app_key_invalid");
  }
  return { appId: Number(appId), privateKey, slug };
}

export function getPublishingAppInstallUrl(): string {
  const { slug } = publishingAppConfig();
  return `https://github.com/apps/${slug}/installations/new`;
}

function createPublishingAppJwt(): string {
  const { appId, privateKey } = publishingAppConfig();
  const now = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: "RS256", typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(JSON.stringify({ iat: now - 60, exp: now + 8 * 60, iss: appId })).toString("base64url");
  const unsigned = `${header}.${payload}`;
  const signer = createSign("RSA-SHA256");
  signer.update(unsigned);
  signer.end();
  return `${unsigned}.${signer.sign(privateKey).toString("base64url")}`;
}

async function apiJson<T>(path: string, token: string, schema: z.ZodType<T>): Promise<T> {
  const response = await fetch(`${API}${path}`, {
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": VERSION
    },
    cache: "no-store",
    signal: AbortSignal.timeout(15_000)
  });
  if (!response.ok) throw new Error(`github_api_${response.status}`);
  const raw = await response.text();
  if (raw.length > 2_000_000) throw new Error("github_response_too_large");
  let json: unknown;
  try { json = JSON.parse(raw); } catch { throw new Error("github_response_invalid"); }
  return schema.parse(json);
}

export async function verifyPublishingInstallation(installationId: number, expectedOwnerId: number) {
  if (!Number.isSafeInteger(installationId) || installationId <= 0 ||
      !Number.isSafeInteger(expectedOwnerId) || expectedOwnerId <= 0) {
    throw new Error("invalid_installation");
  }
  const config = publishingAppConfig();
  const installation = await apiJson(
    `/app/installations/${installationId}`,
    createPublishingAppJwt(),
    installationSchema
  );
  if (installation.app_id !== config.appId || installation.account.id !== expectedOwnerId ||
      installation.account.type !== "User" || installation.suspended_at) {
    throw new Error("installation_not_owned_or_active");
  }
  if (installation.permissions.metadata !== "read" || installation.permissions.contents !== "write") {
    throw new Error("publishing_permissions_insufficient");
  }
  return installation;
}

export async function createPublishingInstallationToken(installationId: number): Promise<string> {
  if (!Number.isSafeInteger(installationId) || installationId <= 0) throw new Error("invalid_installation");
  const tokenResponse = await apiJson(
    `/app/installations/${installationId}/access_tokens`,
    createPublishingAppJwt(),
    z.object({ token: z.string().min(1), expires_at: z.iso.datetime({ offset: true }) })
  );
  if (Date.parse(tokenResponse.expires_at) <= Date.now()) throw new Error("installation_token_expired");
  return tokenResponse.token;
}

export async function listPublishingRepositories(installationId: number): Promise<PublishingRepository[]> {
  const jwt = createPublishingAppJwt();
  const tokenResponse = await apiJson(
    `/app/installations/${installationId}/access_tokens`,
    jwt,
    z.object({ token: z.string().min(1), expires_at: z.iso.datetime({ offset: true }) })
  );
  if (Date.parse(tokenResponse.expires_at) <= Date.now()) throw new Error("installation_token_expired");
  const token = tokenResponse.token;
  const all: PublishingRepository[] = [];
  for (let page = 1; page <= 5; page += 1) {
    const batch = await apiJson(
      `/installation/repositories?per_page=100&page=${page}`,
      token,
      repositoriesSchema
    );
    all.push(...batch.repositories);
    if (batch.repositories.length < 100 || all.length >= batch.total_count) return all;
  }
  if (all.length >= 500) throw new Error("repository_selection_limit_exceeded");
  return all;
}

export function isPublishingAppConfigured(): boolean {
  try { publishingAppConfig(); return true; } catch { return false; }
}
