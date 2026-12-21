import type { Buffer } from "node:buffer";

export function isValidGitHubWebhookSignature(
  rawBody: Buffer,
  signature: string | null,
  secret: string
): boolean;
