import { NextRequest, NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { getOwnerSession } from "@/lib/auth/session";
import { getDatabase } from "@/lib/db";
import { portfolios } from "@/lib/db/saas-schema";
import { getPortfolioForWorkspace } from "@/lib/cms/access";
import { isSameOriginRequest } from "@/lib/security/request-origin.mjs";

const schema = z.object({ locale: z.enum(["en", "fr", "es"]) }).strict();

export async function PUT(request: NextRequest) {
  const session = await getOwnerSession();
  if (!session?.workspaceId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!isSameOriginRequest(request.headers.get("origin"), request.nextUrl.origin)) {
    return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  }
  let body: unknown;
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: "A valid JSON body is required." }, { status: 400 });
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Choose English, French, or Spanish." }, { status: 400 });
  const portfolio = await getPortfolioForWorkspace(session.workspaceId);
  if (!portfolio) return NextResponse.json({ error: "Portfolio is not configured." }, { status: 404 });
  const db = getDatabase();
  await db.update(portfolios).set({
    settings: sql`jsonb_set(coalesce(${portfolios.settings}, '{}'::jsonb), '{siteLocale}', to_jsonb(${parsed.data.locale}::text), true)`,
    updatedAt: new Date()
  }).where(sql`${portfolios.id} = ${portfolio.id} AND ${portfolios.workspaceId} = ${session.workspaceId}`);
  return NextResponse.json({ locale: parsed.data.locale }, { headers: { "Cache-Control": "private, no-store" } });
}
