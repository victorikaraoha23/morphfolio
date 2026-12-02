export function getSafeAiErrorCode(error) {
  if (!error || typeof error !== "object") return "repository_analysis_failed";

  const record = error;
  const name = typeof record.name === "string" ? record.name.toLowerCase() : "";
  const status = Number(record.statusCode ?? record.status ?? 0);

  if (status === 401 || status === 403) return "ai_provider_auth_failed";
  if (status === 404) return "ai_model_not_found";
  if (status === 429) return "ai_provider_rate_limited";
  if (status >= 500 && status <= 599) return "ai_provider_unavailable";
  if (name.includes("timeout") || name.includes("abort")) return "ai_provider_timeout";
  if (name.includes("noobjectgenerated") || name.includes("outputparse")) return "ai_invalid_structured_output";
  if (name.includes("apicall")) return "ai_provider_request_failed";

  return "repository_analysis_failed";
}
