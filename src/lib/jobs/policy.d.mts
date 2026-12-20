export function getJobFailureDetails(code: string | null | undefined): {
  title: string; description: string; retryable: boolean;
};
export function canManuallyRetryJob(code: string | null | undefined, attempts: number, hardMaxAttempts?: number): boolean;
export function getRepositoryFailureState(terminal: boolean, safeErrorCode: string | null | undefined): {
  syncStatus: "pending" | "failed"; safeErrorCode: string;
};
export function getMaxAttemptsForError(safeErrorCode: string, configuredMaxAttempts: number, hardMaxAttempts?: number): number;
export function getExpiredLeaseRecoveryAction(hasQueuedSuccessor: boolean): "supersede" | "requeue";
