import "server-only";

import { z } from "zod";
import { getInstallationAccessToken } from "./app";

const API = "https://api.github.com";
const pagesSchema = z.object({
  html_url: z.string().url().optional(),
  status: z.string().optional(),
  source: z.object({
    branch: z.string().nullable().optional(),
    path: z.string().nullable().optional()
  }).nullable().optional()
});

async function request(path: string, token: string) {
  return fetch(`${API}${path}`, {
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28"
    },
    cache: "no-store",
    signal: AbortSignal.timeout(15_000)
  });
}

export type GitHubPagesStatus = {
  status: "configured" | "needs_setup" | "misconfigured" | "permission_required" | "blocked";
  branchExists: boolean;
  liveUrl: string | null;
  sourceBranch: string | null;
  sourcePath: string | null;
};

/** Read-only preflight. This function never creates branches or changes repository settings. */
export async function inspectGitHubPages(
  installationId: number,
  repositoryId: number,
  owner: string,
  repository: string,
  expectedBranch: string
): Promise<GitHubPagesStatus> {
  const token = await getInstallationAccessToken(installationId, {
    repositoryIds: [repositoryId],
    permissions: { contents: "read", pages: "read" }
  });
  const prefix = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}`;
  const [pagesResponse, branchResponse] = await Promise.all([
    request(`${prefix}/pages`, token),
    request(`${prefix}/git/ref/heads/${encodeURIComponent(expectedBranch)}`, token)
  ]);

  const branchExists = branchResponse.ok;
  if (!branchExists && branchResponse.status !== 404) {
    if (branchResponse.status === 403) {
      return { status: "blocked", branchExists: false, liveUrl: null, sourceBranch: null, sourcePath: null };
    }
    throw new Error(`github_branch_check_${branchResponse.status}`);
  }

  if (pagesResponse.status === 404) {
    return { status: "needs_setup", branchExists, liveUrl: null, sourceBranch: null, sourcePath: null };
  }
  if (pagesResponse.status === 403) {
    return { status: "blocked", branchExists, liveUrl: null, sourceBranch: null, sourcePath: null };
  }
  if (!pagesResponse.ok) throw new Error(`github_pages_check_${pagesResponse.status}`);

  const raw = await pagesResponse.text();
  if (raw.length > 100_000) throw new Error("github_pages_response_too_large");
  let json: unknown;
  try { json = JSON.parse(raw); } catch { throw new Error("github_pages_response_invalid"); }
  const parsed = pagesSchema.safeParse(json);
  if (!parsed.success) throw new Error("github_pages_response_invalid");

  const sourceBranch = parsed.data.source?.branch ?? null;
  const sourcePath = parsed.data.source?.path ?? null;
  const configured = sourceBranch === expectedBranch && sourcePath === "/";
  return {
    status: configured ? "configured" : "misconfigured",
    branchExists,
    liveUrl: parsed.data.html_url ?? null,
    sourceBranch,
    sourcePath
  };
}

/** Checks only whether the dedicated publishing branch exists, using Contents read. */
export async function checkPublishingBranchExists(
  installationId: number,
  repositoryId: number,
  owner: string,
  repository: string,
  branch: string
): Promise<boolean> {
  const token = await getInstallationAccessToken(installationId, {
    repositoryIds: [repositoryId],
    permissions: { contents: "read" }
  });
  const response = await request(
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repository)}/git/ref/heads/${encodeURIComponent(branch)}`,
    token
  );
  if (response.status === 404) return false;
  if (!response.ok) throw new Error(`github_branch_check_${response.status}`);
  return true;
}
