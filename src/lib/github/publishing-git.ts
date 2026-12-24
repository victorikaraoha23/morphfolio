import "server-only";

import { createHash } from "node:crypto";
import { z } from "zod";

import { getInstallationAccessToken, verifyPublishingInstallation } from "./app.ts";
import { isSupportedPublishingBranch } from "./publishing-config.ts";

const API = "https://api.github.com";
const MAX_FILES = 100;
const MAX_BYTES = 10 * 1024 * 1024;

type GitHubError = Error & { status?: number; apiMessage?: string; operation?: string };

async function githubRequest<T>(
  path: string,
  token: string,
  schema: z.ZodType<T>,
  method = "GET",
  body?: unknown
): Promise<T> {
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
  if (raw.length > 12_000_000) throw new Error("github_response_too_large");
  if (!response.ok) {
    let apiMessage = "";
    try {
      const payload = JSON.parse(raw) as { message?: unknown };
      if (typeof payload.message === "string") apiMessage = payload.message.slice(0, 300);
    } catch {
      // Keep the status-only diagnostic when GitHub does not return JSON.
    }
    const error = new Error(`github_api_${response.status}`) as GitHubError;
    error.status = response.status;
    error.apiMessage = apiMessage;
    error.operation = `${method} ${path}`;
    throw error;
  }
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { throw new Error("github_response_invalid"); }
  return schema.parse(parsed);
}

const repositorySchema = z.object({
  id: z.number().int().positive(),
  name: z.string().min(1),
  archived: z.boolean(),
  disabled: z.boolean().optional().default(false),
  owner: z.object({ id: z.number().int().positive(), login: z.string().min(1) })
});
const refSchema = z.object({ object: z.object({ sha: z.string().regex(/^[a-f0-9]{40}$/) }) });
const branchesSchema = z.array(z.object({ name: z.string().min(1) }));
const contentSchema = z.object({ path: z.string(), encoding: z.string(), content: z.string() });
const treeSchema = z.object({ sha: z.string().regex(/^[a-f0-9]{40}$/) });
const createdCommitSchema = z.object({ sha: z.string().regex(/^[a-f0-9]{40}$/) });
const emptySchema = z.object({ ref: z.string(), object: z.object({ sha: z.string() }).optional() });

async function verifyBranchOwnership(input: {
  owner: string;
  repo: string;
  branch: string;
  token: string;
  portfolioId: string;
}): Promise<{ formatVersion: 1; portfolioId: string; createdAt: string }> {
  let markerFile: z.infer<typeof contentSchema>;
  try {
    markerFile = await githubRequest(
      `/repos/${input.owner}/${input.repo}/contents/.morphfolio-site.json?ref=${encodeURIComponent(input.branch)}`,
      input.token,
      contentSchema
    );
  } catch (error) {
    if ((error as GitHubError)?.status === 404) throw new Error("branch_ownership_marker_missing_or_invalid");
    throw error;
  }
  if (markerFile.encoding !== "base64") throw new Error("branch_ownership_marker_missing_or_invalid");
  let marker: unknown;
  try {
    marker = JSON.parse(Buffer.from(markerFile.content.replace(/\\n/g, ""), "base64").toString("utf8"));
  } catch {
    throw new Error("branch_ownership_marker_missing_or_invalid");
  }
  const parsed = z.object({
    formatVersion: z.literal(1),
    portfolioId: z.string().uuid(),
    createdAt: z.string().min(1)
  }).safeParse(marker);
  if (!parsed.success) throw new Error("branch_ownership_marker_missing_or_invalid");
  if (parsed.data.portfolioId !== input.portfolioId) throw new Error("branch_not_owned");
  return parsed.data;
}

function isReferenceAlreadyExists(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const githubError = error as GitHubError;
  return (githubError.status === 409 || githubError.status === 422) &&
    /reference already exists|already exists/i.test(githubError.apiMessage ?? "");
}

function validateFiles(files: Record<string, string>): Array<{ path: string; content: string }> {
  const entries = Object.entries(files);
  if (!entries.length || entries.length > MAX_FILES - 3) throw new Error("artifact_file_limit_exceeded");
  let totalBytes = 0;
  const seen = new Set<string>();
  for (const [path, content] of entries) {
    if (!/^[a-zA-Z0-9._/-]{1,100}$/.test(path) || path.startsWith("/") ||
        path.split("/").some((part) => !part || part === "." || part === "..") ||
        path === ".morphfolio-site.json" || path === "manifest.json" || path === ".nojekyll" ||
        seen.has(path) || typeof content !== "string") {
      throw new Error("artifact_path_invalid");
    }
    seen.add(path);
    totalBytes += Buffer.byteLength(content, "utf8");
    if (totalBytes > MAX_BYTES) throw new Error("artifact_size_limit_exceeded");
  }
  return entries.map(([path, content]) => ({ path, content }));
}

export type PublishGitHubPagesInput = {
  installationId: number;
  repositoryId: number;
  repositoryOwner: string;
  repositoryName: string;
  expectedOwnerId: number;
  portfolioId: string;
  sourceRevisionNumber: number;
  templateId: string;
  branchName: string;
  files: Record<string, string>;
};

