import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const jobs = await readFile(new URL("../src/lib/jobs/portfolio-generation.ts", import.meta.url), "utf8");

test("portfolio generation worker leases can be renewed only by the active owner", () => {
  assert.match(jobs, /renewPortfolioGenerationJobLease/);
  assert.match(jobs, /eq\\(portfolioGenerationJobs\\.lockedBy, input\\.workerId\\)/);
  assert.match(jobs, /gte\\(portfolioGenerationJobs\\.lockedAt, activeAfter\\)/);
  assert.match(jobs, /lockedAt: now,[\\s\\S]*heartbeatAt: now/);
});

test("expired workers cannot checkpoint, complete, or fail after their lease expires", () => {
  const checkpoint = jobs.slice(jobs.indexOf("export async function checkpointPortfolioGenerationJob"), jobs.indexOf("export async function completePortfolioGenerationJob"));
  const complete = jobs.slice(jobs.indexOf("export async function completePortfolioGenerationJob"), jobs.indexOf("export async function failPortfolioGenerationJob"));
  const fail = jobs.slice(jobs.indexOf("export async function failPortfolioGenerationJob"), jobs.indexOf("export async function cancelPortfolioGenerationJob"));
  for (const operation of [checkpoint, complete, fail]) {
    assert.match(operation, /gte\\(portfolioGenerationJobs\\.lockedAt, new Date\\(now\\.getTime\\(\\) - LEASE_MS\\)\\)/);
    assert.match(operation, /eq\\(portfolioGenerationJobs\\.lockedBy, input\\.workerId\\)/);
  }
});

test("retry dispatch supports delayed QStash delivery instead of losing queued retries", () => {
  assert.match(jobs, /enqueuePortfolioGenerationJob\\(jobId: string, delaySeconds = 0\\)/);
  assert.match(jobs, /delay: Math\\.min\\(300, Math\\.max\\(1, Math\\.floor\\(delaySeconds\\)\\)\\)/);
  assert.match(jobs, /availableAt: retry \\? availableAt : now/);
});

test("worker-only job reads are separate from workspace-scoped status reads", () => {
  assert.match(jobs, /getPortfolioGenerationJobForWorker\\(jobId: string\\)/);
  assert.match(jobs, /getPortfolioGenerationJob\\(jobId: string, workspaceId: string\\)/);
  assert.match(jobs, /eq\\(portfolioGenerationJobs\\.workspaceId, workspaceId\\)/);
});
