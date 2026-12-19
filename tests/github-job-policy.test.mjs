import test from "node:test";
import assert from "node:assert/strict";
import { getExpiredLeaseRecoveryAction, getMaxAttemptsForError, getRepositoryFailureState } from "../src/lib/jobs/policy.mjs";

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


test("malformed AI output and unknown analysis failures receive one bounded retry", () => {
  assert.equal(getMaxAttemptsForError("ai_invalid_structured_output", 8), 2);
  assert.equal(getMaxAttemptsForError("ai_invalid_evidence_reference", 8), 2);
  assert.equal(getMaxAttemptsForError("repository_analysis_failed", 8), 2);
});

test("transient provider errors retain the configured retry budget", () => {
  assert.equal(getMaxAttemptsForError("ai_provider_rate_limited", 8), 8);
  assert.equal(getMaxAttemptsForError("ai_provider_unavailable", 5), 5);
});

test("retry policy never exceeds the worker hard limit", () => {
  assert.equal(getMaxAttemptsForError("github_sync_job_failed", 12, 8), 8);
});

test("expired lease recovery preserves an already queued successor", () => {
  assert.equal(getExpiredLeaseRecoveryAction(true), "supersede");
});

test("expired lease recovery requeues work when no successor exists", () => {
  assert.equal(getExpiredLeaseRecoveryAction(false), "requeue");
});
