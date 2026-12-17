import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const root = new URL("../", import.meta.url);
const handler = readFileSync(new URL("../src/lib/cms/collection-handlers.ts", import.meta.url), "utf8");
const manager = readFileSync(new URL("../src/components/owner/cms/content-manager.tsx", import.meta.url), "utf8");
const collections = ["experience", "education", "skills", "social-links", "pages", "sections"];

test("all remaining CMS collections expose owner collection and item routes", () => {
  for (const collection of collections) {
    const base = new URL("../src/app/api/owner/cms/" + collection + "/", import.meta.url);
    const item = new URL("../src/app/api/owner/cms/" + collection + "/[id]/", import.meta.url);
    assert.ok(existsSync(new URL("route.ts", base)), "Missing collection route: " + collection);
    assert.ok(existsSync(new URL("route.ts", item)), "Missing item route: " + collection);
    assert.match(readFileSync(new URL("route.ts", base), "utf8"), /\bGET\b[\s\S]*\bPOST\b/);
    assert.match(readFileSync(new URL("route.ts", item), "utf8"), /\bPATCH\b[\s\S]*\bDELETE\b/);
  }
});

test("collection handlers derive tenant scope from the authenticated owner session", () => {
  assert.match(handler, /getOwnerSession\(\)/);
  assert.match(handler, /getPortfolioForWorkspace\(session\.workspaceId\)/);
  assert.match(handler, /eq\(columns\.portfolioId, owner\.portfolio\.id\)/);
  assert.match(handler, /eq\(columns\.workspaceId, owner\.session\.workspaceId\)/);
  assert.match(handler, /isSameOriginRequest\(/);
  assert.match(handler, /uuidPattern\.test\(id\)/);
  assert.doesNotMatch(handler, /body\.workspaceId|parsed\.data\.workspaceId/);
});

test("CMS dashboard provides CRUD forms for all remaining portfolio content types", () => {
  for (const label of ["Experience", "Education", "Skills", "Social links", "Pages", "Sections"]) {
    assert.ok(manager.includes('title="' + label + '"'), "Missing editor: " + label);
  }
  assert.match(manager, /method: editingId \? "PATCH" : "POST"/);
  assert.match(manager, /method: "DELETE"/);
  assert.match(manager, /JSON\.parse\(String\(value \|\| "\{\}"\)\)/);
});
