import "server-only";

// Keep model routing centralized. These Gemini defaults were verified against
// the current Vercel team and support structured output. Vercel deployments
// authenticate through OIDC; local development can use AI_GATEWAY_API_KEY.
export const DEFAULT_ANALYSIS_MODEL = "google/gemini-2.5-flash-lite";
export const DEFAULT_ANALYSIS_FALLBACK_MODEL = "google/gemini-2.5-flash";

export function getAnalysisModelId() {
  return process.env.AI_GATEWAY_PRIMARY_MODEL?.trim() || DEFAULT_ANALYSIS_MODEL;
}

export function getAnalysisFallbackModelId() {
  return process.env.AI_GATEWAY_FALLBACK_MODEL?.trim() || DEFAULT_ANALYSIS_FALLBACK_MODEL;
}

export function getAnalysisGatewayOptions() {
  return {
    gateway: {
      models: [getAnalysisFallbackModelId()],
      // Prefer high-throughput providers and avoid pinning retries to one provider.
      // Upstream data-handling policies remain provider-specific; see AI_SYSTEM.md.
      sort: "tps",
      sessionAffinity: false
    }
  };
}
