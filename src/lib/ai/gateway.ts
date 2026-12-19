import "server-only";

const DEFAULT_ANALYSIS_MODEL = "alibaba/qwen4-35b-a3b";

export function getAiGatewayModelId() {
  return process.env.AI_GATEWAY_MODEL?.trim() || DEFAULT_ANALYSIS_MODEL;
}
