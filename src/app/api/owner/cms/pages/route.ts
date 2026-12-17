import { portfolioPages } from "@/lib/db/cms-schema";
import { portfolioPageInputSchema, updatePortfolioPageInputSchema } from "@/lib/cms/schemas";
import { createCmsCollectionHandlers } from "@/lib/cms/collection-handlers";

export const runtime = "nodejs";
export const { GET, POST } = createCmsCollectionHandlers({
  table: portfolioPages,
  createSchema: portfolioPageInputSchema,
  updateSchema: updatePortfolioPageInputSchema,
  label: "pages"
});
