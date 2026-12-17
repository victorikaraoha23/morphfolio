import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const publisher = readFileSync(new URL("../src/lib/github/publishing-git.ts", import.meta.url), "utf8");
const route = readFileSync(new URL("../src/app/api/owner/publishing/deployments/route.ts", import.meta.url), "utf8");
const client = readFileSync(new URL("../src/components/owner/publishing/publishing-deployments.tsx", import.meta.url), "utf8");

test("publisher pins the destination by immutable repository ID and verifies installation ownership", () => {
  assert.match(publisher, /\/repositories\/\$\{input\.repositoryId\}/);
  assert.match(publisher, /verifyPublishingInstallation\(input\.installationId, input\.expectedOwnerId\)/);
  assert.match(publisher, /repository\.owner\.id !== input\.expectedOwnerId/);
  assert.match(publisher, /repository\.archived \|\| repository\.disabled/);
});

test("publisher refuses branches without a matching ownership marker", () => {
  assert.match(publisher, /\.morphfolio-site\.json/);
  assert.match(publisher, /parsed\.data\.portfolioId !== input\.portfolioId/);
  assert.match(publisher, /branch_not_owned/);
  assert.match(publisher, /branch_ownership_marker_missing_or_invalid/);
});

test("publisher creates a complete Git tree and commit before advancing the dedicated ref", () => {
  assert.match(publisher, /\/git\/trees/);
  assert.match(publisher, /\/git\/commits/);
  assert.match(publisher, /force: false/);
  assert.match(publisher, /refs\/heads\/\$\{BRANCH\}/);
  assert.doesNotMatch(publisher, /force: true/);
  assert.doesNotMatch(publisher, /base_tree/);
  assert.match(publisher, /const BRANCH = "morphfolio-site"/);
});

test("deployment endpoint requires owner auth, same-origin requests and explicit Pages confirmation", () => {
  assert.match(route, /getOwnerSession\(\)/);
  assert.match(route, /isSameOriginRequest/);
  assert.match(route, /pagesConfirmed: z\.literal\(true\)/);
  assert.match(route, /inArray\(portfolioDeployments\.status, \["queued", "running"\]\)/);
  assert.match(route, /lastKnownGoodCommitSha: result\.resultingCommitSha/);
});

test("dashboard requires explicit confirmation and shows deployment history", () => {
  assert.match(client, /I have enabled GitHub Pages/);
  assert.match(client, /Publish latest revision/);
  assert.match(client, /Deployment history/);
  assert.match(client, /Idempotency-Key/);
});


const appClient = readFileSync(new URL("../src/lib/github/app.ts", import.meta.url), "utf8");
const repositorySetup = readFileSync(new URL("../src/app/api/owner/publishing/repositories/route.ts", import.meta.url), "utf8");
const setupUi = readFileSync(new URL("../src/components/owner/publishing/publishing-setup.tsx", import.meta.url), "utf8");

test("one GitHub App issues read-only sync tokens and repository-scoped publishing tokens", () => {
  assert.match(appClient, /permissions: \{ contents: "read" \}/);
  assert.match(appClient, /repository_ids: scope\.repositoryIds/);
  assert.match(appClient, /permissions\s*$/m);
  assert.match(appClient, /if \(cacheable\)/);
  assert.match(publisher, /repositoryIds: \[input\.repositoryId\]/);
  assert.match(publisher, /permissions: \{ contents: "write" \}/);
  assert.doesNotMatch(publisher, /publishing-app/);
});

test("publishing reuses the authenticated workspace installation without a second App install flow", () => {
  assert.match(repositorySetup, /githubInstallations/);
  assert.match(repositorySetup, /verifyPublishingInstallation/);
  assert.match(setupUi, /Load connected repositories/);
  assert.doesNotMatch(setupUi, /installation-id|Install Publishing App/);
  assert.doesNotMatch(repositorySetup, /installation_id/);
});
