export function getRepositoryFailureState(terminal, safeErrorCode) {
  return {
    syncStatus: terminal ? "failed" : "pending",
    safeErrorCode: typeof safeErrorCode === "string" && safeErrorCode.length > 0
      ? safeErrorCode
      : "github_sync_job_failed"
  };
}

export function getMaxAttemptsForError(safeErrorCode, configuredMaxAttempts, hardMaxAttempts = 8) {
  const configured = Number.isInteger(configuredMaxAttempts) && configuredMaxAttempts > 0
    ? configuredMaxAttempts
    : hardMaxAttempts;
  const hardLimit = Number.isInteger(hardMaxAttempts) && hardMaxAttempts > 0
    ? hardMaxAttempts
    : 8;
  const maximum = Math.min(configured, hardLimit);

  if (
    safeErrorCode === "ai_invalid_structured_output" ||
    safeErrorCode === "ai_invalid_evidence_reference" ||
    safeErrorCode === "repository_analysis_failed"
  ) {
    return Math.min(maximum, 2);
  }

  return maximum;
}

/**
 * An expired worker lease can be re-queued only when no newer queued job
 * already owns the same deduplication key.
 */
export function getExpiredLeaseRecoveryAction(hasQueuedSuccessor) {
  return hasQueuedSuccessor ? "supersede" : "requeue";
}
