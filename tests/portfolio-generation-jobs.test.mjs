import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const jobs = await readFile(new URL("../src/lib/jobs/portfolio-generation.ts", import.meta.url), "utf8");
const snapshot = await readFile(new URL("../src/lib/cms/snapshot.ts", import.meta.url), "utf8");
const worker = await readFile(new URL("../src/app/api/internal/portfolio-generation/worker/route.ts", import.meta.url), "utf8");
const pipeline = await readFile(new URL("../src/lib/jobs/portfolio-generation-pipeline.ts", import.meta.url), "utf8");
const statusRoute = await readFile(new URL("../src/app/api/owner/portfolio/generations/[jobId]/route.ts", import.meta.url), "utf8");
const revisions = await readFile(new URL("../drizzle/0020_idempotent_portfolio_generation_revisions.sql", import.meta.url), "utf8");
const studioRoute = await readFile(new URL("../src/app/api/owner/portfolio/studio/route.ts", import.meta.url), "utf8");
const retryPolicy = await readFile(new URL("../src/lib/jobs/portfolio-generation-retry.mjs", import.meta.url), "utf8");

test("portfolio generation worker leases can be renewed only by the active owner", () => {
  assert.ok(jobs.includes("renewPortfolioGenerationJobLease"));
  assert.ok(jobs.includes("gte(portfolioGenerationJobs.lockedAt, activeAfter)"));
  assert.ok(jobs.includes("lockedAt: now,"));
  assert.ok(jobs.includes("heartbeatAt: now,"));
  const checkpoint = jobs.slice(jobs.indexOf("export async function checkpointPortfolioGenerationJob"), jobs.indexOf("export async function completePortfolioGenerationJob"));
  assert.doesNotMatch(checkpoint, /attempts:\s*0/);
  assert.ok(checkpoint.includes("checkpoint: input.checkpoint"));
});

test("checkpoint continuations release only the active worker lease before requeueing", () => {
  const release = jobs.slice(
    jobs.indexOf("export async function releasePortfolioGenerationJobForContinuation"),
    jobs.indexOf("export async function completePortfolioGenerationJob")
  );
  assert.ok(release.includes('status: "queued"'));
  assert.ok(release.includes("lockedAt: null"));
  assert.ok(release.includes("lockedBy: null"));
  assert.ok(release.includes("availableAt: now"));
  assert.ok(release.includes("eq(portfolioGenerationJobs.lockedBy, input.workerId)"));
  assert.ok(release.includes("gte(portfolioGenerationJobs.lockedAt, activeAfter)"));
  assert.ok(worker.includes("releasePortfolioGenerationJobForContinuation"));
  assert.ok(worker.indexOf("releasePortfolioGenerationJobForContinuation") < worker.indexOf("await enqueuePortfolioGenerationJob(job.id, 1)"));
});

test("expired workers cannot checkpoint, complete, or fail after their lease expires", () => {
  const checkpoint = jobs.slice(jobs.indexOf("export async function checkpointPortfolioGenerationJob"), jobs.indexOf("export async function completePortfolioGenerationJob"));
  const complete = jobs.slice(jobs.indexOf("export async function completePortfolioGenerationJob"), jobs.indexOf("export async function failPortfolioGenerationJob"));
  const fail = jobs.slice(jobs.indexOf("export async function failPortfolioGenerationJob"), jobs.indexOf("export async function cancelPortfolioGenerationJob"));
  for (const operation of [checkpoint, complete, fail]) {
    assert.ok(operation.includes("gte(portfolioGenerationJobs.lockedAt, new Date(now.getTime() - LEASE_MS))"));
    assert.ok(operation.includes("eq(portfolioGenerationJobs.lockedBy, input.workerId)"));
  }
});

test("retry dispatch supports delayed QStash delivery and respects retry exhaustion", () => {
  assert.ok(jobs.includes("enqueuePortfolioGenerationJob(jobId: string, delaySeconds = 0)"));
  assert.ok(jobs.includes("delay: Math.min(300, Math.max(1, Math.floor(delaySeconds)))"));
  assert.ok(jobs.includes("availableAt: retry ? availableAt : now"));
  assert.ok(jobs.includes("current.attempts + 1 < current.maxAttempts"));
  assert.ok(jobs.includes("workerExecutions: sql`${portfolioGenerationJobs.workerExecutions} + 1`"));
  assert.ok(jobs.includes("lt(portfolioGenerationJobs.workerExecutions, MAX_WORKER_EXECUTIONS)"));
  assert.ok(jobs.includes("eq(portfolioGenerationJobs.status, \"queued\"), lte(portfolioGenerationJobs.availableAt, now)"));
});

test("worker-only job reads are separate from workspace-scoped status reads", () => {
  assert.ok(jobs.includes("getPortfolioGenerationJobForWorker(jobId: string)"));
  assert.ok(jobs.includes("getPortfolioGenerationJob(jobId: string, workspaceId: string)"));
  assert.ok(jobs.includes("eq(portfolioGenerationJobs.workspaceId, workspaceId)"));
});

