const RETRYABLE_CODES = new Set([
  "ai_provider_timeout",
  "ai_provider_unavailable",
  "ai_provider_rate_limited",
  "ai_provider_request_failed",
  "ai_provider_access_denied",
  "ai_invalid_structured_output"
]);

const IMMEDIATE_FALLBACK_CODES = new Set([
  "ai_invalid_structured_output",
  "ai_provider_access_denied"
]);

const TRANSIENT_PROVIDER_CODES = new Set([
  "ai_provider_timeout",
  "ai_provider_unavailable",
  "ai_provider_rate_limited",
  "ai_provider_request_failed"
]);

/**
 * Decide whether a failed portfolio stage should retry, escalate models, or stop.
 * The generation job still enforces its global five-attempt ceiling.
 */
export function getPortfolioGenerationRetryDecision({ code, stageAttempt, fallbackUsed }) {
  const attempt = Number.isInteger(stageAttempt) && stageAttempt > 0 ? stageAttempt : 1;
  const canRetry = RETRYABLE_CODES.has(code);
  const fallbackExhausted = Boolean(fallbackUsed)
    && (code === "ai_invalid_structured_output" || code === "ai_provider_access_denied");
  const shouldUseFallback = !fallbackUsed && (
    IMMEDIATE_FALLBACK_CODES.has(code)
    || (TRANSIENT_PROVIDER_CODES.has(code) && attempt >= 2)
  );

  const baseDelaySeconds = code === "ai_provider_rate_limited" ? 45
    : code === "ai_provider_unavailable" ? 30
      : code === "ai_invalid_structured_output" ? 8
        : 15;
  const exponent = Math.min(Math.max(attempt - 1, 0), 2);
  const retryDelaySeconds = Math.min(120, baseDelaySeconds * (2 ** exponent));

  return {
    retryable: canRetry && !fallbackExhausted,
    useFallback: shouldUseFallback,
    retryDelaySeconds,
    fallbackExhausted
  };
}
