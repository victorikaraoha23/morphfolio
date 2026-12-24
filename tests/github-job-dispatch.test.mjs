import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const jobs = read("../src/lib/jobs/github.ts");
const receiver = read("../src/lib/jobs/qstash.ts");
const workerRoute = read("../src/app/api/internal/github/worker/route.ts");
const ownerProcessRoute = read("../src/app/api/owner/jobs/process/route.ts");
const envExample = read("../.env.example");

const triggerRoutes = [
  "../src/app/api/github/sync/route.ts",
  "../src/app/api/github/repositories/route.ts",
  "../src/app/api/owner/jobs/retry/route.ts",
  "../src/app/api/webhooks/github/route.ts",
  "../src/app/api/cron/github-reconcile/route.ts"
].map(read);

test("production job dispatch uses QStash instead of recursive self-HTTP requests", () => {
  assert.match(jobs, /Client\.fromEnv\(\{ enableTelemetry: false \}\)/);
  assert.match(jobs, /client\.publishJSON\(/);
  assert.match(jobs, /retries: 3/);
  assert.match(jobs, /VERCEL_ENV !== "production"/);
  assert.doesNotMatch(jobs, /fetch\(new URL\("\/api\/internal\/github\/worker"/);
});

test("continuations preserve bounded execution and schedule delayed retries", () => {
  assert.match(jobs, /Process exactly one job per invocation/);
  assert.match(jobs, /getNextQueuedJobDelaySeconds\(workspaceId\)/);
  assert.match(jobs, /availableAt\.getTime\(\) - Date\.now\(\)/);
  assert.match(jobs, /active_job\.status = 'running'/);
  assert.match(jobs, /delay: delaySeconds/);
});

test("worker accepts only verified QStash deliveries bound to the canonical public URL", () => {
  assert.match(receiver, /new Receiver\(\{ currentSigningKey, nextSigningKey, devMode: false \}\)/);
  assert.match(receiver, /request\.text\(\)/);
  assert.match(receiver, /contentLength > 4_096/);
  assert.match(receiver, /receiver\.verify\(\{ body, signature, url: expectedUrl \}\)/);
  assert.match(receiver, /new URL\("\/api\/internal\/github\/worker", appUrl\)/);
  assert.match(workerRoute, /verifyGitHubJobDispatch\(request\)/);
  assert.match(workerRoute, /await processQueuedGitHubJobsAndContinue\(payload\.workspaceId\)/);
  assert.match(ownerProcessRoute, /processQueuedGitHubJobsAndContinue\(workspaceId\)/);
  assert.doesNotMatch(workerRoute, /CRON_SECRET|after\(/);
});

test("every production queue trigger dispatches through the durable worker entry point", () => {
  for (const route of triggerRoutes) assert.match(route, /enqueueGitHubJobProcessing\(/);
});

test("QStash credentials are documented as server-only configuration", () => {
  for (const key of ["QSTASH_TOKEN", "QSTASH_URL", "QSTASH_CURRENT_SIGNING_KEY", "QSTASH_NEXT_SIGNING_KEY"]) {
    assert.match(envExample, new RegExp(`^${key}=`, "m"));
  }
});
