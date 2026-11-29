import test from "node:test";
import assert from "node:assert/strict";
import { createRepositorySourceFingerprint } from "../src/lib/github/source-fingerprint.mjs";

const base = {
  readmeSha: "readme-a",
  metadataHash: "metadata-a",
  promptVersion: "profile-v1",
  schemaVersion: "schema-v1"
};

test("source fingerprint is deterministic for identical inputs", () => {
  assert.equal(createRepositorySourceFingerprint(base), createRepositorySourceFingerprint({ ...base }));
});

test("metadata changes invalidate the source fingerprint", () => {
  assert.notEqual(
    createRepositorySourceFingerprint(base),
    createRepositorySourceFingerprint({ ...base, metadataHash: "metadata-b" })
  );
});

test("README changes invalidate the source fingerprint", () => {
  assert.notEqual(
    createRepositorySourceFingerprint(base),
    createRepositorySourceFingerprint({ ...base, readmeSha: "readme-b" })
  );
});

test("prompt and schema changes invalidate the source fingerprint", () => {
  for (const change of [{ promptVersion: "profile-v2" }, { schemaVersion: "schema-v2" }]) {
    assert.notEqual(
      createRepositorySourceFingerprint(base),
      createRepositorySourceFingerprint({ ...base, ...change })
    );
  }
});

test("empty fingerprint inputs are rejected", () => {
  assert.throws(
    () => createRepositorySourceFingerprint({ ...base, metadataHash: "" }),
    /non-empty strings/
  );
});
