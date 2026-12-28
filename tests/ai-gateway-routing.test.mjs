import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const config = await readFile(new URL("../src/lib/ai/openrouter.ts", import.meta.url), "utf8");
const analyst = await readFile(new URL("../src/modules/intelligence/analyze-repository.ts", import.meta.url), "utf8");
const portfolio = await readFile(new URL("../src/app/api/owner/portfolio/generate/route.ts", import.meta.url), "utf8");

test("MorphFolio defaults to the free Vercel AI Gateway model for both attempts", () => {
  assert.match(config, /nvidia\/nemotron-3\.5-lightning-free/);
  assert.match(config, /nvidia\/nemotron-3\.5-lightning-free/);
  assert.doesNotMatch(config, /recursive\/flint-v1\.1/);
  assert.match(config, /models: \[getAnalysisFallbackModelId\(\)\]/);
  assert.match(config, /sort: "tps"/);
  assert.match(config, /sessionAffinity: false/);
  assert.doesNotMatch(config, /zeroDataRetention: true|disallowPromptTraining: true|AI_GATEWAY_PRIVACY_SAFE_PROVIDERS/);
  assert.doesNotMatch(config, /OPENROUTER_ANALYSIS_MODEL/);
  assert.match(config, /AI_GATEWAY_PRIMARY_MODEL/);
  assert.match(config, /AI_GATEWAY_FALLBACK_MODEL/);
  assert.ok(config.includes('DEFAULT_ANALYSIS_MODEL = "nvidia/nemotron-3.5-lightning-free"'));
  assert.ok(config.includes('DEFAULT_ANALYSIS_FALLBACK_MODEL = "nvidia/nemotron-3.5-lightning-free"'));
});

test("repository analysis and portfolio generation share the same Gateway fallback", () => {
  for (const source of [analyst, portfolio]) {
    assert.match(source, /providerOptions: getAnalysisGatewayOptions\(\)/);
    assert.doesNotMatch(source, /getOpenRouter\(\)/);
  }
});


test("portfolio generation has a short burst limit that counts failed attempts", async () => {
  const usage = await readFile(new URL("../src/lib/ai/usage.ts", import.meta.url), "utf8");
  const studio = await readFile(new URL("../src/app/api/owner/portfolio/studio/route.ts", import.meta.url), "utf8");
  assert.match(usage, /DEFAULT_PORTFOLIO_BURST_LIMIT = 5/);
  assert.match(usage, /PORTFOLIO_BURST_WINDOW_MS = 10 \* 60 \* 1000/);
  assert.match(usage, /eq\(aiUsageEvents\.feature, "portfolio_profile"\)/);
  assert.match(studio, /ai_generation_rate_limited/);
});
