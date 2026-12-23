import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const worker = await readFile(new URL("../src/lib/jobs/github.ts", import.meta.url), "utf8");

test("expired lease recovery only updates related state after winning the job compare-and-set", () => {
  const recoveryStart = worker.indexOf("let recovered = false;");
  const guard = worker.indexOf("if (!recovered) continue;", recoveryStart);
  const deliveryUpdate = worker.indexOf("await db.update(webhookDeliveries)", recoveryStart);
  const repositoryUpdate = worker.indexOf("await db.update(repositories)", recoveryStart);

  assert.notEqual(recoveryStart, -1);
  assert.notEqual(guard, -1);
  assert.ok(deliveryUpdate > guard, "webhook delivery state must follow a successful recovery claim");
  assert.ok(repositoryUpdate > guard, "repository sync state must follow a successful recovery claim");
  assert.match(worker.slice(recoveryStart, guard), /\.returning\(\{ id: backgroundJobs\.id \}\)/);
});

test("expired lease recovery compare-and-set requires a still-running expired job", () => {
  const recoveryStart = worker.indexOf("let recovered = false;");
  const recoveryEnd = worker.indexOf("if (!recovered) continue;", recoveryStart);
  const recovery = worker.slice(recoveryStart, recoveryEnd);

  assert.equal((recovery.match(/eq\(backgroundJobs\.status, "running"\)/g) ?? []).length, 2);
  assert.equal((recovery.match(/lt\(backgroundJobs\.lockedAt, expiredBefore\)/g) ?? []).length, 2);
  assert.equal((recovery.match(/backgroundJobs\.attempts} < \$\{backgroundJobs\.maxAttempts/g) ?? []).length, 2);
});

test("recovery projections are conditional on the recovered job still being in its recovery state", () => {
  const recoveryStart = worker.indexOf("const stillRecovered = sql");
  const recoveryEnd = worker.indexOf("\n  }\n\n  return db.transaction", recoveryStart);
  const recovery = worker.slice(recoveryStart, recoveryEnd);

  assert.match(recovery, /recovered_job\.status = \$\{expectedJobStatus\}/);
  assert.match(recovery, /recovered_job\.last_error_code = \$\{expectedErrorCode\}/);
  assert.equal((recovery.match(/stillRecovered/g) ?? []).length, 3, "one declaration and two guarded projection updates");
});
