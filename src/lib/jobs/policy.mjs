const PERMANENT_JOB_ERRORS = new Set([
  "installation_suspended", "installation_permissions_invalid", "installation_owner_mismatch",
  "repository_owner_mismatch", "invalid_saved_installation", "invalid_owner_identity",
  "installation_not_connected", "repository_not_found", "repository_ineligible", "readme_too_large",
  "readme_empty", "github_readme_response_invalid", "readme_response_too_large", "readme_not_found",
  "github_repository_response_invalid", "github_repository_response_too_large",
  "github_head_response_invalid", "github_head_fetch_404", "repository_analysis_input_invalid",
  "repository_evidence_invalid", "ai_provider_auth_failed", "ai_provider_access_denied", "ai_model_not_found",
  "invalid_content_job_payload", "invalid_inventory_job_payload", "job_workspace_missing",
  "job_workspace_mismatch"
]);

const RETRYABLE_JOB_ERRORS = new Set([
  "worker_lease_expired", "github_sync_job_failed",
  "github_rate_limited", "github_api_rate_limited", "github_network_error",
  "github_request_timeout", "github_server_error", "ai_provider_rate_limited",
  "ai_provider_unavailable", "ai_provider_timeout", "ai_request_timeout",
  "ai_gateway_unavailable", "ai_gateway_rate_limited", "repository_analysis_failed",
  "ai_invalid_structured_output", "ai_invalid_evidence_reference"
]);

const FAILURE_DETAILS = {
  worker_lease_expired: ["Processing stopped unexpectedly", "The background worker stopped responding. You can safely try this job again.", true],
  worker_lease_superseded: ["A newer update replaced this job", "A newer sync already covers this change. No action is needed.", false],
  github_sync_job_failed: ["GitHub sync could not finish", "A temporary problem interrupted the sync. Try again shortly.", true],
  github_rate_limited: ["GitHub is temporarily limiting requests", "Wait a little and try again. GitHub limits how quickly apps can make requests.", true],
  github_api_rate_limited: ["GitHub is temporarily limiting requests", "Wait a little and try again.", true],
  github_network_error: ["Connection problem", "MorphFolio could not reach GitHub. Try again when your connection is stable.", true],
  github_request_timeout: ["GitHub took too long to respond", "The request timed out. Try again shortly.", true],
  github_server_error: ["GitHub is temporarily unavailable", "GitHub returned a temporary error. Try again later.", true],
  ai_provider_rate_limited: ["AI service is busy", "The AI service is limiting requests. Wait a little before trying again.", true],
  ai_provider_unavailable: ["AI service is temporarily unavailable", "Try again in a few minutes.", true],
  ai_provider_timeout: ["AI generation timed out", "The AI service took too long to respond. Try again.", true],
  ai_request_timeout: ["AI generation timed out", "The AI service took too long to respond. Try again.", true],
  ai_gateway_unavailable: ["AI service is temporarily unavailable", "Try again in a few minutes.", true],
  ai_gateway_rate_limited: ["AI service is busy", "Wait a little before trying again.", true],
  repository_analysis_failed: ["Project analysis did not complete", "The analysis failed unexpectedly. You can try it again.", true],
  ai_invalid_structured_output: ["AI returned an incomplete result", "Try again to generate a fresh project draft.", true],
  ai_invalid_evidence_reference: ["AI returned an invalid project reference", "Try again to generate a fresh project draft.", true],
  installation_suspended: ["GitHub access is paused", "Restore the GitHub App installation before retrying.", false],
  installation_permissions_invalid: ["GitHub permissions need attention", "Update the MorphFolio GitHub App permissions, then sync again.", false],
  installation_owner_mismatch: ["GitHub account could not be verified", "Reconnect the correct GitHub account before retrying.", false],
  repository_owner_mismatch: ["Repository ownership could not be verified", "Check that the connected GitHub account still owns or can access this repository.", false],
  invalid_saved_installation: ["GitHub connection needs attention", "Reconnect GitHub before retrying.", false],
  invalid_owner_identity: ["GitHub account could not be verified", "Reconnect GitHub before retrying.", false],
  installation_not_connected: ["GitHub is not connected", "Connect GitHub before retrying.", false],
  repository_not_found: ["Repository is no longer available", "Check that the repository still exists and is accessible to MorphFolio.", false],
  repository_ineligible: ["Repository cannot be analyzed", "Check that the repository is enabled and eligible for analysis.", false],
  readme_too_large: ["README is too large to analyze", "Reduce the README size before syncing this repository.", false],
  readme_empty: ["No README content was found", "Add a README with a short project description, then sync again.", false],
  readme_not_found: ["README could not be found", "Add a README to the repository, then sync again.", false],
  github_readme_response_invalid: ["GitHub returned unreadable README data", "Check the repository README and sync again after correcting it.", false],
  repository_analysis_input_invalid: ["Project information could not be prepared", "Check the repository details and README before trying again.", false],
  repository_evidence_invalid: ["Project evidence could not be verified", "Review the repository README and try again after correcting its project information.", false],
  ai_provider_auth_failed: ["AI service authentication failed", "The AI Gateway credential is missing, invalid or expired. Check the project's Gateway authentication configuration.", false],
  ai_provider_access_denied: ["This AI model is not enabled for the project", "Vercel AI Gateway denied access to the selected model (403). Check model and provider access for the Vercel team connected to this project.", false],
  ai_model_not_found: ["AI model is unavailable", "The configured AI model is no longer available. Update the AI configuration before retrying.", false]
};

export function getJobFailureDetails(code) {
  const known = typeof code === "string" ? FAILURE_DETAILS[code] : null;
  if (known) return { title: known[0], description: known[1], retryable: known[2] };
  return {
    title: "This task could not be completed",
    description: "A problem interrupted this task. If it keeps happening, contact support with the error reference below.",
    retryable: typeof code === "string" && RETRYABLE_JOB_ERRORS.has(code) && !PERMANENT_JOB_ERRORS.has(code)
  };
}

export function canManuallyRetryJob(code, attempts, hardMaxAttempts = 8) {
  return getJobFailureDetails(code).retryable &&
    Number.isInteger(attempts) && attempts >= 1 && attempts < hardMaxAttempts;
}

export function getRepositoryFailureState(terminal, safeErrorCode) {
  return {
    syncStatus: terminal ? "failed" : "pending",
    safeErrorCode: typeof safeErrorCode === "string" && safeErrorCode.length > 0
      ? safeErrorCode : "github_sync_job_failed"
  };
}

export function getMaxAttemptsForError(safeErrorCode, configuredMaxAttempts, hardMaxAttempts = 8) {
  const configured = Number.isInteger(configuredMaxAttempts) && configuredMaxAttempts > 0 ? configuredMaxAttempts : hardMaxAttempts;
  const hardLimit = Number.isInteger(hardMaxAttempts) && hardMaxAttempts > 0 ? hardMaxAttempts : 8;
  const maximum = Math.min(configured, hardLimit);
  if (safeErrorCode === "ai_invalid_structured_output" || safeErrorCode === "ai_invalid_evidence_reference" || safeErrorCode === "repository_analysis_failed") {
    return Math.min(maximum, 2);
  }
  return maximum;
}

export function getExpiredLeaseRecoveryAction(hasQueuedSuccessor) {
  return hasQueuedSuccessor ? "supersede" : "requeue";
}
