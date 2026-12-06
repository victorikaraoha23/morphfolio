import { timingSafeEqual } from "node:crypto";

export function safeEqualState(expected, actual) {
  if (typeof expected !== "string" || typeof actual !== "string") return false;
  const left = Buffer.from(expected);
  const right = Buffer.from(actual);
  return left.length > 0 && left.length === right.length && timingSafeEqual(left, right);
}

export function isAuthorizedGitHubOwner(identity, configuredId, configuredLogin) {
  if (!identity || !Number.isSafeInteger(identity.id) || identity.id <= 0) return false;
  if (typeof identity.login !== "string" || !/^[0-9]+$/.test(configuredId ?? "")) return false;
  if (String(identity.id) !== configuredId) return false;
  return !configuredLogin || identity.login.toLowerCase() === configuredLogin.toLowerCase();
}
