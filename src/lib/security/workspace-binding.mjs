const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** A persisted resource may only remain in its current workspace. */
export function canBindWorkspace(existingWorkspaceId, requestedWorkspaceId) {
  if (typeof requestedWorkspaceId !== "string" || !UUID_PATTERN.test(requestedWorkspaceId)) return false;
  return existingWorkspaceId === undefined || existingWorkspaceId === requestedWorkspaceId;
}
