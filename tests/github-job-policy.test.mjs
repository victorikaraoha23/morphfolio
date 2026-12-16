import test from "node:test";
import assert from "node:assert/strict";
import { getRepositoryFailureState } from "../src/lib/jobs/policy.mjs";

test("retryable content-job failures return repositories to pending with a safe error code", () => {
  assert.deepEqual(getRepositoryFailureState(false, "repository_analysis_failed"), {
    syncStatus: "pending", safeErrorCode: "repository_analysis_failed"
  });
});

test("terminal content-job failures mark repositories failed", () => {
  assert.deepEqual(getRepositoryFailureState(true, "readme_too_large"), {
    syncStatus: "failed", safeErrorCode: "readme_too_large"
  });
});

test("failure state always has a safe fallback code", () => {
  assert.deepEqual(getRepositoryFailureState(false, null), {
    syncStatus: "pending", safeErrorCode: "github_sync_job_failed"
  });
});
