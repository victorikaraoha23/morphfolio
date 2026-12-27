export type PortfolioGenerationContext = {
  portfolio: { name: string };
  profile: {
    displayName: string; headline: string | null; biography: string | null; location: string | null;
    avatarUrl: string | null; contactEmail: string | null; availability: string | null;
  } | null;
  projects: Array<{
    title: string; slug: string; summary: string | null; description: string | null; category: string | null;
    status: string; technologies: string[]; imageUrl: string | null; demoUrl: string | null; sourceUrl: string | null;
    featured: boolean; githubSource?: unknown;
  }>;
  skills: Array<{ name: string; category: string; proficiency: string }>;
  experiences: Array<{
    role: string; organization: string; description: string | null; location: string | null;
    startDate: string | null; endDate: string | null; isCurrent: boolean;
  }>;
  educations: Array<{
    institution: string; qualification: string; fieldOfStudy: string | null; description: string | null;
    credentialUrl: string | null; startDate: string | null; endDate: string | null;
  }>;
  socialLinks: Array<{ platform: string; label: string | null; url: string }>;
};

function redactSensitiveText(value: string | null | undefined) {
  if (!value) return value;
  return value
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "")
    .replace(/https?:\/\/[^\s<>"'()]+/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function redactNestedEvidence(value: unknown): unknown {
  if (typeof value === "string") return redactSensitiveText(value);
  if (Array.isArray(value)) return value.map(redactNestedEvidence);
  if (!isRecord(value)) return value;
  const privateDestinationKeys = new Set(["url", "homepage", "fullName", "sourceCommitSha", "commitSha", "contactEmail", "avatarUrl", "imageUrl", "demoUrl", "sourceUrl", "credentialUrl"]);
  return Object.fromEntries(Object.entries(value)
    .filter(([key]) => !privateDestinationKeys.has(key))
    .map(([key, nested]) => [key, redactNestedEvidence(nested)]));
}

function redactGitHubSource(value: unknown) {
  if (!isRecord(value)) return null;
  const repository = isRecord(value.repository) ? value.repository : {};
  return {
    repository: {
      description: redactSensitiveText(typeof repository.description === "string" ? repository.description : null),
      defaultBranch: typeof repository.defaultBranch === "string" ? repository.defaultBranch : null,
      visibility: typeof repository.visibility === "string" ? repository.visibility : null
    },
    approvedProjectProfile: redactNestedEvidence(value.approvedProjectProfile),
    selectedEvidenceReferences: redactNestedEvidence(value.selectedEvidenceReferences)
  };
}

/** Keep verified portfolio facts while withholding raw contact details and link destinations from model prompts. */
export function redactPortfolioGenerationContext(context: PortfolioGenerationContext) {
  return {
    ...context,
    profile: context.profile ? {
      ...context.profile,
      biography: redactSensitiveText(context.profile.biography),
      contactEmail: null,
      hasContact: Boolean(context.profile.contactEmail),
      avatarUrl: null,
      hasAvatar: Boolean(context.profile.avatarUrl)
    } : null,
    projects: context.projects.map((item) => ({
        ...item,
        githubSource: redactGitHubSource(item.githubSource),
        summary: redactSensitiveText(item.summary),
        description: redactSensitiveText(item.description),
        imageUrl: null,
        demoUrl: null,
        sourceUrl: null,
        hasImage: Boolean(item.imageUrl),
        hasDemo: Boolean(item.demoUrl),
        hasSource: Boolean(item.sourceUrl)
      })),
    experiences: context.experiences.map((item) => ({ ...item, description: redactSensitiveText(item.description) })),
    educations: context.educations.map((item) => ({
      ...item,
      description: redactSensitiveText(item.description),
      credentialUrl: null,
      hasCredential: Boolean(item.credentialUrl)
    })),
    socialLinks: context.socialLinks.map((item) => ({ ...item, url: null, safeUrl: null, hasUrl: Boolean(item.url) }))
  };
}
