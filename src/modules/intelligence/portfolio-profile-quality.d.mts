export type PortfolioProfileQualityIssue =
  | "profile_headline_empty"
  | "profile_biography_empty"
  | "profile_generic_boilerplate"
  | "profile_unsupported_quantified_claim"
  | "profile_unsupported_credentials_or_seniority"
  | "profile_copies_project_descriptions";

export function getPortfolioProfileQualityIssues(
  draft: { headline?: string; biography?: string },
  sourceText: string,
  projects?: Array<{ title?: string | null; summary?: string | null; description?: string | null }>
): PortfolioProfileQualityIssue[];

export function assertPortfolioProfileQuality(
  draft: { headline?: string; biography?: string },
  sourceText: string,
  projects?: Array<{ title?: string | null; summary?: string | null; description?: string | null }>
): void;
