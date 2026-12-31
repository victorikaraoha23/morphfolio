import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const visualQa = await readFile(new URL("../src/lib/templates/portfolio-visual-qa.ts", import.meta.url), "utf8");
const worker = await readFile(new URL("../src/app/api/internal/portfolio-generation/worker/route.ts", import.meta.url), "utf8");
const pipeline = await readFile(new URL("../src/lib/jobs/portfolio-generation-pipeline.ts", import.meta.url), "utf8");
const config = await readFile(new URL("../next.config.ts", import.meta.url), "utf8");
const studio = await readFile(new URL("../src/components/owner/cms/portfolio-studio.tsx", import.meta.url), "utf8");
const statusRoute = await readFile(new URL("../src/app/api/owner/portfolio/generations/[jobId]/route.ts", import.meta.url), "utf8");

test("visual QA renders generated pages in bundled Chromium at desktop, tablet and mobile sizes", () => {
  assert.match(visualQa, /@sparticuz\/chromium/);
  assert.match(visualQa, /puppeteer-core/);
  assert.match(visualQa, /width: 1280, height: 800/);
  assert.match(visualQa, /width: 768, height: 1024/);
  assert.match(visualQa, /width: 390, height: 844/);
  assert.match(visualQa, /tablet 768x1024/);
  assert.match(visualQa, /page\.screenshot/);
  assert.match(visualQa, /captureBeyondViewport: true/);
  assert.match(visualQa, /5_000/);
  assert.match(visualQa, /deadlineAtMs\?: number/);
  assert.match(visualQa, /withinDeadline\(page\.screenshot/);
  assert.match(visualQa, /perAttemptTimeoutMs\(models\.length - index\)/);
  assert.match(visualQa, /browser\.close\(\)\.catch/);
});

test("visual review sends screenshots to the configured primary model and returns actionable findings", () => {
  assert.match(visualQa, /getAnalysisModelId\(\)/);
  assert.match(visualQa, /google\/gemini-2\.5-flash-lite/);
  assert.match(visualQa, /Array\.from\(new Set\(\[getAnalysisModelId\(\), "google\/gemini-2\.5-flash-lite"\]\)\)/);
  assert.match(visualQa, /model_review_attempt_failed/);
  assert.match(visualQa, /review = parseReview\(result\.text\)/);
  assert.match(visualQa, /type: "file"/);
  assert.match(visualQa, /correction: z\.string/);
  assert.match(visualQa, /"needs_repair"/);
  assert.match(visualQa, /artDirection: z\.number\(\)\.int\(\)/);
  assert.match(visualQa, /responsiveDesign: z\.number\(\)\.int\(\)/);
  assert.match(visualQa, /const score = Math\.round/);
  assert.match(visualQa, /review\.scores\.artDirection \* 0\.25/);
  assert.match(visualQa, /score >= 80/);
  assert.match(visualQa, /weakDimension/);
  assert.match(visualQa, /objectiveFailure/);
  assert.match(visualQa, /weakestDimension/);
  assert.match(visualQa, /no specific defect supplied by the reviewer/);
});

test("browser QA records objective responsive, image and accessibility diagnostics", () => {
  assert.match(visualQa, /horizontalOverflow: document\.documentElement\.scrollWidth > window\.innerWidth/);
  assert.match(visualQa, /brokenImages: Array\.from\(document\.images\)/);
  assert.match(visualQa, /missingAlt: Array\.from\(document\.images\)/);
  assert.match(visualQa, /emptyLinks: Array\.from\(document\.querySelectorAll\("a\[href\]"\)\)/);
  assert.match(visualQa, /invalidLinks: Array\.from\(document\.querySelectorAll\("a\[href\]"\)\)/);
  assert.match(visualQa, /item\.invalidLinks > 0/);
  assert.match(visualQa, /item\.missingAlt > 0/);
  assert.match(visualQa, /browserDiagnostics/);
});

test("browser QA blocks local and cloud metadata requests from portfolio assets", () => {
  assert.match(visualQa, /metadata\.google\.internal/);
  assert.match(visualQa, /node:dns\/promises/);
  assert.match(visualQa, /isPublicIpAddress/);
  assert.match(visualQa, /lookup\(host/);
  assert.match(visualQa, /localhost/);
  assert.match(visualQa, /a === 169 && b === 254/);
  assert.match(visualQa, /request\.abort\("blockedbyclient"\)/);
  assert.match(visualQa, /setJavaScriptEnabled\(false\)/);
  assert.match(visualQa, /request\.resourceType\(\) === "image"/);
});

test("generation runs visual QA after static validation and applies bounded targeted visual repairs", () => {
  assert.match(worker, /inspectPortfolioVisually\(rendered\.files/);
  assert.match(worker, /deadlineAtMs: Date\.now\(\) \+ stageTimeout\(32_000\)/);
  assert.match(worker, /visualQaWasCheckpointed/);
  assert.match(worker, /saveCheckpoint\("visual_repair", \{ \.\.\.checkpoint, renderQa, visualQa, visualRepairRounds \}\)/);
  assert.match(worker, /return await enqueueNextStage\(\)/);
  assert.match(worker, /releasePortfolioGenerationJobForContinuation/);
  assert.match(worker, /if \(!released\) return NextResponse\.json/);
  assert.match(worker, /visualQa\.status === "needs_repair"/);
  assert.match(worker, /MAX_VISUAL_REPAIR_ROUNDS = 3/);
  assert.match(worker, /visualRepairRounds < MAX_VISUAL_REPAIR_ROUNDS/);
  assert.match(worker, /repairPortfolioVisually\(/);
  assert.match(worker, /applyPortfolioVisualRepairPatch\(/);
  assert.match(worker, /stageTimeout\(18_000\)/);
  assert.match(worker, /visualRepairRounds: nextRepairRound/);
  assert.match(worker, /visualDiagnostics, plan\.designSystem, job\.workspaceId, modelAttempt, stageTimeout\(24_000\)/);
  assert.match(worker, /visualRepairStalled/);
  assert.match(worker, /visual: visualQa/);
  assert.match(worker, /visualQualityGateError\("visual_review_unavailable"\)/);
  assert.match(worker, /visualQualityGateError\("visual_review_did_not_pass"\)/);
  assert.match(worker, /code !== "portfolio_visual_quality_gate_failed"/);
  assert.match(worker, /PortfolioVisualQualityGateError/);
  assert.match(pipeline, /VISUAL REPAIR PATCH CONTRACT/);
  assert.match(pipeline, /Never return a complete page, complete stylesheet/);
  assert.match(pipeline, /maxOutputTokens: 8_000/);
});

test("Vercel traces the bundled Chromium binary into serverless functions", () => {
  assert.match(config, /"@sparticuz\/chromium"/);
  assert.match(config, /outputFileTracingIncludes/);
  assert.match(config, /portfolio-generation\/worker/);
  assert.match(config, /chromium\/bin/);
});


test("Studio shows a dedicated visual review stage and reports the visual QA result", () => {
  assert.match(studio, /Viewing and refining the design/);
  assert.match(studio, /Visual review passed/);
  assert.match(studio, /Visual review unavailable/);
  assert.match(statusRoute, /visual: checkpoint\.renderQa\.visual/);
  assert.match(statusRoute, /scores: checkpoint\.renderQa\.visual\.scores/);
  assert.match(studio, /Visual quality breakdown/);
  assert.match(studio, /studio-quality-findings/);
});


test("visual reviewer records safe provider diagnostics and token usage", () => {
  assert.match(visualQa, /getSafeAiErrorCode/);
  assert.match(visualQa, /inputTokens: result\.usage\?\.inputTokens/);
  assert.match(visualQa, /outputTokens: result\.usage\?\.outputTokens/);
  assert.match(visualQa, /errorCode: getSafeAiErrorCode\(error\)/);
});


test("visual repair progress compares finding signatures as well as score and blocking counts", async () => {
  const { isVisualRepairStalled } = await import("../src/lib/jobs/visual-repair-progress.mjs");
  const previous = { score: 77, blockingCount: 9, signature: "old-finding-a|old-finding-b" };

  assert.equal(isVisualRepairStalled({
    score: 77, blockingCount: 9, signature: "new-finding-a|new-finding-b"
  }, previous), false, "changed findings are progress even when score and count are unchanged");

  assert.equal(isVisualRepairStalled({
    score: 77, blockingCount: 9, signature: previous.signature
  }, previous), true, "identical findings with no score improvement are stalled");

  assert.equal(isVisualRepairStalled({
    score: 78, blockingCount: 9, signature: previous.signature
  }, previous), false, "a higher score is progress");

  assert.equal(isVisualRepairStalled({
    score: 77, blockingCount: 8, signature: previous.signature
  }, previous), false, "fewer blocking findings are progress");

  assert.match(worker, /isVisualRepairStalled\(/);
  assert.match(worker, /stageAttempts: \{ \.\.\.\(checkpoint\.stageAttempts \?\? \{\}\), visual_repair: 0 \}/);
});
