import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const worker = await readFile(new URL("../src/lib/jobs/github.ts", import.meta.url), "utf8");

test("retry failure projections are guarded by the same failed job attempt", () => {
  const failureStart = worker.indexOf("const stillFailedAttempt = sql");
  const failureEnd = worker.indexOf('return terminal ? "failed" : "retried";', failureStart);
  const failure = worker.slice(failureStart, failureEnd);

  assert.notEqual(failureStart, -1);
  assert.match(failure, /failed_job\.status = \$\{terminal \? "failed" : "queued"\}/);
  assert.match(failure, /failed_job\.attempts = \$\{job\.attempts\}/);
  assert.match(failure, /failed_job\.last_error_code = \$\{safeErrorCode\}/);
  assert.equal((failure.match(/stillFailedAttempt/g) ?? []).length, 3,
    "one guard declaration and two guarded projection updates");
});

test("a lost completion lease is not counted as a successful job", () => {
  assert.match(worker, /async function completeJob\([^\n]+\): Promise<boolean>/);
  assert.match(worker, /if \(await completeJob\(job\)\) result\.succeeded \+= 1;/);
});