test("portfolio worker accepts only signed, bounded job-id dispatch payloads", async () => {
  const qstash = await readFile(new URL("../src/lib/jobs/qstash.ts", import.meta.url), "utf8");
  assert.ok(qstash.includes("verifyPortfolioGenerationDispatch"));
  assert.ok(qstash.includes("z.object({ jobId: z.string().uuid() }).strict()"));
  assert.ok(qstash.includes('new URL("/api/internal/portfolio-generation/worker", appUrl)'));
  assert.ok(qstash.includes("receiver.verify({ body, signature, url: expectedUrl })"));
  assert.ok(qstash.includes("if (body.length > 4_096) return null"));
});


test("generation retries preserve usage accounting and active finalization ownership", () => {
  assert.ok(jobs.includes("attachPortfolioGenerationUsageEvent"));
  assert.ok(jobs.includes("getLatestActivePortfolioGenerationJob"));
  assert.ok(jobs.includes("worker_lease_expired"));
  assert.ok(jobs.includes("portfolio_generation_cancelled"));
  assert.ok(jobs.includes("failQueuedPortfolioGenerationJob"));
  assert.ok(jobs.includes("aiUsageEvents"));
  assert.ok(worker.includes("generationWorkerId: workerId"));
  assert.ok(snapshot.includes("portfolioGenerationJobs.currentStage, \"finalizing\""));
  assert.ok(snapshot.includes("portfolio_generation_lease_lost"));
});

test("portfolio revision finalization is idempotent per generation job", () => {
  assert.ok(snapshot.includes("generationJobId?: string"));
  assert.ok(snapshot.includes("portfolioRevisions.generationJobId"));
  assert.ok(snapshot.includes("designOverride?: Record<string, unknown>"));
  assert.ok(revisions.includes("CREATE UNIQUE INDEX portfolio_revisions_generation_job_unique"));
});


test("portfolio generation uses bounded checkpointed stage invocations", () => {
  assert.match(jobs, /maxAttempts: 5/);
  assert.match(jobs, /MAX_WORKER_EXECUTIONS = 20/);
  assert.match(jobs, /attempts: retry \? current\.attempts \+ 1 : current\.attempts/);
  assert.match(worker, /beginStageAttempt\("planning"\)/);
  assert.match(worker, /beginStageAttempt\("authoring"\)/);
  assert.match(worker, /beginStageAttempt\("stylesheet"\)/);
  assert.match(worker, /enqueueNextStage/);
  assert.match(worker, /getPortfolioGenerationRetryDecision/);
  assert.match(worker, /fallbackStages\[activeStage\] = true/);
  assert.match(retryPolicy, /ai_provider_access_denied/);
  assert.match(retryPolicy, /attempt >= 2/);
  assert.match(retryPolicy, /fallbackExhausted/);
});


test("worker backs off longer for provider rate limits and outages", async () => {
  assert.match(retryPolicy, /ai_provider_rate_limited" \? 45/);
  assert.match(retryPolicy, /ai_provider_unavailable" \? 30/);
  assert.match(retryPolicy, /Math\.min\(120/);
  assert.match(worker, /enqueuePortfolioGenerationJob\(job\.id, retryDelaySeconds\)/);
});


test("successful generation persists and returns owner-visible design metadata", () => {
  assert.ok(worker.includes("title: design.title"));
  assert.ok(statusRoute.includes("checkpoint.design ?? checkpoint.repairedDesign ?? checkpoint.plan"));
  assert.ok(statusRoute.includes("title: designSummary.title ?? \"Your portfolio\""));
});

test("redesign planning includes every existing page in the supported five-page limit", () => {
  assert.ok(pipeline.includes("Array.isArray(existing.pages) ? existing.pages.map("));
  assert.doesNotMatch(pipeline, /existing\.pages\.slice\(0,\s*3\)/);
});

test("AI page authoring does not impose fixed main or single-heading structure", () => {
  const pageStage = pipeline.slice(pipeline.indexOf("export async function generatePortfolioPage"));
  assert.ok(pageStage.includes("Return raw HTML body-fragment source only"));
  assert.ok(pageStage.includes("full freedom over semantic HTML structure"));
  assert.doesNotMatch(pageStage, /portfolioSitePageSchema|parseStageResponse|fixed main landmark/);
});

test("generation job creation serializes per portfolio to prevent concurrent active jobs", () => {
  const create = jobs.slice(jobs.indexOf("export async function createPortfolioGenerationJob"), jobs.indexOf("/**\n * Compare-and-set lease claim"));
  assert.ok(create.includes("db.transaction(async (tx)"));
  assert.ok(create.includes("pg_advisory_xact_lock(hashtextextended"));
  assert.ok(create.includes('throw new Error("portfolio_generation_already_active")'));
  assert.ok(create.indexOf("pg_advisory_xact_lock") < create.indexOf("tx.insert(portfolioGenerationJobs)"));
  assert.ok(studioRoute.includes('error.message === "portfolio_generation_already_active"'));
  assert.ok(studioRoute.includes("status: 409"));
});


test("page authoring gets a larger bounded provider window and escalates repeated timeouts", () => {
  assert.match(worker, /stageTimeout\(45_000\)/);
  assert.match(worker, /stageAttempt: activeStageAttempts/);
  assert.match(retryPolicy, /attempt >= 2/);
  assert.match(worker, /fallbackStages\[activeStage\] = true/);
});

test("planning normalizes overlong non-factual missing-information notes", () => {
  assert.match(pipeline, /missingInformation: output\.missingInformation\.map/);
  assert.match(pipeline, /item\.slice\(0, 160\)/);
});
