import "server-only";

// Keep model routing centralized. Vercel deployments authenticate through OIDC;
// local development can use AI_GATEWAY_API_KEY.
export const DEFAULT_ANALYSIS_MODEL = "alibaba/qwen3.7-flash";
export const DEFAULT_ANALYSIS_FALLBACK_MODEL = "deepseek/deepseek-v4.1-flash-1017";

// Provider slugs verified against Vercel's model endpoint metadata on
// 2026-12-27. Each currently advertises both ZDR and no prompt training.
// Use an explicit allowlist instead of per-request zeroDataRetention: Hobby
// teams without purchased credits or Token Pass are not eligible for that flag.
export const AI_GATEWAY_PRIVACY_SAFE_PROVIDERS = [
  "alibaba", "baseten", "digitalocean", "fireworks", "mistral", "morph",
  "nebius", "parasail", "particle", "relace", "runware", "togetherai",
  "vertex", "wafer"
] as const;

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
      // Portfolio data is private. Restrict routing to providers that currently
      // advertise both ZDR and no prompt training. This avoids the paid-account
      // requirement of the per-request zeroDataRetention switch on Hobby.
      only: [...AI_GATEWAY_PRIVACY_SAFE_PROVIDERS],
      disallowPromptTraining: true,
      sort: "tps",
      sessionAffinity: false
    }
  };
}
