import { portfolioSocialLinks } from "@/lib/db/cms-schema";
import { portfolioSocialLinkInputSchema, updatePortfolioSocialLinkInputSchema } from "@/lib/cms/schemas";
import { createCmsCollectionHandlers } from "@/lib/cms/collection-handlers";

export const runtime = "nodejs";
export const { PATCH, DELETE } = createCmsCollectionHandlers({
  table: portfolioSocialLinks,
  createSchema: portfolioSocialLinkInputSchema,
  updateSchema: updatePortfolioSocialLinkInputSchema,
  label: "socialLinks"
});
