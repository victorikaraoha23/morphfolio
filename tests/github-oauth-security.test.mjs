import test from "node:test";
import assert from "node:assert/strict";
import { isAuthorizedGitHubOwner, safeEqualState } from "../src/lib/auth/oauth-security.mjs";

test("OAuth state comparison accepts an exact non-empty match", () => {
  assert.equal(safeEqualState("state-token-123", "state-token-123"), true);
});

test("OAuth state comparison rejects missing, empty, unequal, and different-length values", () => {
  assert.equal(safeEqualState("", ""), false);
  assert.equal(safeEqualState(undefined, "state"), false);
  assert.equal(safeEqualState("state-token", "state-t0ken"), false);
  assert.equal(safeEqualState("short", "longer-state"), false);
});

test("GitHub owner authorization requires the exact numeric account ID", () => {
  assert.equal(isAuthorizedGitHubOwner({ id: 279695043, login: "victorikaraoha23" }, "279695043"), true);
  assert.equal(isAuthorizedGitHubOwner({ id: 123, login: "victorikaraoha23" }, "279695043"), false);
  assert.equal(isAuthorizedGitHubOwner({ id: 279695043, login: "attacker" }, "279695043", "victorikaraoha23"), false);
  assert.equal(isAuthorizedGitHubOwner({ id: 279695043, login: "VICTORIKARAOHA23" }, "279695043", "victorikaraoha23"), true);
});

test("GitHub owner authorization rejects malformed identities and configuration", () => {
  assert.equal(isAuthorizedGitHubOwner(null, "279695043"), false);
  assert.equal(isAuthorizedGitHubOwner({ id: 0, login: "owner" }, "279695043"), false);
  assert.equal(isAuthorizedGitHubOwner({ id: 1.5, login: "owner" }, "1.5"), false);
  assert.equal(isAuthorizedGitHubOwner({ id: 1, login: "owner" }, "not-a-number"), false);
});
