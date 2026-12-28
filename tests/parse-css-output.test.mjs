import test from "node:test";
import assert from "node:assert/strict";
import { parseCssOutput } from "../src/lib/ai/parse-css-output.mjs";

test("keeps plain CSS unchanged", () => {
  const css = ".hero { display: grid; color: #111; }";
  assert.equal(parseCssOutput(css), css);
});

test("removes a complete CSS markdown fence", () => {
  assert.equal(parseCssOutput("```css\n.hero { display: grid; }\n```"), ".hero { display: grid; }");
});

test("rejects empty and incomplete fenced output", () => {
  assert.throws(() => parseCssOutput("   "), /empty/);
  assert.throws(() => parseCssOutput("```css\n.hero { color: red; }"), /incomplete Markdown fence/);
});
