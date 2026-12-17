export const ALLOWED_PUBLISHING_BRANCHES = ["morphfolio-site", "morphfolio-staging"] as const;

export function isSupportedPublishingBranch(value: string): value is (typeof ALLOWED_PUBLISHING_BRANCHES)[number] {
  return ALLOWED_PUBLISHING_BRANCHES.some((branch) => branch === value);
}

export function getConfiguredPublishingBranch(): (typeof ALLOWED_PUBLISHING_BRANCHES)[number] {
  const value = process.env.MORPHFOLIO_PUBLISH_BRANCH ?? "morphfolio-site";
  if (!isSupportedPublishingBranch(value)) throw new Error("publishing_branch_configuration_invalid");
  return value;
}
