import test from "node:test";
import assert from "node:assert/strict";
import { canManuallyRetryJob, getExpiredLeaseRecoveryAction, getJobFailureDetails, getMaxAttemptsForError, getRepositoryFailureState } from "../src/lib/jobs/policy.mjs";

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


test("transient worker failures expose a clear explanation and bounded manual retry", () => {
  const details = getJobFailureDetails("ai_provider_unavailable");
  assert.equal(details.title, "AI service is temporarily unavailable");
  assert.equal(details.retryable, true);
  assert.equal(canManuallyRetryJob("ai_provider_unavailable", 3), true);
});

test("permanent AI model access denial explains the required Vercel action", () => {
  const details = getJobFailureDetails("ai_provider_access_denied");
  assert.equal(details.title, "This AI model is not enabled for the project");
  assert.match(details.description, /Vercel AI Gateway.*403/);
  assert.equal(details.retryable, false);
  assert.equal(canManuallyRetryJob("ai_provider_access_denied", 1), false);
});

test("permanent Gateway authentication failures require configuration repair", () => {
  const details = getJobFailureDetails("ai_provider_auth_failed");
  assert.equal(details.retryable, false);
  assert.equal(canManuallyRetryJob("ai_provider_auth_failed", 1), false);
});

test("superseded and unknown failures are not offered as manual retries", () => {
  assert.equal(canManuallyRetryJob("worker_lease_superseded", 1), false);
  assert.equal(canManuallyRetryJob("unrecognized_internal_error", 1), false);
});

test("manual retry remains bounded by the hard attempt limit", () => {
  assert.equal(canManuallyRetryJob("ai_provider_unavailable", 7), true);
  assert.equal(canManuallyRetryJob("ai_provider_unavailable", 8), false);
});
