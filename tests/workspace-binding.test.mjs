import test from "node:test";
import assert from "node:assert/strict";
import { canBindWorkspace } from "../src/lib/security/workspace-binding.mjs";

const workspaceA = "11111111-1111-4111-8111-111111111111";
const workspaceB = "22222222-2222-4222-8222-222222222222";

test("new GitHub installations may be bound to a valid workspace", () => {
  assert.equal(canBindWorkspace(undefined, workspaceA), true);
});

test("an existing installation may only be refreshed in its current workspace", () => {
  assert.equal(canBindWorkspace(workspaceA, workspaceA), true);
  assert.equal(canBindWorkspace(workspaceA, workspaceB), false);
});

test("legacy null and malformed workspace identities fail closed", () => {
  assert.equal(canBindWorkspace(null, workspaceA), false);
  assert.equal(canBindWorkspace(undefined, null), false);
  assert.equal(canBindWorkspace(undefined, "not-a-workspace"), false);
});
