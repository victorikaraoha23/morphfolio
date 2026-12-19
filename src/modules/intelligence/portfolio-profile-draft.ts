import { z } from "zod";

export const portfolioProfileGenerationInputSchema = z.object({
  facts: z.string().trim().min(30).max(3000),
  audience: z.enum(["recruiters", "clients", "collaborators", "general"]).default("general")
}).strict();

export const portfolioProfileDraftSchema = z.object({
  headline: z.string().trim().min(1).max(180),
  biography: z.string().trim().min(1).max(1800),
  usedProjectSlugs: z.array(z.string().trim().min(1).max(100)).min(1).max(12),
  missingInformation: z.array(z.string().trim().min(1).max(160)).max(5)
}).strict();

export type PortfolioProfileDraft = z.infer<typeof portfolioProfileDraftSchema>;

export function assertPortfolioDraftEvidence(draft: PortfolioProfileDraft, availableSlugs: string[]) {
  const allowed = new Set(availableSlugs);
  const unknown = draft.usedProjectSlugs.filter((slug) => !allowed.has(slug));
  if (unknown.length) throw new Error("ai_profile_unknown_project_reference");
  if (new Set(draft.usedProjectSlugs).size !== draft.usedProjectSlugs.length) {
    throw new Error("ai_profile_duplicate_project_reference");
  }
}
