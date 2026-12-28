import test from "node:test";
import assert from "node:assert/strict";
import { getSafeAiErrorCode } from "../src/lib/ai/error-code.mjs";

test("distinguishes invalid Gateway credentials from model access denial", () => {
  assert.equal(getSafeAiErrorCode({ name: "AI_APICallError", statusCode: 401 }), "ai_provider_auth_failed");
  assert.equal(getSafeAiErrorCode({ name: "GatewayInternalServerError", status: 403 }), "ai_provider_access_denied");
  assert.equal(getSafeAiErrorCode({ name: "AI_APICallError", response: { status: 403 } }), "ai_provider_access_denied");
  assert.equal(getSafeAiErrorCode({ name: "GatewayInternalServerError", cause: { status: 403 } }), "ai_provider_access_denied");
});

test("classifies provider availability and rate-limit responses", () => {
  assert.equal(getSafeAiErrorCode({ name: "AI_APICallError", statusCode: 429 }), "ai_provider_rate_limited");
  assert.equal(getSafeAiErrorCode({ name: "AI_APICallError", statusCode: 503 }), "ai_provider_unavailable");
});

test("classifies timeouts and invalid structured output", () => {
  assert.equal(getSafeAiErrorCode({ name: "TimeoutError" }), "ai_provider_timeout");
  assert.equal(getSafeAiErrorCode({ name: "NoObjectGeneratedError" }), "ai_invalid_structured_output");
  assert.equal(getSafeAiErrorCode({ name: "AI_NoOutputGeneratedError" }), "ai_invalid_structured_output");
  assert.equal(getSafeAiErrorCode({ name: "ZodError" }), "ai_invalid_structured_output");
  assert.equal(getSafeAiErrorCode({ name: "AI_TypeValidationError" }), "ai_invalid_structured_output");
});

test("classifies analysis stages without exposing raw error messages", () => {
  assert.equal(getSafeAiErrorCode({ name: "RepositoryAnalysisInputError", message: "private input" }), "repository_analysis_input_invalid");
  assert.equal(getSafeAiErrorCode({ name: "RepositoryEvidenceError", message: "private evidence" }), "repository_evidence_invalid");
  assert.equal(getSafeAiErrorCode({ name: "AI_InvalidEvidenceReferenceError", message: "unknown id: secret" }), "ai_invalid_evidence_reference");
  assert.equal(getSafeAiErrorCode({ name: "AI_InvalidStructuredOutputError", message: "raw model response" }), "ai_invalid_structured_output");
});

test("falls back to a generic safe code for unknown errors", () => {
  assert.equal(getSafeAiErrorCode(new Error("private provider response text")), "repository_analysis_failed");
  assert.equal(getSafeAiErrorCode(null), "repository_analysis_failed");
});


test("stage-specific error codes remain safe for persisted diagnostics", () => {
  const codes = [
    getSafeAiErrorCode({ name: "RepositoryAnalysisInputError", message: "secret repository data" }),
    getSafeAiErrorCode({ name: "RepositoryEvidenceError", message: "secret README excerpt" }),
    getSafeAiErrorCode({ name: "AI_InvalidEvidenceReferenceError", message: "unknown private evidence id" }),
    getSafeAiErrorCode({ name: "AI_InvalidStructuredOutputError", message: "raw model output" })
  ];
  assert.deepEqual(codes, [
    "repository_analysis_input_invalid",
    "repository_evidence_invalid",
    "ai_invalid_evidence_reference",
    "ai_invalid_structured_output"
  ]);
  assert.equal(codes.some((code) => /secret|private|raw/i.test(code)), false);
});
