export function isSameOriginRequest(origin, expectedOrigin) {
  if (typeof origin !== "string" || typeof expectedOrigin !== "string") return false;
  try {
    const supplied = new URL(origin);
    const expected = new URL(expectedOrigin);
    return supplied.origin === expected.origin;
  } catch {
    return false;
  }
}
