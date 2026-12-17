import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";

import { getOwnerSession } from "@/lib/auth/session";
import { getDatabase } from "@/lib/db";
import { portfolioProjects } from "@/lib/db/cms-schema";
import { getPortfolioForWorkspace } from "@/lib/cms/access";
import { updatePortfolioProjectInputSchema } from "@/lib/cms/schemas";
import { isSameOriginRequest } from "@/lib/security/request-origin.mjs";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ projectId: string }> };

export async function PATCH(request: NextRequest, context: RouteContext) {
  const session = await getOwnerSession();
  if (!session?.workspaceId) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }
  if (!isSameOriginRequest(request.headers.get("origin"), request.nextUrl.origin)) {
    return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  }

  const { projectId } = await context.params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(projectId)) {
    return NextResponse.json({ error: "Project was not found." }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "A valid JSON body is required." }, { status: 400 });
  }

  const parsed = updatePortfolioProjectInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Project validation failed.", issues: parsed.error.issues }, { status: 400 });
  }
  const updates = Object.fromEntries(
    Object.entries(parsed.data).filter(([, value]) => value !== undefined)
  ) as Partial<typeof portfolioProjects.$inferInsert>;
  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: "At least one project field must be provided." }, { status: 400 });
  }

  const portfolio = await getPortfolioForWorkspace(session.workspaceId);
  if (!portfolio) return NextResponse.json({ error: "Portfolio is not configured." }, { status: 404 });

  const db = getDatabase();
  try {
    const [project] = await db
      .update(portfolioProjects)
      .set({ ...updates, updatedAt: new Date() })
      .where(and(
        eq(portfolioProjects.id, projectId),
        eq(portfolioProjects.portfolioId, portfolio.id),
        eq(portfolioProjects.workspaceId, session.workspaceId)
      ))
      .returning();

    if (!project) return NextResponse.json({ error: "Project was not found." }, { status: 404 });
    return NextResponse.json({ project });
  } catch (error) {
    const code = typeof error === "object" && error !== null && "code" in error
      ? String(error.code)
      : null;
    if (code === "23505") {
      return NextResponse.json({ error: "A project with this slug or GitHub source already exists." }, { status: 409 });
    }
    if (code === "23503") {
      return NextResponse.json({ error: "The selected GitHub project does not belong to this workspace." }, { status: 400 });
    }
    return NextResponse.json({ error: "The project could not be updated." }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  const session = await getOwnerSession();
  if (!session?.workspaceId) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }
  if (!isSameOriginRequest(request.headers.get("origin"), request.nextUrl.origin)) {
    return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  }

  const { projectId } = await context.params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(projectId)) {
    return NextResponse.json({ error: "Project was not found." }, { status: 404 });
  }

  const portfolio = await getPortfolioForWorkspace(session.workspaceId);
  if (!portfolio) return NextResponse.json({ error: "Portfolio is not configured." }, { status: 404 });

  const db = getDatabase();
  const [deleted] = await db
    .delete(portfolioProjects)
    .where(and(
      eq(portfolioProjects.id, projectId),
      eq(portfolioProjects.portfolioId, portfolio.id),
      eq(portfolioProjects.workspaceId, session.workspaceId)
    ))
    .returning({ id: portfolioProjects.id });

  if (!deleted) return NextResponse.json({ error: "Project was not found." }, { status: 404 });
  return NextResponse.json({ deleted: true });
}
