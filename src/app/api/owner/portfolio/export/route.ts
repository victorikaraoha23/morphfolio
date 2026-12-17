import { and, desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { getOwnerSession } from "@/lib/auth/session";
import { getPortfolioForWorkspace } from "@/lib/cms/access";
import { portfolioSnapshotSchema } from "@/lib/cms/snapshot";
import { getDatabase } from "@/lib/db";
import { portfolioRevisions } from "@/lib/db/cms-schema";
import { renderFolioEditorial } from "@/lib/templates/folio-editorial";
import { createPortfolioTarGzip } from "@/lib/templates/archive";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getOwnerSession();
  if (!session) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }
  if (!session.workspaceId) {
    return NextResponse.json({ error: "Workspace is unavailable." }, { status: 403 });
  }

  const portfolio = await getPortfolioForWorkspace(session.workspaceId);
  if (!portfolio) {
    return NextResponse.json({ error: "Portfolio was not found." }, { status: 404 });
  }

  const db = getDatabase();
  const [revision] = await db.select({
    revisionNumber: portfolioRevisions.revisionNumber,
    snapshot: portfolioRevisions.snapshot
  }).from(portfolioRevisions).where(and(
    eq(portfolioRevisions.portfolioId, portfolio.id),
    eq(portfolioRevisions.workspaceId, session.workspaceId)
  )).orderBy(desc(portfolioRevisions.revisionNumber)).limit(1);

  if (!revision) {
    return NextResponse.json({ error: "Save a portfolio revision before exporting." }, { status: 409 });
  }

  const parsed = portfolioSnapshotSchema.safeParse(revision.snapshot);
  if (!parsed.success) {
    return NextResponse.json({ error: "The saved portfolio revision is not exportable." }, { status: 422 });
  }

  try {
    const rendered = renderFolioEditorial(parsed.data);
    const files = {
      ...rendered.files,
      ".nojekyll": "",
      "README.txt": [
        "MorphFolio static portfolio export",
        "",
        `Template: ${rendered.templateId}`,
        `Source revision: ${revision.revisionNumber}`,
        `Pages: ${rendered.pageCount}`,
        "",
        "This export is a standalone static website.",
        "Upload the contents of this folder to the root of a GitHub Pages publishing source.",
        "No MorphFolio server or runtime is required to serve these files.",
        "External project images and links remain hosted at their original URLs."
      ].join("\n"),
      "manifest.json": JSON.stringify({
        formatVersion: 1,
        templateId: rendered.templateId,
        sourceRevision: revision.revisionNumber,
        generatedAt: new Date().toISOString(),
        files: Object.keys(rendered.files).sort()
      }, null, 2)
    };
    const archive = createPortfolioTarGzip(files);
    const safeName = (portfolio.slug || "portfolio").replace(/[^a-z0-9-]/gi, "-").slice(0, 60) || "portfolio";

    return new Response(new Uint8Array(archive), {
      status: 200,
      headers: {
        "Content-Type": "application/gzip",
        "Content-Disposition": `attachment; filename="${safeName}-r${revision.revisionNumber}.tar.gz"`,
        "Content-Length": String(archive.byteLength),
        "Cache-Control": "private, no-store, max-age=0",
        "X-Content-Type-Options": "nosniff"
      }
    });
  } catch {
    return NextResponse.json({ error: "The portfolio export could not be generated." }, { status: 422 });
  }
}
