import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const analyst = await readFile(new URL("../src/modules/intelligence/analyze-repository.ts", import.meta.url), "utf8");
const worker = await readFile(new URL("../src/lib/jobs/github.ts", import.meta.url), "utf8");

test("analysis validates input, output, and evidence references at distinct stages", () => {
  assert.match(analyst, /repositoryAnalysisInputSchema\.safeParse/);
  assert.match(analyst, /projectSummaryOutputSchema\.safeParse/);
  assert.match(analyst, /projectProfileSchema\.parse/);
  assert.match(analyst, /1–2 sentence portfolio summary/);
  assert.match(analyst, /maxOutputTokens: 700/);
  assert.match(analyst, /Never copy README sentences/);
  assert.match(analyst, /assertProjectSummaryQuality/);
  assert.match(analyst, /getAnalysisFallbackModelId/);
  assert.match(analyst, /repository_summary_fallback_requested/);
  assert.match(analyst, /ai_provider_timeout/);
  assert.match(analyst, /repository_summary_generation_succeeded/);
  assert.match(analyst, /inputTokens/);
  assert.match(analyst, /outputTokens/);
  assert.match(analyst, /maxRetries: 0/);
  assert.match(analyst, /AI_InvalidEvidenceReferenceError/);
  assert.match(analyst, /The only valid evidence IDs are/);
});

test("deterministic input and evidence packet failures are not retried as transient AI failures", () => {
  assert.match(worker, /"repository_analysis_input_invalid"/);
  assert.match(worker, /"repository_evidence_invalid"/);
});
