import { NextRequest, NextResponse } from "next/server";
import { and, asc, eq, getTableColumns } from "drizzle-orm";
import type { AnyPgTable, PgColumn } from "drizzle-orm/pg-core";
import type { ZodType } from "zod";

import { getOwnerSession } from "@/lib/auth/session";
import { getDatabase } from "@/lib/db";
import { getPortfolioForWorkspace } from "@/lib/cms/access";
import { isSameOriginRequest } from "@/lib/security/request-origin.mjs";

type CmsTable = AnyPgTable & {
  id: PgColumn;
  portfolioId: PgColumn;
  workspaceId: PgColumn;
  sortOrder: PgColumn;
  createdAt: PgColumn;
  updatedAt: PgColumn;
};

type CollectionConfig<TTable extends CmsTable> = {
  table: TTable;
  createSchema: ZodType;
  updateSchema: ZodType;
  label: string;
};

type RouteContext = { params: Promise<{ id: string }> };

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function databaseCode(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error
    ? String(error.code)
    : null;
}

export function createCmsCollectionHandlers<TTable extends CmsTable>(config: CollectionConfig<TTable>) {
  const { table, createSchema, updateSchema, label } = config;

  async function resolveOwner() {
    const session = await getOwnerSession();
    if (!session?.workspaceId) return { response: NextResponse.json({ error: "Authentication required." }, { status: 401 }) };
    const portfolio = await getPortfolioForWorkspace(session.workspaceId);
    if (!portfolio) return { response: NextResponse.json({ error: "Portfolio is not configured." }, { status: 404 }) };
    return { session, portfolio };
  }

  function checkOrigin(request: NextRequest) {
    return isSameOriginRequest(request.headers.get("origin"), request.nextUrl.origin);
  }

  async function GET() {
    const owner = await resolveOwner();
    if ("response" in owner) return owner.response;
    const columns = getTableColumns(table) as Record<string, PgColumn>;
    const db = getDatabase();
    // Drizzle cannot resolve its conditional table-selection types through this generic factory.
    // The table and every identifier are fixed by trusted route modules; values remain parameterized.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const dynamicDb = db as unknown as any;
    const records = await dynamicDb.select().from(table).where(and(
      eq(columns.portfolioId, owner.portfolio.id),
      eq(columns.workspaceId, owner.session.workspaceId)
    )).orderBy(asc(columns.sortOrder), asc(columns.createdAt));
    return NextResponse.json({ [label]: records });
  }

  async function POST(request: NextRequest) {
    if (!checkOrigin(request)) return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
    const owner = await resolveOwner();
    if ("response" in owner) return owner.response;

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "A valid JSON body is required." }, { status: 400 });
    }
    const parsed = createSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Validation failed.", issues: parsed.error.issues }, { status: 400 });

    const db = getDatabase();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const dynamicDb = db as unknown as any;
    try {
      const values = {
        ...(parsed.data as Record<string, unknown>),
        portfolioId: owner.portfolio.id,
        workspaceId: owner.session.workspaceId
      } as Record<string, unknown>;
      const [record] = await dynamicDb.insert(table).values(values).returning();
      return NextResponse.json({ [label.slice(0, -1)]: record }, { status: 201 });
    } catch (error) {
      const code = databaseCode(error);
      if (code === "23505") return NextResponse.json({ error: "A record with the same unique value already exists." }, { status: 409 });
      if (code === "23503") return NextResponse.json({ error: "A related record does not belong to this workspace." }, { status: 400 });
      return NextResponse.json({ error: "The record could not be saved." }, { status: 500 });
    }
  }

  async function PATCH(request: NextRequest, context: RouteContext) {
    if (!checkOrigin(request)) return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
    const owner = await resolveOwner();
    if ("response" in owner) return owner.response;

    const { id } = await context.params;
    if (!uuidPattern.test(id)) return NextResponse.json({ error: "Record was not found." }, { status: 404 });
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "A valid JSON body is required." }, { status: 400 });
    }
    const parsed = updateSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Validation failed.", issues: parsed.error.issues }, { status: 400 });
    const updates = Object.fromEntries(Object.entries(parsed.data as Record<string, unknown>).filter(([, value]) => value !== undefined));
    if (Object.keys(updates).length === 0) return NextResponse.json({ error: "At least one field must be provided." }, { status: 400 });

    const columns = getTableColumns(table) as Record<string, PgColumn>;
    const db = getDatabase();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const dynamicDb = db as unknown as any;
    try {
      const [record] = await dynamicDb.update(table).set({
        ...updates,
        updatedAt: new Date()
      } as never).where(and(
        eq(columns.id, id),
        eq(columns.portfolioId, owner.portfolio.id),
        eq(columns.workspaceId, owner.session.workspaceId)
      )).returning();
      if (!record) return NextResponse.json({ error: "Record was not found." }, { status: 404 });
      return NextResponse.json({ [label.slice(0, -1)]: record });
    } catch (error) {
      const code = databaseCode(error);
      if (code === "23505") return NextResponse.json({ error: "A record with the same unique value already exists." }, { status: 409 });
      if (code === "23503") return NextResponse.json({ error: "A related record does not belong to this workspace." }, { status: 400 });
      return NextResponse.json({ error: "The record could not be updated." }, { status: 500 });
    }
  }

  async function DELETE(request: NextRequest, context: RouteContext) {
    if (!checkOrigin(request)) return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
    const owner = await resolveOwner();
    if ("response" in owner) return owner.response;
    const { id } = await context.params;
    if (!uuidPattern.test(id)) return NextResponse.json({ error: "Record was not found." }, { status: 404 });

    const columns = getTableColumns(table) as Record<string, PgColumn>;
    const db = getDatabase();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const dynamicDb = db as unknown as any;
    const [deleted] = await dynamicDb.delete(table).where(and(
      eq(columns.id, id),
      eq(columns.portfolioId, owner.portfolio.id),
      eq(columns.workspaceId, owner.session.workspaceId)
    )).returning({ id: columns.id });
    if (!deleted) return NextResponse.json({ error: "Record was not found." }, { status: 404 });
    return NextResponse.json({ deleted: true });
  }

  return { GET, POST, PATCH, DELETE };
}
