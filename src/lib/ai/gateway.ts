import "server-only";

const DEFAULT_ANALYSIS_MODEL = "google/gemini-3.1-flash-lite";

export function getAiGatewayModelId() {
  return process.env.AI_GATEWAY_MODEL?.trim() || DEFAULT_ANALYSIS_MODEL;
}
