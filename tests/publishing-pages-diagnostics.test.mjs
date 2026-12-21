import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const page = readFileSync(new URL("../src/components/owner/publishing/publishing-deployments.tsx", import.meta.url), "utf8");
const route = readFileSync(new URL("../src/app/api/owner/publishing/pages/route.ts", import.meta.url), "utf8");

test("publishing UI explains each GitHub Pages configuration state separately", () => {
  for (const status of ["needs_setup", "misconfigured", "permission_required"]) {
    assert.match(page, new RegExp(`pages\\.status === "${status}"`));
  }
  assert.match(page, /GitHub Pages is not enabled yet/);
  assert.match(page, /GitHub Pages is using a different publishing source/);
  assert.match(page, /MorphFolio needs permission to check your website/);
  assert.match(page, /GitHub could not confirm your Pages settings/);
});

test("Pages diagnostics expose the actual source and a settings link on permission failures", () => {
  assert.match(page, /sourceBranch: string \\| null/);
  assert.match(page, /sourcePath: string \\| null/);
  assert.ok(page.includes("pages.sourceBranch"));
  assert.ok(page.includes("pages.sourcePath"));
  assert.match(route, /sourceBranch: null/);
  assert.match(route, /sourcePath: null/);
  assert.ok(route.includes("settingsUrl: `https://github.com/"));
});
