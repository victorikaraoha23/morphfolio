import { NextRequest, NextResponse } from "next/server";
import { and, asc, eq } from "drizzle-orm";

import { getOwnerSession } from "@/lib/auth/session";
import { getDatabase } from "@/lib/db";
import { portfolioProjects } from "@/lib/db/cms-schema";
import { getPortfolioForWorkspace } from "@/lib/cms/access";
import { portfolioProjectInputSchema } from "@/lib/cms/schemas";
import { isSameOriginRequest } from "@/lib/security/request-origin.mjs";

export const runtime = "nodejs";

export async function GET() {
  const session = await getOwnerSession();
  if (!session?.workspaceId) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const portfolio = await getPortfolioForWorkspace(session.workspaceId);
  if (!portfolio) return NextResponse.json({ error: "Portfolio is not configured." }, { status: 404 });

  const db = getDatabase();
  const projects = await db
    .select()
    .from(portfolioProjects)
    .where(and(
      eq(portfolioProjects.portfolioId, portfolio.id),
      eq(portfolioProjects.workspaceId, session.workspaceId)
    ))
    .orderBy(asc(portfolioProjects.sortOrder), asc(portfolioProjects.createdAt));

  return NextResponse.json({ projects });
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

  const parsed = portfolioProjectInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Project validation failed.", issues: parsed.error.issues }, { status: 400 });
  }

  const portfolio = await getPortfolioForWorkspace(session.workspaceId);
  if (!portfolio) return NextResponse.json({ error: "Portfolio is not configured." }, { status: 404 });

  const db = getDatabase();
  try {
    const [project] = await db
      .insert(portfolioProjects)
      .values({
        portfolioId: portfolio.id,
        workspaceId: session.workspaceId,
        sourceProjectId: parsed.data.sourceProjectId ?? null,
        title: parsed.data.title,
        slug: parsed.data.slug,
        summary: parsed.data.summary ?? null,
        description: parsed.data.description ?? null,
        category: parsed.data.category ?? null,
        status: parsed.data.status,
        technologies: parsed.data.technologies,
        imageUrl: parsed.data.imageUrl ?? null,
        demoUrl: parsed.data.demoUrl ?? null,
        sourceUrl: parsed.data.sourceUrl ?? null,
        featured: parsed.data.featured,
        sortOrder: parsed.data.sortOrder
      })
      .returning();

    return NextResponse.json({ project }, { status: 201 });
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
    return NextResponse.json({ error: "The project could not be saved." }, { status: 500 });
  }
}
