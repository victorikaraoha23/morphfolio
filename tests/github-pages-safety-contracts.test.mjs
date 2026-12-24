import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const repositoryRoute = read("../src/app/api/owner/publishing/repositories/route.ts");
const pagesRoute = read("../src/app/api/owner/publishing/pages/route.ts");
const pagesClient = read("../src/lib/github/pages.ts");
const publishRoute = read("../src/app/api/owner/publishing/deployments/route.ts");
const publisher = read("../src/lib/github/publishing-git.ts");
const rollbackRoute = read("../src/app/api/owner/publishing/deployments/[deploymentId]/rollback/route.ts");
const rollback = read("../src/lib/github/publishing-rollback.ts");

test("destination selection validates origin, payload, installation ownership, and repository ownership before saving", () => {
  assert.match(repositoryRoute, /isSameOriginRequest\(request\.headers\.get\("origin"\), request\.nextUrl\.origin\)/);
  assert.match(repositoryRoute, /z\.object\(\{ repositoryId: z\.number\(\)\.int\(\)\.positive\(\)/);
  assert.match(repositoryRoute, /verifyPublishingInstallation\(installationId, ownerId\)/);
  assert.match(repositoryRoute, /repository\.owner\.id !== ownerId/);
  assert.match(repositoryRoute, /repository\.archived \|\| repository\.disabled/);
  assert.match(repositoryRoute, /onConflictDoUpdate/);
  assert.match(repositoryRoute, /portfolioPublicationTargets\.workspaceId, session\.workspaceId/);
});

test("Pages preflight uses read-only scopes and classifies setup, permission, and source mismatch states", () => {
  assert.match(pagesClient, /permissions: \{ contents: "read", pages: "read" \}/);
  assert.match(pagesClient, /status: "needs_setup"/);
  assert.match(pagesClient, /status: "blocked"/);
  assert.match(pagesClient, /status: configured \? "configured" : "misconfigured"/);
  assert.match(pagesClient, /sourceBranch === expectedBranch && sourcePath === "\/"/);
  assert.doesNotMatch(pagesClient, /method: "POST"|method: "PATCH"|method: "PUT"|method: "DELETE"/);
  assert.match(pagesRoute, /inspectGitHubPages\(/);
  assert.match(pagesRoute, /pagesSetupStatus: databaseStatus/);
  assert.match(pagesRoute, /settingsUrl/);
});

test("publishing is restricted to a supported dedicated branch and refuses unowned branches", () => {
  assert.match(publisher, /isSupportedPublishingBranch\(input\.branchName\)/);
  assert.match(publisher, /\.morphfolio-site\.json/);
  assert.match(publisher, /parsed\.data\.portfolioId !== input\.portfolioId/);
  assert.match(publisher, /branch_not_owned/);
  assert.match(publisher, /branch_ownership_marker_missing_or_invalid/);
  assert.match(publisher, /const branch = input\.branchName/);
});

test("publisher checks the branch head again and never force-updates a ref", () => {
  assert.match(publisher, /const currentRef = await githubRequest\(refPath, token, refSchema\)/);
  assert.match(publisher, /currentRef\.object\.sha !== previousCommitSha/);
  assert.match(publisher, /\{ sha: commit\.sha, force: false \}/);
  assert.match(publisher, /latestRef\.object\.sha !== racedRef\.object\.sha/);
  assert.match(publisher, /\{ sha: rebasedCommit\.sha, force: false \}/);
  assert.doesNotMatch(publisher, /force: true/);
});

test("publish endpoint requires owner session, same-origin, idempotency, and a serialized deployment reservation", () => {
  assert.match(publishRoute, /getOwnerSession\(\)/);
  assert.match(publishRoute, /isSameOriginRequest/);
  assert.match(publishRoute, /idempotency-key/);
  assert.match(publishRoute, /\.for\("update"\)/);
  assert.match(publishRoute, /deployment_already_running/);
  assert.match(publishRoute, /publishToGitHubPages\(/);
  assert.match(publishRoute, /lastKnownGoodCommitSha: result\.resultingCommitSha/);
});

test("rollback is limited to the selected deployment and validates branch ownership and head concurrency", () => {
  assert.match(rollbackRoute, /getOwnerSession\(\)/);
  assert.match(rollbackRoute, /isSameOriginRequest/);
  assert.match(rollbackRoute, /portfolioDeployments\.workspaceId/);
  assert.match(rollbackRoute, /rollbackGitHubPages\(/);
  assert.match(rollback, /currentRef\.object\.sha !== input\.expectedCurrentCommitSha/);
  assert.match(rollback, /\.morphfolio-site\.json/);
  assert.match(rollback, /parsedMarker\.data\.portfolioId !== input\.portfolioId/);
  assert.match(rollback, /parents: \[currentRef\.object\.sha\]/);
  assert.match(rollback, /latestRef\.object\.sha !== input\.expectedCurrentCommitSha/);
  assert.match(rollback, /\{ sha: commit\.sha, force: false \}/);
  assert.doesNotMatch(rollback, /force: true/);
});
