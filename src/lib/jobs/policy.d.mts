export function getRepositoryFailureState(
  terminal: boolean,
  safeErrorCode: string | null | undefined
): {
  syncStatus: "pending" | "failed";
  safeErrorCode: string;
};
