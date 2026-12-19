import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("AI generation uses Vercel AI Gateway with a cheap structured-output model default", () => {
  const gateway = read("../src/lib/ai/gateway.ts");
  assert.match(gateway, /google\/gemini-3\.1-flash-lite/);
  assert.match(gateway, /AI_GATEWAY_MODEL/);
  assert.doesNotMatch(gateway, /OPENROUTER|openrouter/i);
});

test("all generation paths use the shared gateway model configuration", () => {
  for (const path of [
    "../src/modules/intelligence/analyze-repository.ts",
    "../src/app/api/owner/portfolio/generate/route.ts",
    "../src/lib/github/content.ts"
  ]) {
    const source = read(path);
    assert.match(source, /lib\/ai\/gateway/);
    assert.doesNotMatch(source, /openrouter/i);
  }
});

test("OpenRouter provider package and credentials are removed from runtime configuration", () => {
  const pkg = JSON.parse(read("../package.json"));
  const env = read("../.env.example");
  assert.equal(pkg.dependencies?.["@openrouter/ai-sdk-provider"], undefined);
  assert.doesNotMatch(env, /OPENROUTER/i);
  assert.match(env, /AI_GATEWAY_API_KEY/);
});
