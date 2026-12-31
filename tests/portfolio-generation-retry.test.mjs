import test from "node:test";
import assert from "node:assert/strict";
import { getPortfolioGenerationRetryDecision } from "../src/lib/jobs/portfolio-generation-retry.mjs";

test("malformed output and access denial escalate to the alternate model immediately", () => {
  for (const code of ["ai_invalid_structured_output", "ai_provider_access_denied"]) {
    const decision = getPortfolioGenerationRetryDecision({ code, stageAttempt: 1, fallbackUsed: false });
    assert.equal(decision.useFallback, true);
    assert.equal(decision.retryable, true);
  }
});

test("transient provider failures get one primary retry before model escalation", () => {
  for (const code of ["ai_provider_timeout", "ai_provider_unavailable", "ai_provider_rate_limited", "ai_provider_request_failed"]) {
    assert.equal(getPortfolioGenerationRetryDecision({ code, stageAttempt: 1, fallbackUsed: false }).useFallback, false);
    assert.equal(getPortfolioGenerationRetryDecision({ code, stageAttempt: 2, fallbackUsed: false }).useFallback, true);
  }
});

test("fallback access denial and malformed output stop rather than retrying the same unavailable model", () => {
  for (const code of ["ai_invalid_structured_output", "ai_provider_access_denied"]) {
    const decision = getPortfolioGenerationRetryDecision({ code, stageAttempt: 3, fallbackUsed: true });
    assert.equal(decision.retryable, false);
    assert.equal(decision.fallbackExhausted, true);
  }
});

test("transient fallback outages retain bounded exponential backoff", () => {
  const first = getPortfolioGenerationRetryDecision({ code: "ai_provider_unavailable", stageAttempt: 1, fallbackUsed: true });
  const second = getPortfolioGenerationRetryDecision({ code: "ai_provider_unavailable", stageAttempt: 2, fallbackUsed: true });
  const later = getPortfolioGenerationRetryDecision({ code: "ai_provider_unavailable", stageAttempt: 8, fallbackUsed: true });
  assert.equal(first.retryDelaySeconds, 30);
  assert.equal(second.retryDelaySeconds, 60);
  assert.equal(later.retryDelaySeconds, 120);
  assert.equal(later.retryable, true);
});

test("non-retryable failures do not consume another generation attempt", () => {
  const decision = getPortfolioGenerationRetryDecision({ code: "ai_provider_auth_failed", stageAttempt: 1, fallbackUsed: false });
  assert.equal(decision.retryable, false);
  assert.equal(decision.useFallback, false);
});


test("generation job budget counts five total failed attempts", async () => {
  const source = await import("node:fs/promises").then(({ readFile }) => readFile(new URL("../src/lib/jobs/portfolio-generation.ts", import.meta.url), "utf8"));
  assert.match(source, /current\.attempts \+ 1 < current\.maxAttempts/);
});
