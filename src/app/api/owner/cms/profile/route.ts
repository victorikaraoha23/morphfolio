import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";

import { getOwnerSession } from "@/lib/auth/session";
import { getDatabase } from "@/lib/db";
import { portfolioProfiles } from "@/lib/db/cms-schema";
import { getPortfolioForWorkspace } from "@/lib/cms/access";
import { portfolioProfileInputSchema } from "@/lib/cms/schemas";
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
  const [profile] = await db
    .select()
    .from(portfolioProfiles)
    .where(and(
      eq(portfolioProfiles.portfolioId, portfolio.id),
      eq(portfolioProfiles.workspaceId, session.workspaceId)
    ))
    .limit(1);

  return NextResponse.json({ profile: profile ?? null });
}

export async function PUT(request: NextRequest) {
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

  const parsed = portfolioProfileInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Profile validation failed.", issues: parsed.error.issues }, { status: 400 });
  }

  const portfolio = await getPortfolioForWorkspace(session.workspaceId);
  if (!portfolio) return NextResponse.json({ error: "Portfolio is not configured." }, { status: 404 });

  const values = {
    portfolioId: portfolio.id,
    workspaceId: session.workspaceId,
    displayName: parsed.data.displayName,
    headline: parsed.data.headline ?? null,
    biography: parsed.data.biography ?? null,
    location: parsed.data.location ?? null,
    avatarUrl: parsed.data.avatarUrl ?? null,
    contactEmail: parsed.data.contactEmail ?? null,
    availability: parsed.data.availability ?? null,
    updatedAt: new Date()
  };

  const db = getDatabase();
  const [profile] = await db
    .insert(portfolioProfiles)
    .values(values)
    .onConflictDoUpdate({
      target: [portfolioProfiles.portfolioId, portfolioProfiles.workspaceId],
      set: {
        displayName: values.displayName,
        headline: values.headline,
        biography: values.biography,
        location: values.location,
        avatarUrl: values.avatarUrl,
        contactEmail: values.contactEmail,
        availability: values.availability,
        updatedAt: values.updatedAt
      }
    })
    .returning();

  return NextResponse.json({ profile });
}
