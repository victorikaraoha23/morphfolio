import { portfolioExperiences } from "@/lib/db/cms-schema";
import { portfolioExperienceInputSchema, updatePortfolioExperienceInputSchema } from "@/lib/cms/schemas";
import { createCmsCollectionHandlers } from "@/lib/cms/collection-handlers";

export const runtime = "nodejs";
export const { PATCH, DELETE } = createCmsCollectionHandlers({
  table: portfolioExperiences,
  createSchema: portfolioExperienceInputSchema,
  updateSchema: updatePortfolioExperienceInputSchema,
  label: "experiences"
});
