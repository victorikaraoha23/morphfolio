import { createHash } from "node:crypto";

export function createRepositorySourceFingerprint({ readmeSha, metadataHash, promptVersion, schemaVersion }) {
  const parts = [readmeSha, metadataHash, promptVersion, schemaVersion];
  if (parts.some((value) => typeof value !== "string" || value.length === 0)) {
    throw new TypeError("Repository source fingerprint inputs must be non-empty strings.");
  }
  return createHash("sha256").update(JSON.stringify(parts)).digest("hex");
}
