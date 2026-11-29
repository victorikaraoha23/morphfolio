import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("Hausa locale defines every English message key", async () => {
  const source = await readFile(new URL("../src/lib/i18n.ts", import.meta.url), "utf8");
  const english = source.match(/  en: \{([\s\S]*?)\n  \},\n  fr:/)?.[1];
  const hausa = source.match(/  ha: \{([\s\S]*?)\n  \},\n};/)?.[1];
  assert.ok(english, "English dictionary must exist");
  assert.ok(hausa, "Hausa dictionary must exist");
  const keys = (dictionary) => [...dictionary.matchAll(/\b([A-Za-z0-9_]+): "/g)].map((match) => match[1]);
  assert.deepEqual(keys(hausa).sort(), keys(english).sort());
});

test("Hausa is an accepted persisted locale", async () => {
  const source = await readFile(new URL("../src/lib/i18n.ts", import.meta.url), "utf8");
  assert.match(source, /export type Locale = "en" \| "fr" \| "es" \| "ha"/);
  assert.match(source, /value === "ha"/);
});
