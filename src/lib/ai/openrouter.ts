import "server-only";

// Keep model routing centralized. Vercel deployments authenticate through OIDC;
// local development can use AI_GATEWAY_API_KEY.
export const DEFAULT_ANALYSIS_MODEL = "alibaba/qwen3.7-flash";
export const DEFAULT_ANALYSIS_FALLBACK_MODEL = "deepseek/deepseek-v4.1-flash-1017";

export function getAnalysisModelId() {
  // OPENROUTER_ANALYSIS_MODEL is retained as a model-id compatibility alias;
  // the request itself is still routed and billed through Vercel AI Gateway.
  return process.env.AI_GATEWAY_PRIMARY_MODEL?.trim()
    || process.env.OPENROUTER_ANALYSIS_MODEL?.trim()
    || DEFAULT_ANALYSIS_MODEL;
}

export function getAnalysisFallbackModelId() {
  return process.env.AI_GATEWAY_FALLBACK_MODEL?.trim()
    || process.env.OPENROUTER_ANALYSIS_FALLBACK_MODEL?.trim()
    || DEFAULT_ANALYSIS_FALLBACK_MODEL;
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
