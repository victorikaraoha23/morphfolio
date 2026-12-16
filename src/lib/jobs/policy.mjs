export function getRepositoryFailureState(terminal, safeErrorCode) {
  return {
    syncStatus: terminal ? "failed" : "pending",
    safeErrorCode: typeof safeErrorCode === "string" && safeErrorCode.length > 0
      ? safeErrorCode
      : "github_sync_job_failed"
  };
}