export async function publishToGitHubPages(input: PublishGitHubPagesInput) {
  if (!Number.isSafeInteger(input.repositoryId) || !Number.isSafeInteger(input.expectedOwnerId) ||
      !Number.isSafeInteger(input.installationId) || input.sourceRevisionNumber < 1 ||
      !/^[0-9a-f-]{36}$/i.test(input.portfolioId) ||
      !isSupportedPublishingBranch(input.branchName)) {
    throw new Error("publishing_input_invalid");
  }

  const entries = validateFiles(input.files);
  await verifyPublishingInstallation(input.installationId, input.expectedOwnerId);
  const token = await getInstallationAccessToken(input.installationId, {
    repositoryIds: [input.repositoryId],
    permissions: { contents: "write" }
  });
  const repository = await githubRequest(
    `/repositories/${input.repositoryId}`, token, repositorySchema
  );
  if (repository.id !== input.repositoryId || repository.owner.id !== input.expectedOwnerId) {
    throw new Error("destination_repository_identity_changed");
  }
  if (repository.archived || repository.disabled) throw new Error("destination_repository_unavailable");
  const owner = encodeURIComponent(repository.owner.login);
  const repo = encodeURIComponent(repository.name);
  const existingBranches = await githubRequest(
    `/repos/${owner}/${repo}/branches?per_page=1`, token, branchesSchema
  );
  if (existingBranches.length === 0) throw new Error("github_repository_empty");

  const branch = input.branchName;
  const refPath = `/repos/${owner}/${repo}/git/ref/heads/${branch}`;
  let previousCommitSha: string | null = null;
  let marker = {
    formatVersion: 1,
    portfolioId: input.portfolioId,
    createdAt: new Date().toISOString()
  };

  try {
    const ref = await githubRequest(refPath, token, refSchema);
    previousCommitSha = ref.object.sha;
    marker = await verifyBranchOwnership({ owner, repo, branch, token, portfolioId: input.portfolioId });
  } catch (error) {
    if ((error as GitHubError)?.status !== 404) throw error;
    previousCommitSha = null;
  }

  const manifestFiles = entries.map(({ path, content }) => ({
    path,
    sha256: createHash("sha256").update(content, "utf8").digest("hex")
  })).sort((a, b) => a.path.localeCompare(b.path));
  const manifest = {
    formatVersion: 1,
    templateId: input.templateId,
    sourceRevision: input.sourceRevisionNumber,
    files: manifestFiles
  };
  const manifestContent = JSON.stringify(manifest, null, 2);
  const artifactHash = createHash("sha256").update(manifestContent, "utf8").digest("hex");
  const allFiles = [
    ...entries,
    { path: ".morphfolio-site.json", content: JSON.stringify(marker, null, 2) },
    { path: "manifest.json", content: manifestContent },
    { path: ".nojekyll", content: "" }
  ];

  // Build a fresh root tree so files removed from the new artifact do not linger.
  const treeBody = {
    tree: allFiles.map(({ path, content }) => ({
      path,
      mode: "100644",
      type: "blob",
      content
    }))
  };
  const tree = await githubRequest(
    `/repos/${owner}/${repo}/git/trees`, token, treeSchema, "POST", treeBody
  );
  const createCommit = (parentSha: string | null) => githubRequest(
    `/repos/${owner}/${repo}/git/commits`,
    token,
    createdCommitSchema,
    "POST",
    {
      message: `Publish MorphFolio portfolio revision ${input.sourceRevisionNumber}`,
      tree: tree.sha,
      parents: parentSha ? [parentSha] : []
    }
  );
  let commit = await createCommit(previousCommitSha);

  if (previousCommitSha) {
    const currentRef = await githubRequest(refPath, token, refSchema);
    if (currentRef.object.sha !== previousCommitSha) throw new Error("github_ref_conflict");
    await githubRequest(
      `/repos/${owner}/${repo}/git/refs/heads/${branch}`,
      token,
      emptySchema,
      "PATCH",
      { sha: commit.sha, force: false }
    );
  } else {
    try {
      await githubRequest(
        `/repos/${owner}/${repo}/git/refs`,
        token,
        emptySchema,
        "POST",
        { ref: `refs/heads/${branch}`, sha: commit.sha }
      );
    } catch (error) {
      // A branch may have appeared after the initial 404. Recover only when
      // GitHub confirms that the ref already exists and its ownership marker
      // identifies this portfolio. Never force-update an existing ref.
      if (!isReferenceAlreadyExists(error)) throw error;
      const racedRef = await githubRequest(refPath, token, refSchema);
      await verifyBranchOwnership({ owner, repo, branch, token, portfolioId: input.portfolioId });
      const rebasedCommit = await createCommit(racedRef.object.sha);
      const latestRef = await githubRequest(refPath, token, refSchema);
      if (latestRef.object.sha !== racedRef.object.sha) throw new Error("github_ref_conflict");
      await githubRequest(
        `/repos/${owner}/${repo}/git/refs/heads/${branch}`,
        token,
        emptySchema,
        "PATCH",
        { sha: rebasedCommit.sha, force: false }
      );
      previousCommitSha = racedRef.object.sha;
      commit = rebasedCommit;
    }
  }

  return {
    branch,
    previousCommitSha,
    resultingCommitSha: commit.sha,
    artifactHash,
    fileCount: allFiles.length
  };
}
