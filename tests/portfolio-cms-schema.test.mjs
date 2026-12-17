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

test("CMS schema declares every normalized portfolio content table", () => {
  for (const table of cmsTables) {
    assert.match(schema, new RegExp(`pgTable\\("${table}"`));
    assert.match(migration, new RegExp(`CREATE TABLE ${table} \\(`));
  }
});

test("CMS tables are scoped to a portfolio and workspace", () => {
  const tableBlocks = schema.split("export const ").slice(1);
  for (const table of tableBlocks.filter((block) => cmsTables.some((name) => block.startsWith(name))) {
    assert.match(table, /portfolioId: uuid\("portfolio_id"\)\.notNull\(\)/);
    assert.match(table, /workspaceId: uuid\("workspace_id"\)\.notNull\(\)/);
    assert.match(table, /portfolioScope\(table\.portfolioId, table\.workspaceId\)/);
  }

  assert.match(migration, /FOREIGN KEY \(portfolio_id, workspace_id\) REFERENCES portfolios\(id, workspace_id\)/);
});

test("manual portfolio projects do not require a GitHub project source", () => {
  assert.match(schema, /sourceProjectId: uuid\("source_project_id"\)/);
  assert.match(migration, /source_project_id uuid,/);
  assert.match(migration, /FOREIGN KEY \(source_project_id, workspace_id\) REFERENCES projects\(id, workspace_id\)/);
});

test("page sections cannot reference a page from another portfolio or workspace", () => {
  assert.match(migration, /FOREIGN KEY \(page_id, portfolio_id, workspace_id\)[\s\S]*REFERENCES portfolio_pages\(id, portfolio_id, workspace_id\)/);
  assert.match(schema, /portfolio_sections_page_scope_fk/);
});

test("portfolio revisions are versioned, content-hashed snapshots", () => {
  assert.match(schema, /revisionNumber: integer\("revision_number"\)/);
  assert.match(schema, /snapshot: jsonb\("snapshot"\)/);
  assert.match(migration, /content_hash ~ '\^\[a-f0-9\]\{64\}\$'/);
  assert.match(migration, /portfolio_revisions_number_unique UNIQUE \(portfolio_id, revision_number\)/);
});

test("migration 0014 is registered exactly once after workspace integrity migration", () => {
  const entries = journal.entries.filter((entry) => entry.tag === "0014_portfolio_cms_foundation");
  assert.equal(entries.length, 1);
  assert.equal(entries[0].idx, 14);
  assert.equal(journal.entries.at(-2).tag, "0013_enforce_workspace_integrity");
  assert.equal(journal.entries.at(-1).tag, "0014_portfolio_cms_foundation");
});
