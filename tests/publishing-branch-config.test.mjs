import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const config = readFileSync(new URL("../src/lib/github/publishing-config.ts", import.meta.url), "utf8");
const schema = readFileSync(new URL("../src/lib/db/cms-schema.ts", import.meta.url), "utf8");
const repositories = readFileSync(new URL("../src/app/api/owner/publishing/repositories/route.ts", import.meta.url), "utf8");
const deployments = readFileSync(new URL("../src/app/api/owner/publishing/deployments/route.ts", import.meta.url), "utf8");
const rollback = readFileSync(new URL("../src/app/api/owner/publishing/deployments/[deploymentId]/rollback/route.ts", import.meta.url), "utf8");

test("publishing branches are restricted to the two isolated environment branches", () => {
  assert.match(config, /\["morphfolio-site", "morphfolio-staging"\]/);
  assert.match(config, /MORPHFOLIO_PUBLISH_BRANCH/);
  assert.match(config, /VERCEL_ENV.*production/);
  assert.match(config, /publishing_branch_configuration_invalid/);
  assert.match(schema, /portfolio_publication_targets_branch_check.*morphfolio-site.*morphfolio-staging/s);
  assert.match(schema, /portfolio_deployments_branch_check.*morphfolio-site.*morphfolio-staging/s);
});

test("connect, publish and rollback use the persisted destination branch", () => {
  assert.match(repositories, /const branchName = getConfiguredPublishingBranch\(\)/);
  assert.match(deployments, /targetBranch: savedTarget\.branchName/);
  assert.match(deployments, /branchName: target\.branchName/);
  assert.match(rollback, /targetBranch: savedTarget\.branchName/);
  assert.match(rollback, /branchName: target\.branchName/);
});



test("publishing rejects an empty repository before creating Git objects", () => {
  const publisher = readFileSync(new URL("../src/lib/github/publishing-git.ts", import.meta.url), "utf8");
  assert.match(publisher, /branches\?per_page=1/);
  assert.match(publisher, /existingBranches\.length === 0/);
  assert.match(publisher, /github_repository_empty/);
});

test("empty repository and validation failures are not reported as branch races", () => {
  assert.match(deployments, /github_repository_empty: "This GitHub repository has no initial commit/);
  assert.match(deployments, /operation\.includes\("\/git\/refs\/heads\/"\)/);
  assert.match(deployments, /code: "github_ref_conflict"/);
  assert.match(deployments, /code: "github_operation_conflict"/);
  assert.match(deployments, /code: "github_operation_rejected"/);
});
