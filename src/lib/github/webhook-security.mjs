import { createHmac, timingSafeEqual } from "node:crypto";

export function isValidGitHubWebhookSignature(rawBody, signature, secret) {
  if (!Buffer.isBuffer(rawBody) || typeof secret !== "string" || secret.length === 0 ||
      typeof signature !== "string" || !/^sha256=[a-f0-9]{64}$/i.test(signature)) {
    return false;
  }
  const supplied = Buffer.from(signature.slice(7), "hex");
  const expected = createHmac("sha256", secret).update(rawBody).digest();
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}
