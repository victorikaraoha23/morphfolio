import { portfolioEducations } from "@/lib/db/cms-schema";
import { portfolioEducationInputSchema, updatePortfolioEducationInputSchema } from "@/lib/cms/schemas";
import { createCmsCollectionHandlers } from "@/lib/cms/collection-handlers";

export const runtime = "nodejs";
export const { GET, POST } = createCmsCollectionHandlers({
  table: portfolioEducations,
  createSchema: portfolioEducationInputSchema,
  updateSchema: updatePortfolioEducationInputSchema,
  label: "educations"
});
