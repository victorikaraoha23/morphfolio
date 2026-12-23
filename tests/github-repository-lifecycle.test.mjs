import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const webhook = await readFile(new URL("../src/app/api/webhooks/github/route.ts", import.meta.url), "utf8");
const inventory = await readFile(new URL("../src/lib/github/inventory.ts", import.meta.url), "utf8");
const manager = await readFile(new URL("../src/components/owner/repository-manager.tsx", import.meta.url), "utf8");

test("repository lifecycle webhooks use stable GitHub IDs and immediately withdraw ineligible pages", () => {
  assert.match(webhook, /eq\(repositories\.githubRepositoryId, BigInt\(githubRepositoryId\)\)/);
  assert.match(webhook, /action === "deleted" \|\| action === "privatized"/);
  assert.match(webhook, /isDeleted: true[\s\S]*isAccessible: false[\s\S]*repository_deleted/);
  assert.match(webhook, /visibility: "private"[\s\S]*repository_became_private/);
  assert.match(webhook, /unpublish_ineligible_project/);
  assert.match(webhook, /github_repository_deleted/);
  assert.match(webhook, /github_repository_made_private/);
});

test("inventory reconciliation follows repository identity across renames and marks removed access unavailable", () => {
  assert.match(inventory, /target: repositories\.githubRepositoryId/);
  assert.match(inventory, /fullName: sql`excluded\.full_name`/);
  assert.match(inventory, /notInArray\(repositories\.githubRepositoryId/);
  assert.match(inventory, /installation_access_removed/);
  assert.match(inventory, /triggerType,\s*status: "running"/);
});

test("repository manager explains unavailable projects and excludes them from the usable count", () => {
  assert.match(manager, /repo\.isDeleted \? "This repository was deleted on GitHub/);
  assert.match(manager, /installation_access_removed/);
  assert.match(manager, /repo.isAccessible && !repo.isDeleted && !repo.isDisabled/);
});

test("content sync cannot overwrite newer lifecycle state or persist evidence after consent changes", async () => {
  const content = await readFile(new URL("../src/lib/github/content.ts", import.meta.url), "utf8");
  assert.match(content, /eq\(repositories\.visibility, repository\.visibility\)[\s\S]*eq\(repositories\.privateAnalysisOptIn, repository\.privateAnalysisOptIn\)[\s\S]*eq\(repositories\.isDeleted, repository\.isDeleted\)/);
  assert.match(content, /repository_changed_during_sync/);
  assert.match(content, /tx\.select\(\{[\s\S]*privateAnalysisOptIn: repositories\.privateAnalysisOptIn[\s\S]*\}\)[\s\S]*\.for\("update"\)/);
  assert.match(content, /if \(!freshRepository \|\|[\s\S]*freshRepository\.visibility !== "public"[\s\S]*freshRepository\.privateAnalysisOptIn/);
  assert.match(content, /tx\.insert\(repositorySnapshots\)/);
});
