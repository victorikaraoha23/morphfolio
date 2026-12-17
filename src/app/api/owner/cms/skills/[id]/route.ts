import { portfolioSkills } from "@/lib/db/cms-schema";
import { portfolioSkillInputSchema, updatePortfolioSkillInputSchema } from "@/lib/cms/schemas";
import { createCmsCollectionHandlers } from "@/lib/cms/collection-handlers";

export const runtime = "nodejs";
export const { PATCH, DELETE } = createCmsCollectionHandlers({
  table: portfolioSkills,
  createSchema: portfolioSkillInputSchema,
  updateSchema: updatePortfolioSkillInputSchema,
  label: "skills"
});
