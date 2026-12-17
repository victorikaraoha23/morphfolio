export function getRepositoryFailureState(
  terminal: boolean,
  safeErrorCode: string | null | undefined
): {
  syncStatus: "pending" | "failed";
  safeErrorCode: string;
};

export function getMaxAttemptsForError(
  safeErrorCode: string,
  configuredMaxAttempts: number,
  hardMaxAttempts?: number
): number;

export function getExpiredLeaseRecoveryAction(hasQueuedSuccessor: boolean): "supersede" | "requeue";
