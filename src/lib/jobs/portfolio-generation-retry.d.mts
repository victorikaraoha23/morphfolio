export type PortfolioGenerationRetryDecision = {
  retryable: boolean;
  useFallback: boolean;
  retryDelaySeconds: number;
  fallbackExhausted: boolean;
};

export function getPortfolioGenerationRetryDecision(input: {
  code: string;
  stageAttempt: number;
  fallbackUsed: boolean;
}): PortfolioGenerationRetryDecision;
