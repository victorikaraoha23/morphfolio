import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { isValidGitHubWebhookSignature } from "../src/lib/github/webhook-security.mjs";

const body = Buffer.from(JSON.stringify({ action: "push", repository: { id: 123 } }));
const secret = "test-webhook-secret";
const signature = `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;

test("accepts an exact GitHub SHA-256 HMAC for the raw request body", () => {
  assert.equal(isValidGitHubWebhookSignature(body, signature, secret), true);
});

test("rejects a modified payload and a signature generated with another secret", () => {
  assert.equal(isValidGitHubWebhookSignature(Buffer.concat([body, Buffer.from(" ")]), signature, secret), false);
  const otherSecretSignature = `sha256=${createHmac("sha256", "different-secret").update(body).digest("hex")}`;
  assert.equal(isValidGitHubWebhookSignature(body, otherSecretSignature, secret), false);
});

test("rejects missing, malformed, truncated, and non-hex signatures", () => {
  assert.equal(isValidGitHubWebhookSignature(body, null, secret), false);
  assert.equal(isValidGitHubWebhookSignature(body, "sha1=deadbeef", secret), false);
  assert.equal(isValidGitHubWebhookSignature(body, `sha256=${"a".repeat(62)}`, secret), false);
  assert.equal(isValidGitHubWebhookSignature(body, `sha256=${"z".repeat(64)}`, secret), false);
});

test("rejects invalid input and an empty secret", () => {
  assert.equal(isValidGitHubWebhookSignature("body", signature, secret), false);
  assert.equal(isValidGitHubWebhookSignature(body, signature, ""), false);
  assert.equal(isValidGitHubWebhookSignature(body, signature, null), false);
});
