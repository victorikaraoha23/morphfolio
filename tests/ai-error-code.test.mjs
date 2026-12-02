import test from "node:test";
import assert from "node:assert/strict";
import { getSafeAiErrorCode } from "../src/lib/ai/error-code.mjs";

test("classifies provider authentication failures without storing raw messages", () => {
  assert.equal(getSafeAiErrorCode({ name: "AI_APICallError", statusCode: 401 }), "ai_provider_auth_failed");
  assert.equal(getSafeAiErrorCode({ name: "AI_APICallError", status: 403 }), "ai_provider_auth_failed");
});

test("classifies provider availability and rate-limit responses", () => {
  assert.equal(getSafeAiErrorCode({ name: "AI_APICallError", statusCode: 429 }), "ai_provider_rate_limited");
  assert.equal(getSafeAiErrorCode({ name: "AI_APICallError", statusCode: 503 }), "ai_provider_unavailable");
});

test("classifies timeouts and invalid structured output", () => {
  assert.equal(getSafeAiErrorCode({ name: "TimeoutError" }), "ai_provider_timeout");
  assert.equal(getSafeAiErrorCode({ name: "NoObjectGeneratedError" }), "ai_invalid_structured_output");
});

test("falls back to a generic safe code for unknown errors", () => {
  assert.equal(getSafeAiErrorCode(new Error("private provider response text")), "repository_analysis_failed");
  assert.equal(getSafeAiErrorCode(null), "repository_analysis_failed");
});
