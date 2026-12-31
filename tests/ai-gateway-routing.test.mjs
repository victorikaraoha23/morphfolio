import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const config = await readFile(new URL("../src/lib/ai/openrouter.ts", import.meta.url), "utf8");
const analyst = await readFile(new URL("../src/modules/intelligence/analyze-repository.ts", import.meta.url), "utf8");
const portfolio = await readFile(new URL("../src/app/api/owner/portfolio/generate/route.ts", import.meta.url), "utf8");

test("MorphFolio uses low-cost cross-provider Vercel AI Gateway models for both attempts", () => {
  assert.match(config, /google\/gemini-2\.5-flash-lite/);
  assert.match(config, /deepseek\/deepseek-v4-flash/);
  assert.doesNotMatch(config, /recursive\/flint-v1\.1/);
  assert.match(config, /models: \[getAnalysisFallbackModelId\(\)\]/);
  assert.match(config, /sort: "tps"/);
  assert.match(config, /sessionAffinity: false/);
  assert.doesNotMatch(config, /zeroDataRetention: true|disallowPromptTraining: true|AI_GATEWAY_PRIVACY_SAFE_PROVIDERS/);
  assert.doesNotMatch(config, /OPENROUTER_ANALYSIS_MODEL/);
  assert.match(config, /AI_GATEWAY_PRIMARY_MODEL/);
  assert.match(config, /AI_GATEWAY_FALLBACK_MODEL/);
  assert.ok(config.includes('DEFAULT_ANALYSIS_MODEL = "google/gemini-2.5-flash-lite"'));
  assert.ok(config.includes('DEFAULT_ANALYSIS_FALLBACK_MODEL = "deepseek/deepseek-v4-flash"'));
});

test("AI services use the configured primary and fallback models without a legacy router", () => {
  assert.match(analyst, /providerOptions: getAnalysisGatewayOptions\(\)/);
  assert.match(portfolio, /getAnalysisFallbackModelId/);
  assert.match(portfolio, /getAnalysisModelId/);
  assert.match(portfolio, /models = \[\.\.\.new Set/);
  assert.doesNotMatch(analyst + portfolio, /getOpenRouter\(\)/);
});


test("portfolio generation has a short burst limit that counts failed attempts", async () => {
  const usage = await readFile(new URL("../src/lib/ai/usage.ts", import.meta.url), "utf8");
  const studio = await readFile(new URL("../src/app/api/owner/portfolio/studio/route.ts", import.meta.url), "utf8");
  assert.match(usage, /DEFAULT_PORTFOLIO_BURST_LIMIT = 5/);
  assert.match(usage, /PORTFOLIO_BURST_WINDOW_MS = 10 \* 60 \* 1000/);
  assert.match(usage, /eq\(aiUsageEvents\.feature, "portfolio_profile"\)/);
  assert.match(studio, /ai_generation_rate_limited/);
});
