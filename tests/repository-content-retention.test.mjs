import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("repository analysis stores only selected evidence, never the full README body", async () => {
  const source = await readFile(new URL("../src/lib/github/content.ts", import.meta.url), "utf8");
  assert.match(source, /const MAX_README_CHARS = 20_000/);
  assert.match(source, /readmeSha: readme\.sha, readmeContent: null/);
  assert.match(source, /const evidence = buildEvidence\(metadata\.description, readme\.content\)/);
});
