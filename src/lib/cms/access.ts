import "server-only";

import { eq } from "drizzle-orm";

import { getDatabase } from "@/lib/db";
import { portfolios } from "@/lib/db/saas-schema";

export async function getPortfolioForWorkspace(workspaceId: string) {
  const db = getDatabase();
  const [portfolio] = await db
    .select({
      id: portfolios.id,
      workspaceId: portfolios.workspaceId,
      name: portfolios.name,
      slug: portfolios.slug,
      contentSchemaVersion: portfolios.contentSchemaVersion,
      settings: portfolios.settings
    })
    .from(portfolios)
    .where(eq(portfolios.workspaceId, workspaceId))
    .limit(1);

  return portfolio ?? null;
}
