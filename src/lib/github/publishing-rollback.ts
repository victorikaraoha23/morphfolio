import "server-only";

import { z } from "zod";

import { getInstallationAccessToken, verifyPublishingInstallation } from "./app.ts";
import { isSupportedPublishingBranch } from "./publishing-config.ts";

const API = "https://api.github.com";

async function request<T>(path: string, token: string, schema: z.ZodType<T>, method = "GET", body?: unknown): Promise<T> {
  const response = await fetch(`${API}${path}`, {
    method,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      ...(body ? { "Content-Type": "application/json" } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    cache: "no-store",
    signal: AbortSignal.timeout(20_000)
  });
  const raw = await response.text();
  if (raw.length > 2_000_000) throw new Error("github_response_too_large");
  if (!response.ok) {
    const error = new Error(`github_api_${response.status}`);
    throw error;
  }
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { throw new Error("github_response_invalid"); }
  return schema.parse(parsed);
}

const repositorySchema = z.object({
  id: z.number().int().positive(),
  owner: z.object({ id: z.number().int().positive(), login: z.string().min(1) }),
  name: z.string().min(1),
  archived: z.boolean(),
  disabled: z.boolean().optional().default(false)
});
const refSchema = z.object({ object: z.object({ sha: z.string().regex(/^[a-f0-9]{40}$/) }) });
const contentSchema = z.object({ encoding: z.string(), content: z.string() });
const commitSchema = z.object({ tree: z.object({ sha: z.string().regex(/^[a-f0-9]{40}$/) }) });
const createdCommitSchema = z.object({ sha: z.string().regex(/^[a-f0-9]{40}$/) });
const updatedRefSchema = z.object({ ref: z.string() });

export type RollbackGitHubPagesInput = {
  installationId: number;
  repositoryId: number;
  expectedOwnerId: number;
  repositoryOwner: string;
  repositoryName: string;
  portfolioId: string;
  branchName: string;
  expectedCurrentCommitSha: string;
  restoreCommitSha: string;
};

export async function rollbackGitHubPages(input: RollbackGitHubPagesInput) {
  if (![input.installationId, input.repositoryId, input.expectedOwnerId].every(Number.isSafeInteger) ||
      !/^[0-9a-f-]{36}$/i.test(input.portfolioId) ||
      !/^[a-f0-9]{40}$/.test(input.expectedCurrentCommitSha) ||
      !/^[a-f0-9]{40}$/.test(input.restoreCommitSha) ||
      !isSupportedPublishingBranch(input.branchName)) {
    throw new Error("rollback_input_invalid");
  }

  await verifyPublishingInstallation(input.installationId, input.expectedOwnerId);
  const token = await getInstallationAccessToken(input.installationId, {
    repositoryIds: [input.repositoryId],
    permissions: { contents: "write" }
  });
  const repository = await request(
    `/repositories/${input.repositoryId}`, token, repositorySchema
  );
  if (repository.id !== input.repositoryId || repository.owner.id !== input.expectedOwnerId) {
    throw new Error("destination_repository_identity_changed");
  }
  if (repository.archived || repository.disabled) throw new Error("destination_repository_unavailable");

  const owner = encodeURIComponent(repository.owner.login);
  const repo = encodeURIComponent(repository.name);
  const branch = input.branchName;
  const refPath = `/repos/${owner}/${repo}/git/ref/heads/${branch}`;
  const currentRef = await request(refPath, token, refSchema);
  if (currentRef.object.sha !== input.expectedCurrentCommitSha) throw new Error("github_ref_conflict");

  // Verify that the current branch is still owned by this portfolio before restoring any tree.
  const markerFile = await request(
    `/repos/${owner}/${repo}/contents/.morphfolio-site.json?ref=${branch}`,
    token,
    contentSchema
  );
  if (markerFile.encoding !== "base64") throw new Error("branch_ownership_marker_missing_or_invalid");
  let marker: unknown;
  try {
    marker = JSON.parse(Buffer.from(markerFile.content.replace(/\s/g, ""), "base64").toString("utf8"));
  } catch {
    throw new Error("branch_ownership_marker_missing_or_invalid");
  }
  const parsedMarker = z.object({ formatVersion: z.literal(1), portfolioId: z.string().uuid() }).safeParse(marker);
  if (!parsedMarker.success || parsedMarker.data.portfolioId !== input.portfolioId) {
    throw new Error("branch_not_owned");
  }

  // The target commit is taken only from a successful deployment belonging to this portfolio.
  const restoreCommit = await request(
    `/repos/${owner}/${repo}/git/commits/${input.restoreCommitSha}`,
    token,
    commitSchema
  );
  const commit = await request(
    `/repos/${owner}/${repo}/git/commits`,
    token,
    createdCommitSchema,
    "POST",
    {
      message: "Restore previous MorphFolio portfolio deployment",
      tree: restoreCommit.tree.sha,
      parents: [currentRef.object.sha]
    }
  );

  // Re-check the branch head immediately before the non-force update.
  const latestRef = await request(refPath, token, refSchema);
  if (latestRef.object.sha !== input.expectedCurrentCommitSha) throw new Error("github_ref_conflict");
  await request(
    `/repos/${owner}/${repo}/git/refs/heads/${branch}`,
    token,
    updatedRefSchema,
    "PATCH",
    { sha: commit.sha, force: false }
  );

  return { branch, previousCommitSha: currentRef.object.sha, resultingCommitSha: commit.sha };
}
