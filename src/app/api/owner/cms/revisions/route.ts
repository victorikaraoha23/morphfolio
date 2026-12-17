import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";

import { getOwnerSession } from "@/lib/auth/session";
import { getDatabase } from "@/lib/db";
import { portfolioRevisions } from "@/lib/db/cms-schema";
import { getPortfolioForWorkspace } from "@/lib/cms/access";
import {
  createPortfolioRevision,
  PortfolioNotFoundError,
  PortfolioRevisionConflictError
} from "@/lib/cms/snapshot";
import { isSameOriginRequest } from "@/lib/security/request-origin.mjs";

export const runtime = "nodejs";

const createRevisionSchema = z.object({
  expectedRevisionNumber: z.number().int().min(0)
}).strict();

export async function GET() {
  const session = await getOwnerSession();
  if (!session?.workspaceId) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const portfolio = await getPortfolioForWorkspace(session.workspaceId);
  if (!portfolio) return NextResponse.json({ error: "Portfolio is not configured." }, { status: 404 });

  const db = getDatabase();
  const [latest] = await db
    .select({
      revisionNumber: portfolioRevisions.revisionNumber,
      contentHash: portfolioRevisions.contentHash,
      createdAt: portfolioRevisions.createdAt
    })
    .from(portfolioRevisions)
    .where(and(
      eq(portfolioRevisions.portfolioId, portfolio.id),
      eq(portfolioRevisions.workspaceId, session.workspaceId)
    ))
    .orderBy(desc(portfolioRevisions.revisionNumber))
    .limit(1);

  return NextResponse.json({ revision: latest ?? null });
}

export async function POST(request: NextRequest) {
  const session = await getOwnerSession();
  if (!session?.workspaceId) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }
  if (!isSameOriginRequest(request.headers.get("origin"), request.nextUrl.origin)) {
    return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "A valid JSON body is required." }, { status: 400 });
  }

  const parsed = createRevisionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Revision request is invalid." }, { status: 400 });
  }

  const portfolio = await getPortfolioForWorkspace(session.workspaceId);
  if (!portfolio) return NextResponse.json({ error: "Portfolio is not configured." }, { status: 404 });

  try {
    const revision = await createPortfolioRevision({
      portfolioId: portfolio.id,
      workspaceId: session.workspaceId,
      expectedRevisionNumber: parsed.data.expectedRevisionNumber
    });
    return NextResponse.json({ revision }, { status: 201 });
  } catch (error) {
    if (error instanceof PortfolioNotFoundError) {
      return NextResponse.json({ error: "Portfolio was not found." }, { status: 404 });
    }
    if (error instanceof PortfolioRevisionConflictError) {
      return NextResponse.json({
        error: error.message,
        currentRevisionNumber: error.currentRevisionNumber
      }, { status: 409 });
    }
    return NextResponse.json({ error: "A content snapshot could not be created." }, { status: 500 });
  }
}
