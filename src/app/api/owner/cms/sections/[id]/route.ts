import { portfolioSections } from "@/lib/db/cms-schema";
import { portfolioSectionInputSchema, updatePortfolioSectionInputSchema } from "@/lib/cms/schemas";
import { createCmsCollectionHandlers } from "@/lib/cms/collection-handlers";

export const runtime = "nodejs";
export const { PATCH, DELETE } = createCmsCollectionHandlers({
  table: portfolioSections,
  createSchema: portfolioSectionInputSchema,
  updateSchema: updatePortfolioSectionInputSchema,
  label: "sections"
});
