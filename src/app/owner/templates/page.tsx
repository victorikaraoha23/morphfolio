import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { and, desc, eq } from "drizzle-orm";

import { DashboardNav } from "@/components/owner/dashboard-nav";
import { TemplatePreview } from "@/components/owner/templates/template-preview";
import { getOwnerSession } from "@/lib/auth/session";
import { getDatabase } from "@/lib/db";
import { portfolioRevisions } from "@/lib/db/cms-schema";
import { getPortfolioForWorkspace } from "@/lib/cms/access";
import { portfolioSnapshotSchema } from "@/lib/cms/snapshot";
import { renderFolioEditorial } from "@/lib/templates/folio-editorial";

export const metadata: Metadata = {
  title: "Templates & preview",
  robots: { index: false, follow: false }
};

export default async function TemplatesPage() {
  const session = await getOwnerSession();
  if (!session) redirect("/sign-in");
  if (!session.workspaceId) redirect("/sign-in?error=workspace");

  const portfolio = await getPortfolioForWorkspace(session.workspaceId);
  if (!portfolio) {
    return <main className="shell min-h-[80vh] py-10"><DashboardNav email={session.email ?? session.login} /><p className="notice-error">Portfolio setup is incomplete.</p></main>;
  }

  const db = getDatabase();
  const [latest] = await db.select({
    revisionNumber: portfolioRevisions.revisionNumber,
    snapshot: portfolioRevisions.snapshot,
    createdAt: portfolioRevisions.createdAt
  }).from(portfolioRevisions).where(and(
    eq(portfolioRevisions.portfolioId, portfolio.id),
    eq(portfolioRevisions.workspaceId, session.workspaceId)
  )).orderBy(desc(portfolioRevisions.revisionNumber)).limit(1);

  const parsed = latest ? portfolioSnapshotSchema.safeParse(latest.snapshot) : null;
  const html = parsed?.success ? renderFolioEditorial(parsed.data).files["index.html"] : null;

  return (
    <main className="shell min-h-[80vh] py-10 sm:py-14">
      <DashboardNav email={session.email ?? session.login} />
      <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div><p className="eyebrow">Design & presentation</p><h1 className="mt-2 text-3xl font-bold tracking-[-.055em] sm:text-4xl">Choose how your work appears.</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-muted">Preview your saved portfolio content in a real, responsive static template. Your published site remains independent of MorphFolio.</p></div>
        <div className="flex flex-wrap gap-2"><a href="/api/owner/portfolio/export" className="primary-button">Download static site</a><Link href="/owner/cms" className="secondary-button">Edit portfolio content</Link></div>
      </div>
      <div className="mb-5 flex flex-wrap items-center gap-2"><span className="status-pill">1 template available</span><span className="status-pill">Static HTML output</span><span className="status-pill">Publishing in development</span></div>
      {!latest ? (
        <section className="surface-card p-7 sm:p-9"><p className="eyebrow">Folio Editorial</p><h2 className="mt-2 text-xl font-bold">Save your first content snapshot.</h2><p className="mt-2 max-w-xl text-sm leading-6 text-muted">The template preview uses an immutable CMS snapshot so it always represents a specific, reviewable version of your content.</p><Link href="/owner/cms" className="primary-button mt-5">Open Portfolio CMS</Link></section>
      ) : !parsed?.success ? (
        <section className="surface-card p-7"><h2 className="font-bold">This revision cannot be previewed.</h2><p className="mt-2 text-sm text-muted">The saved snapshot does not match the current supported content schema. Create a new snapshot from the CMS.</p><Link href="/owner/cms" className="secondary-button mt-4">Return to CMS</Link></section>
      ) : html ? <TemplatePreview html={html} revisionNumber={latest.revisionNumber} /> : null}
    </main>
  );
}
