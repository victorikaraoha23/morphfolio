import test from "node:test";
import assert from "node:assert/strict";
import { isSameOriginRequest } from "../src/lib/security/request-origin.mjs";

test("accepts an exact same-origin request", () => {
  assert.equal(isSameOriginRequest("https://morphfolio.vercel.app", "https://morphfolio.vercel.app"), true);
});

test("rejects missing, malformed, and cross-origin Origin headers", () => {
  assert.equal(isSameOriginRequest(null, "https://morphfolio.vercel.app"), false);
  assert.equal(isSameOriginRequest("not-a-url", "https://morphfolio.vercel.app"), false);
  assert.equal(isSameOriginRequest("https://attacker.example", "https://morphfolio.vercel.app"), false);
  assert.equal(isSameOriginRequest("https://morphfolio.vercel.app.attacker.example", "https://morphfolio.vercel.app"), false);
});

test("rejects a different scheme or port", () => {
  assert.equal(isSameOriginRequest("http://morphfolio.vercel.app", "https://morphfolio.vercel.app"), false);
  assert.equal(isSameOriginRequest("https://morphfolio.vercel.app:8443", "https://morphfolio.vercel.app"), false);
});
