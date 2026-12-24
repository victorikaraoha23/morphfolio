import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";

const { publishToGitHubPages } = await import("../../src/lib/github/publishing-git.ts");
const { rollbackGitHubPages } = await import("../../src/lib/github/publishing-rollback.ts");

const portfolioId = "11111111-1111-4111-8111-111111111111";
const currentSha = "a".repeat(40);
const restoreSha = "b".repeat(40);
const resultingSha = "c".repeat(40);
const treeSha = "d".repeat(40);
const ownerId = 7001;
const repositoryId = 4200;
const installationId = 7700;
const branch = "morphfolio-site";

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" }
  });
}

function setupGitHubMock(t, options = {}) {
  const originalFetch = globalThis.fetch;
  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  process.env.GITHUB_APP_ID = "12345";
  process.env.GITHUB_APP_PRIVATE_KEY = privateKey.export({ type: "pkcs8", format: "pem" }).toString();

  const requests = [];
  let branchReads = 0;
  const marker = {
    formatVersion: 1,
    portfolioId: options.markerPortfolioId ?? portfolioId,
    createdAt: "2026-01-01T00:00:00.000Z"
  };

  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input));
    const method = init.method ?? "GET";
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    requests.push({ method, path: url.pathname, search: url.search, body });

    if (url.pathname === `/app/installations/${installationId}` && method === "GET") {
      return json({
        id: installationId,
        app_id: 12345,
        account: { id: ownerId, login: "alice", type: "User" },
        permissions: { metadata: "read", contents: "write" },
        suspended_at: null
      });
    }
    if (url.pathname === `/app/installations/${installationId}/access_tokens` && method === "POST") {
      return json({
        token: "mock-installation-token",
        expires_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
        permissions: { contents: "write" }
      });
    }
    if (url.pathname === `/repositories/${repositoryId}` && method === "GET") {
      return json({
        id: repositoryId,
        name: "portfolio",
        archived: false,
        disabled: false,
        owner: { id: ownerId, login: "alice" }
      });
    }
    if (url.pathname === "/repos/alice/portfolio/branches" && method === "GET") {
      return json([{ name: "main" }]);
    }
    if (url.pathname === `/repos/alice/portfolio/git/ref/heads/${branch}` && method === "GET") {
      branchReads += 1;
      const changed = options.changeRefOnRead === branchReads;
      return json({ object: { sha: changed ? restoreSha : currentSha } });
    }
    if (url.pathname === "/repos/alice/portfolio/contents/.morphfolio-site.json" && method === "GET") {
      return json({
        path: ".morphfolio-site.json",
        encoding: "base64",
        content: Buffer.from(JSON.stringify(marker)).toString("base64")
      });
    }
    if (url.pathname === "/repos/alice/portfolio/git/trees" && method === "POST") {
      return json({ sha: treeSha });
    }
    if (url.pathname === "/repos/alice/portfolio/git/commits" && method === "POST") {
      return json({ sha: resultingSha });
    }
    if (url.pathname === `/repos/alice/portfolio/git/commits/${restoreSha}` && method === "GET") {
      return json({ tree: { sha: treeSha } });
    }
    if (url.pathname === `/repos/alice/portfolio/git/refs/heads/${branch}` && method === "PATCH") {
      return json({ ref: `refs/heads/${branch}`, object: { sha: resultingSha } });
    }

    return json({ message: `Unexpected mocked GitHub request: ${method} ${url.pathname}` }, 500);
  };

  t.after(() => {
    globalThis.fetch = originalFetch;
    delete process.env.GITHUB_APP_ID;
    delete process.env.GITHUB_APP_PRIVATE_KEY;
  });

  return requests;
}

const publishInput = {
  installationId,
  repositoryId,
  repositoryOwner: "alice",
  repositoryName: "portfolio",
  expectedOwnerId: ownerId,
  portfolioId,
  sourceRevisionNumber: 3,
  templateId: "folio-editorial",
  branchName: branch,
  files: { "index.html": "<!doctype html><title>Portfolio</title>" }
};

const rollbackInput = {
  installationId,
  repositoryId,
  expectedOwnerId: ownerId,
  repositoryOwner: "alice",
  repositoryName: "portfolio",
  portfolioId,
  branchName: branch,
  expectedCurrentCommitSha: currentSha,
  restoreCommitSha: restoreSha
};

function repositoryWrites(requests) {
  return requests.filter(({ path, method }) =>
    path.startsWith("/repos/alice/portfolio/") && ["POST", "PATCH", "PUT", "DELETE"].includes(method)
  );
}

test("publishing creates a new artifact commit and advances only the dedicated branch", async (t) => {
  const requests = setupGitHubMock(t);
  const result = await publishToGitHubPages(publishInput);

  assert.equal(result.branch, branch);
  assert.equal(result.previousCommitSha, currentSha);
  assert.equal(result.resultingCommitSha, resultingSha);
  assert.ok(result.artifactHash);
  const writes = repositoryWrites(requests);
  assert.deepEqual(writes.map(({ method, path }) => [method, path]), [
    ["POST", "/repos/alice/portfolio/git/trees"],
    ["POST", "/repos/alice/portfolio/git/commits"],
    ["PATCH", `/repos/alice/portfolio/git/refs/heads/${branch}`]
  ]);
  assert.equal(writes.at(-1).body.force, false);
  assert.equal(writes.at(-1).body.sha, resultingSha);
  assert.ok(!requests.some(({ path }) => path.includes("/refs/heads/main")));
});

test("publishing refuses a branch owned by another portfolio before creating Git objects", async (t) => {
  const requests = setupGitHubMock(t, { markerPortfolioId: "22222222-2222-4222-8222-222222222222" });

  await assert.rejects(publishToGitHubPages(publishInput), /branch_not_owned/);
  assert.deepEqual(repositoryWrites(requests), []);
});

test("publishing detects a changed branch head and does not update the ref", async (t) => {
  const requests = setupGitHubMock(t, { changeRefOnRead: 2 });

  await assert.rejects(publishToGitHubPages(publishInput), /github_ref_conflict/);
  assert.ok(repositoryWrites(requests).some(({ path }) => path.endsWith("/git/trees")));
  assert.ok(repositoryWrites(requests).some(({ path }) => path.endsWith("/git/commits")));
  assert.ok(!repositoryWrites(requests).some(({ method }) => method === "PATCH"));
});

test("rollback restores the selected successful commit using a new non-force commit", async (t) => {
  const requests = setupGitHubMock(t);
  const result = await rollbackGitHubPages(rollbackInput);

  assert.equal(result.branch, branch);
  assert.equal(result.previousCommitSha, currentSha);
  assert.equal(result.resultingCommitSha, resultingSha);
  const writes = repositoryWrites(requests);
  assert.deepEqual(writes.map(({ method, path }) => [method, path]), [
    ["POST", "/repos/alice/portfolio/git/commits"],
    ["PATCH", `/repos/alice/portfolio/git/refs/heads/${branch}`]
  ]);
  assert.deepEqual(writes[0].body.parents, [currentSha]);
  assert.equal(writes[1].body.force, false);
  assert.ok(!requests.some(({ path }) => path.includes("/refs/heads/main")));
});

test("rollback detects a concurrent branch update and leaves the ref untouched", async (t) => {
  const requests = setupGitHubMock(t, { changeRefOnRead: 2 });

  await assert.rejects(rollbackGitHubPages(rollbackInput), /github_ref_conflict/);
  assert.ok(repositoryWrites(requests).some(({ path }) => path.endsWith("/git/commits")));
  assert.ok(!repositoryWrites(requests).some(({ method }) => method === "PATCH"));
});
