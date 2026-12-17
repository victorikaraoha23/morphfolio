import test from "node:test";
import assert from "node:assert/strict";

import { ApiClientError, requestJson } from "../src/lib/api/client.ts";

test("requestJson returns valid JSON for successful responses", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: { "Content-Type": "application/json" }
  });

  try {
    assert.deepEqual(await requestJson("/api/test"), { ok: true });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("requestJson preserves safe server messages and diagnostic references", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({
    error: "The database could not save this change.",
    code: "database_operation_failed",
    diagnosticId: "test-request-123",
    retryable: false
  }), { status: 500, headers: { "Content-Type": "application/json" } });

  try {
    await assert.rejects(
      requestJson("/api/test"),
      (error) => {
        assert.ok(error instanceof ApiClientError);
        assert.equal(error.code, "database_operation_failed");
        assert.equal(error.requestId, "test-request-123");
        assert.match(error.message, /Reference: test-request-123/);
        assert.equal(error.retryable, false);
        return true;
      }
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("requestJson handles non-JSON server failures without exposing response bodies", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response("<html>internal stack trace</html>", { status: 502 });

  try {
    await assert.rejects(
      requestJson("/api/test", {}, "Could not load the resource."),
      (error) => {
        assert.ok(error instanceof ApiClientError);
        assert.equal(error.code, "invalid_error_response");
        assert.match(error.message, /temporarily unavailable/);
        assert.doesNotMatch(error.message, /internal stack trace/);
        assert.equal(error.retryable, true);
        return true;
      }
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("requestJson converts network failures into actionable errors", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new TypeError("socket hang up");
  };

  try {
    await assert.rejects(
      requestJson("/api/test"),
      (error) => {
        assert.ok(error instanceof ApiClientError);
        assert.equal(error.code, "network_error");
        assert.match(error.message, /Check your connection/);
        assert.equal(error.retryable, true);
        return true;
      }
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});
