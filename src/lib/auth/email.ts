import "server-only";

export function normalizeOwnerEmail(value: string): string {
  return value.trim().toLowerCase();
}
