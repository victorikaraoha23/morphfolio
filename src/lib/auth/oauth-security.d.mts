export type GitHubOwnerIdentityInput = {
  id: number;
  login: string;
};

export function safeEqualState(expected: unknown, actual: unknown): boolean;

export function isAuthorizedGitHubOwner(
  identity: GitHubOwnerIdentityInput | null | undefined,
  configuredId: string | undefined,
  configuredLogin?: string
): boolean;
