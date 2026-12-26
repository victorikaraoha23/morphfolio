import { NextRequest, NextResponse } from "next/server";
import { getOwnerSession } from "@/lib/auth/session";
import { getLatestActivePortfolioGenerationJob } from "@/lib/jobs/portfolio-generation";
import { getPortfolioForWorkspace } from "@/lib/cms/access";

export const runtime = "nodejs";

export async function GET(_request: NextRequest) {
  const session = await getOwnerSession();
  if (!session?.workspaceId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const portfolio = await getPortfolioForWorkspace(session.workspaceId);
  if (!portfolio) return NextResponse.json({ job: null }, { headers: { "Cache-Control": "private, no-store" } });
  const job = await getLatestActivePortfolioGenerationJob(session.workspaceId, portfolio.id);
  return NextResponse.json({ job }, { headers: { "Cache-Control": "private, no-store" } });
}
