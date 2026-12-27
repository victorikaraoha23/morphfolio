import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const config = await readFile(new URL("../src/lib/ai/openrouter.ts", import.meta.url), "utf8");
const analyst = await readFile(new URL("../src/modules/intelligence/analyze-repository.ts", import.meta.url), "utf8");
const portfolio = await readFile(new URL("../src/app/api/owner/portfolio/generate/route.ts", import.meta.url), "utf8");

test("MorphFolio uses the selected low-cost Qwen primary and free Gateway fallback", () => {
  assert.match(config, /alibaba\/qwen3\.7-flash/);
  assert.match(config, /recursive\/flint-v1\.1/);
  assert.match(config, /models: \[getAnalysisFallbackModelId\(\)\]/);
  assert.match(config, /OPENROUTER_ANALYSIS_MODEL/);
  assert.match(config, /AI_GATEWAY_PRIMARY_MODEL/);
});

test("repository analysis and portfolio generation share the same Gateway fallback", () => {
  for (const source of [analyst, portfolio]) {
    assert.match(source, /providerOptions: getAnalysisGatewayOptions\(\)/);
    assert.doesNotMatch(source, /getOpenRouter\(\)/);
  }
});
