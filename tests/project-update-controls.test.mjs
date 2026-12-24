import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const repositoryRoute = readFileSync(new URL("../src/app/api/github/repositories/route.ts", import.meta.url), "utf8");
const repositoryUi = readFileSync(new URL("../src/components/owner/repository-manager.tsx", import.meta.url), "utf8");
const draftsRoute = readFileSync(new URL("../src/app/api/owner/drafts/route.ts", import.meta.url), "utf8");
const draftUi = readFileSync(new URL("../src/components/owner/draft-review.tsx", import.meta.url), "utf8");

test("published GitHub projects expose an owner-controlled automatic update preference", () => {
  assert.match(repositoryRoute, /automaticUpdatesEnabled: projects\.automaticUpdatesEnabled/);
  assert.match(repositoryRoute, /leftJoin\(projects/);
  assert.match(repositoryRoute, /automaticUpdatesEnabled: z\.boolean\(\)\.optional\(\)/);
  assert.match(repositoryRoute, /automaticUpdatesEnabled: parsed\.data\.automaticUpdatesEnabled/);
  assert.match(repositoryRoute, /project\.automatic_updates_paused/);
  assert.match(repositoryUi, /Pause automatic updates/);
  assert.match(repositoryUi, /Enable automatic updates/);
  assert.match(repositoryUi, /Updates need your review/);
});

test("paused published projects surface generated changes for owner review", () => {
  assert.match(draftsRoute, /eq\(projects\.publicationStatus, "published"\), eq\(projects\.automaticUpdatesEnabled, false\)/);
  assert.match(draftsRoute, /reviewType: draft\.publicationStatus === "published" \? "update" : "first_publish"/);
  assert.match(draftsRoute, /const latestDrafts = drafts\.filter/);
  assert.match(draftUi, /Review a project update/);
  assert.match(draftUi, /Publish update/);
  assert.match(draftUi, /Keep current version/);
});

test("manual project update publication locks and validates the last-known-good version", () => {
  const publishBranch = draftsRoute.slice(
    draftsRoute.indexOf('if (parsed.data.action === "publish_update")'),
    draftsRoute.indexOf('if (parsed.data.action === "discard_update")')
  );
  assert.match(publishBranch, /\.for\("update"\)/);
  assert.match(publishBranch, /automaticUpdatesEnabled/);
  assert.match(publishBranch, /repository\.visibility !== "public"/);
  assert.match(publishBranch, /last_known_good_version_missing/);
  assert.match(publishBranch, /status: "superseded"/);
  assert.match(publishBranch, /status: "published"/);
  assert.match(publishBranch, /currentPublishedVersionId: nextVersion\.id/);
  assert.match(publishBranch, /project\.update_published_after_review/);
  assert.match(publishBranch, /ne\(projectContentVersions\.id, nextVersion\.id\)/);
});

test("discarding a reviewed update preserves the currently published project", () => {
  const discardBranch = draftsRoute.slice(
    draftsRoute.indexOf('if (parsed.data.action === "discard_update")'),
    draftsRoute.indexOf('if (parsed.data.action === "approve")')
  );
  assert.match(discardBranch, /status: "rejected"/);
  assert.match(discardBranch, /project\.update_discarded_after_review/);
  assert.match(discardBranch, /eq\(projectContentVersions\.projectId, draft\.projectId\)/);
  assert.doesNotMatch(discardBranch, /publicationStatus:/);
});
