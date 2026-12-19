import "server-only";

// Keep model routing centralized. Vercel deployments authenticate through OIDC;
// local development can use AI_GATEWAY_API_KEY.
export const DEFAULT_ANALYSIS_MODEL = "alibaba/qwen3.7-flash";
export const DEFAULT_ANALYSIS_FALLBACK_MODEL = "recursive/flint-v1.1";

export function getAnalysisModelId() {
  return process.env.AI_GATEWAY_PRIMARY_MODEL?.trim() || DEFAULT_ANALYSIS_MODEL;
}

export function getAnalysisFallbackModelId() {
  return process.env.AI_GATEWAY_FALLBACK_MODEL?.trim() || DEFAULT_ANALYSIS_FALLBACK_MODEL;
}

export function getAnalysisGatewayOptions() {
  return {
    gateway: {
      models: [getAnalysisFallbackModelId()]
    }
  };
}
