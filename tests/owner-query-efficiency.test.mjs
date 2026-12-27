import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const cmsPage = await readFile(new URL("../src/app/owner/cms/page.tsx", import.meta.url), "utf8");
const activityPage = await readFile(new URL("../src/app/owner/activity/page.tsx", import.meta.url), "utf8");
const dbConfig = await readFile(new URL("../src/lib/db/index.ts", import.meta.url), "utf8");

test("CMS initial state is fetched in one workspace- and portfolio-scoped SQL round trip", () => {
  assert.equal((cmsPage.match(/db\.execute\(sql`/g) ?? []).length, 1);
  assert.match(cmsPage, /portfolio_id = \$\{portfolioId\} AND workspace_id = \$\{workspaceId\}/);
  assert.doesNotMatch(cmsPage, /portfolio_pages|portfolio_sections/);
  assert.match(cmsPage, /<PortfolioStudio[\s\S]*projectCount=\{projectRows\.length\}/);
  assert.doesNotMatch(cmsPage, /Promise\.all\(/);
  assert.doesNotMatch(cmsPage, /AS social_links,\\s*`/);
});

test("activity diagnostics use one bounded SQL round trip with workspace scoping", () => {
  assert.equal((activityPage.match(/db\.execute\(sql`/g) ?? []).length, 1);
  assert.match(activityPage, /background_jobs WHERE workspace_id = \$\{workspaceId\}/);
  assert.match(activityPage, /AS failed_jobs_total/);
  assert.match(activityPage, /Showing the latest/);
  assert.match(activityPage, /ORDER BY created_at DESC LIMIT 20/);
  assert.doesNotMatch(activityPage, /Promise\.all\(/);
});

test("query consolidation does not increase the per-instance database pool", () => {
  assert.match(dbConfig, /max:\s*1/);
});


test("activity page displays the total failed-job count separately from the bounded list", () => {
  assert.match(activityPage, /failed_jobs_total/);
  assert.match(activityPage, /const failedJobs = Number\(resultRow\.failed_jobs_total/);
  assert.match(activityPage, /LIMIT 10/);
  assert.match(activityPage, /Showing the latest/);
});
