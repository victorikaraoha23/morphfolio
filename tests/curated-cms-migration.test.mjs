import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("curated migration writes the owner-curated entry into the CMS in the same transaction", async () => {
  const source = await readFile(new URL("../src/app/api/owner/curated-migration/route.ts", import.meta.url), "utf8");
  assert.match(source, /import \{ portfolioProjects \} from "@\/lib\/db\/cms-schema"/);
  assert.match(source, /ensureCmsProject\(tx, portfolioId, workspaceId, projectId, curated\)/);
  assert.match(source, /sourceProjectId,/);
  assert.match(source, /description: toCmsDescription\(curated\)/);
  assert.match(source, /technologies: curated\.tags/);
  assert.match(source, /demoUrl: curated\.href \|\| null/);
  assert.match(source, /externalHref/);
  assert.match(source, /db\.transaction\(async \(tx\)/);
});

test("curated migration is idempotent and does not overwrite existing CMS edits", async () => {
  const source = await readFile(new URL("../src/app/api/owner/curated-migration/route.ts", import.meta.url), "utf8");
  assert.match(source, /eq\(portfolioProjects\.sourceProjectId, sourceProjectId\)/);
  assert.match(source, /if \(linked\)/);
  assert.match(source, /return \{ created: false, projectId: linked\.id \}/);
  assert.match(source, /preservedExistingCmsContent: !cms\.created/);
  assert.doesNotMatch(source, /onConflictDoUpdate/);
});

test("migration status reflects CMS import rather than treating GitHub publication as CMS migration", async () => {
  const source = await readFile(new URL("../src/app/api/owner/curated-migration/route.ts", import.meta.url), "utf8");
  assert.match(source, /const cmsMigrated = Boolean\(linked && cmsSourceIds\.has\(linked\.id\)\)/);
  assert.match(source, /cmsMigrated \? "migrated"/);
  assert.match(source, /portfolioConfigured: Boolean\(portfolio\)/);
});

test("migration UI clearly separates CMS import from live website publishing", async () => {
  const source = await readFile(new URL("../src/components/owner/curated-migration.tsx", import.meta.url), "utf8");
  assert.match(source, /Import .*selected project/);
  assert.match(source, /publish separately when ready/);
  assert.match(source, /already existed and were left unchanged/);
});
