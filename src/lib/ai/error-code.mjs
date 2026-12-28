export function getSafeAiErrorCode(error) {
  if (!error || typeof error !== "object") return "repository_analysis_failed";

  const record = error;
  const name = typeof record.name === "string" ? record.name.toLowerCase().replace(/[^a-z0-9]/g, "") : "";
  const response = record.response && typeof record.response === "object" ? record.response : null;
  const cause = record.cause && typeof record.cause === "object" ? record.cause : null;
  const status = Number(record.statusCode ?? record.status ?? response?.status ?? cause?.statusCode ?? cause?.status ?? 0);

  // Keep failures at each analysis boundary distinct without persisting raw
  // provider messages, prompts, repository excerpts, or model responses.
  if (name === "repositoryanalysisinputerror") return "repository_analysis_input_invalid";
  if (name === "repositoryevidenceerror") return "repository_evidence_invalid";
  if (name === "aiinvalidevidencereferenceerror") return "ai_invalid_evidence_reference";
  if (name === "aiinvalidstructuredoutputerror") return "ai_invalid_structured_output";
  if (name === "aiproviderrequestfailederror") return "ai_provider_request_failed";

  // 401 means the Gateway credential is missing or invalid. A 403 means the
  // request was understood but this team/project/provider is not permitted.
  if (status === 401) return "ai_provider_auth_failed";
  if (status === 403) return "ai_provider_access_denied";
  if (status === 404) return "ai_model_not_found";
  if (status === 429) return "ai_provider_rate_limited";
  if (status >= 500 && status <= 599) return "ai_provider_unavailable";
  if (name.includes("timeout") || name.includes("abort")) return "ai_provider_timeout";
  if (
    name.includes("noobjectgenerated") ||
    name.includes("nooutputgenerated") ||
    name.includes("outputparse") ||
    name.includes("typevalidation") ||
    name.includes("invalidresponsedata") ||
    name === "zoderror"
  ) return "ai_invalid_structured_output";
  if (name.includes("apicall") || name.includes("network") || name.includes("fetch")) return "ai_provider_request_failed";

  return "repository_analysis_failed";
}
