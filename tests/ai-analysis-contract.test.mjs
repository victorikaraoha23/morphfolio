import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const analyst = await readFile(new URL("../src/modules/intelligence/analyze-repository.ts", import.meta.url), "utf8");
const worker = await readFile(new URL("../src/lib/jobs/github.ts", import.meta.url), "utf8");
const content = await readFile(new URL("../src/lib/github/content.ts", import.meta.url), "utf8");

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


test("repository analysis shares a caller deadline and reserves time for persistence", async () => {
  assert.match(analyst, /deadlineAtMs\?: number/);
  assert.match(analyst, /reserveMs = options\.reserveMs \?\? 12_000/);
  assert.match(analyst, /Math\.min\(16_000, remainingModelBudgetMs\)/);
  assert.match(analyst, /deadlineAtMs - Date\.now\(\) - reserveMs < 1_000/);
  assert.match(content, /options\.deadlineAtMs \?\? Date\.now\(\) \+ 45_000/);
  assert.match(content, /deadlineAtMs: aiDeadlineAtMs, reserveMs: 12_000/);
  const jobs = await readFile(new URL("../src/lib/jobs/github.ts", import.meta.url), "utf8");
  assert.match(jobs, /const workerDeadlineAtMs = Date\.now\(\) \+ 50_000/);
  assert.match(jobs, /executeJob\(job, workerDeadlineAtMs\)/);
});
