import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const schema = readFileSync(new URL("../src/lib/db/cms-schema.ts", import.meta.url), "utf8");
const migration = readFileSync(new URL("../drizzle/0014_portfolio_cms_foundation.sql", import.meta.url), "utf8");
const journal = JSON.parse(readFileSync(new URL("../drizzle/meta/_journal.json", import.meta.url), "utf8"));

const cmsTables = [
  "portfolio_profiles",
  "portfolio_projects",
  "portfolio_experiences",
  "portfolio_educations",
  "portfolio_skills",
  "portfolio_social_links",
  "portfolio_pages",
  "portfolio_sections",
  "portfolio_revisions"
];

function schemaBlock(tableName) {
  const start = schema.indexOf('pgTable("' + tableName + '"');
  assert.notEqual(start, -1, "Missing Drizzle table definition: " + tableName);
  const end = schema.indexOf("\n]);", start);
  assert.notEqual(end, -1, "Unclosed Drizzle table definition: " + tableName);
  return schema.slice(start, end + 4);
}

test("CMS schema declares every normalized portfolio content table", () => {
  for (const table of cmsTables) {
    assert.ok(schemaBlock(table));
    assert.ok(migration.includes("CREATE TABLE " + table + " ("));
  }
});

test("every CMS record is scoped to a portfolio and workspace", () => {
  for (const table of cmsTables) {
    const block = schemaBlock(table);
    assert.match(block, /portfolioId: uuid\("portfolio_id"\)\.notNull\(\)/);
    assert.match(block, /workspaceId: uuid\("workspace_id"\)\.notNull\(\)/);
    assert.match(block, /portfolioScope\("[^"]+", table\.portfolioId, table\.workspaceId\)/);
  }

  assert.match(migration, /FOREIGN KEY \(portfolio_id, workspace_id\) REFERENCES portfolios\(id, workspace_id\)/);
});

test("manual portfolio projects do not require a GitHub project source", () => {
  assert.match(schemaBlock("portfolio_projects"), /sourceProjectId: uuid\("source_project_id"\)/);
  assert.ok(migration.includes("source_project_id uuid,"));
  assert.match(migration, /FOREIGN KEY \(source_project_id, workspace_id\) REFERENCES projects\(id, workspace_id\)/);
  assert.match(schemaBlock("portfolio_projects"), /portfolio_projects_source_workspace_fk/);
});

test("page sections cannot reference a page from another portfolio or workspace", () => {
  assert.match(migration, /FOREIGN KEY \(page_id, portfolio_id, workspace_id\)[\s\S]*REFERENCES portfolio_pages\(id, portfolio_id, workspace_id\)/);
  assert.match(schemaBlock("portfolio_sections"), /portfolio_sections_page_scope_fk/);
});

test("portfolio revisions are versioned, content-hashed snapshots", () => {
  const revisionSchema = schemaBlock("portfolio_revisions");
  assert.match(revisionSchema, /revisionNumber: integer\("revision_number"\)/);
  assert.match(revisionSchema, /snapshot: jsonb\("snapshot"\)/);
  assert.match(migration, /content_hash ~ '\^\[a-f0-9\]\{64\}\$'/);
  assert.match(migration, /portfolio_revisions_number_unique UNIQUE \(portfolio_id, revision_number\)/);
  assert.match(migration, /CREATE TRIGGER portfolio_revisions_immutable_update/);
});

test("migration 0014 is registered exactly once after workspace integrity migration", () => {
  const entries = journal.entries.filter((entry) => entry.tag === "0014_portfolio_cms_foundation");
  assert.equal(entries.length, 1);
  assert.equal(entries[0].idx, 14);
  const pagesFoundation = journal.entries.find((entry) => entry.tag === "0015_github_pages_publishing_foundation");
  const repositoryUrlFix = journal.entries.find((entry) => entry.tag === "0016_fix_publication_repository_url_check");
  assert.equal(pagesFoundation?.idx, 15);
  assert.equal(repositoryUrlFix?.idx, 16);
  assert.ok(entries[0].idx < pagesFoundation.idx && pagesFoundation.idx < repositoryUrlFix.idx);
});

test("public snapshot generation filters ineligible GitHub sources and uses optimistic revisions", () => {
  const snapshot = readFileSync(new URL("../src/lib/cms/snapshot.ts", import.meta.url), "utf8");
  assert.match(snapshot, /eq\(repositories\.visibility, "public"\)/);
  assert.match(snapshot, /eq\(repositories\.isDeleted, false\)/);
  assert.match(snapshot, /eq\(repositories\.isAccessible, true\)/);
  assert.match(snapshot, /project\.sourceProjectId === null \|\| eligibleSourceIds\.has/);
  assert.match(snapshot, /\.for\("update"\)/);
  assert.match(snapshot, /PortfolioRevisionConflictError/);
  assert.match(snapshot, /createHash\("sha256"\)/);
});
