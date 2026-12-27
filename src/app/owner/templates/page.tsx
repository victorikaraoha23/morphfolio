import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { and, desc, eq } from "drizzle-orm";

import { TemplatePreview } from "@/components/owner/templates/template-preview";
import { getOwnerSession } from "@/lib/auth/session";
import { getDatabase } from "@/lib/db";
import { portfolioPublicationTargets, portfolioRevisions } from "@/lib/db/cms-schema";
import { getPortfolioForWorkspace } from "@/lib/cms/access";
import { portfolioSnapshotSchema } from "@/lib/cms/snapshot";
import { renderFolioEditorial } from "@/lib/templates/folio-editorial";

export const metadata: Metadata = {
  title: "Preview portfolio",
  robots: { index: false, follow: false }
};

export default async function TemplatesPage() {
  const session = await getOwnerSession();
  if (!session) redirect("/sign-in");
  if (!session.workspaceId) redirect("/sign-in?error=workspace");

  const portfolio = await getPortfolioForWorkspace(session.workspaceId);
  if (!portfolio) {
    return <main id="main-content" className="shell min-h-[80vh] py-10"><p className="notice-error">Portfolio setup is incomplete.</p></main>;
  }

  const db = getDatabase();
  const [latest, target] = await Promise.all([
    db.select({
      revisionNumber: portfolioRevisions.revisionNumber,
      snapshot: portfolioRevisions.snapshot,
      createdAt: portfolioRevisions.createdAt
    }).from(portfolioRevisions).where(and(
      eq(portfolioRevisions.portfolioId, portfolio.id),
      eq(portfolioRevisions.workspaceId, session.workspaceId)
    )).orderBy(desc(portfolioRevisions.revisionNumber)).limit(1).then((rows) => rows[0]),
    db.select({ lastPublishedRevisionNumber: portfolioPublicationTargets.lastPublishedRevisionNumber, lastKnownGoodCommitSha: portfolioPublicationTargets.lastKnownGoodCommitSha })
      .from(portfolioPublicationTargets).where(and(
        eq(portfolioPublicationTargets.portfolioId, portfolio.id),
        eq(portfolioPublicationTargets.workspaceId, session.workspaceId)
      )).limit(1).then((rows) => rows[0])
  ]);

  const parsed = latest ? portfolioSnapshotSchema.safeParse(latest.snapshot) : null;
  const snapshot = parsed?.success ? parsed.data : null;
  const generatedDesign = snapshot?.design && "pages" in snapshot.design ? snapshot.design : null;
  const isCurrentPublishedRevision = Boolean(latest && target?.lastKnownGoodCommitSha && target.lastPublishedRevisionNumber === latest.revisionNumber);
  const rendered = snapshot && (generatedDesign || isCurrentPublishedRevision) ? renderFolioEditorial(snapshot) : null;
  const revisionNumber = latest?.revisionNumber ?? 0;
  const previewPages = rendered && snapshot ? Object.entries(rendered.files)
    .filter(([filename]) => filename.endsWith(".html"))
    .map(([filename, html]) => {
      const slug = filename === "index.html" ? "home" : filename.replace(/\.html$/, "");
      const generatedPage = generatedDesign?.pages.find((item) => item.slug === slug);
      const contentPage = snapshot.pages.find((item) => item.slug === slug);
      return { slug, title: generatedPage?.title ?? contentPage?.title ?? (slug === "home" ? "Home" : slug), html };
    }) : [];

  return (
    <main id="main-content" className="shell min-h-[80vh] py-10 sm:py-14">
      <div className="mb-7 flex flex-wrap items-center justify-between gap-3">
        <Link href="/owner/cms" className="text-xs font-semibold text-muted hover:text-foreground">← Back to Studio</Link>
        <span className="status-pill">Website preview</span>
      </div>
      <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div><p className="eyebrow">Your saved design</p><h1 className="mt-2 text-3xl font-bold tracking-[-.055em] sm:text-4xl">Preview your website</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-muted">Inspect every page and check desktop and mobile layouts. This is the saved revision; your live website stays unchanged until you publish.</p></div>
        <div className="flex flex-wrap gap-2"><Link href="/owner/cms" className="secondary-button">Refine in Studio</Link>{previewPages.length > 0 ? <Link href="/owner/publishing" className="primary-button">Publish website →</Link> : null}</div>
      </div>
      {!latest ? (
        <section className="surface-card p-7 sm:p-9"><p className="eyebrow">First design</p><h2 className="mt-2 text-xl font-bold">Your website starts with your brief.</h2><p className="mt-2 max-w-xl text-sm leading-6 text-muted">Open Studio and describe the website you want. You can add your profile, projects, and GitHub connection later.</p><Link href="/owner/cms" className="primary-button mt-5">Create your website</Link></section>
      ) : !parsed?.success ? (
        <section className="surface-card p-7"><h2 className="font-bold">This revision cannot be previewed.</h2><p className="mt-2 text-sm text-muted">The saved snapshot does not match the current supported content schema. Return to Studio to create a new revision.</p><Link href="/owner/cms" className="secondary-button mt-4">Return to Studio</Link></section>
      ) : !generatedDesign && !isCurrentPublishedRevision ? (
        <section className="surface-card p-7 sm:p-9"><p className="eyebrow">Original design needed</p><h2 className="mt-2 text-xl font-bold">This revision has content, but no AI-designed website yet.</h2><p className="mt-2 max-w-xl text-sm leading-6 text-muted">MorphFolio no longer publishes a preset layout as a substitute for your design. Create an original website in Studio first; your existing live website remains unchanged.</p><Link href="/owner/cms" className="primary-button mt-5">Create your original design</Link></section>
      ) : previewPages.length > 0 ? <>
        {!generatedDesign ? <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-panel p-4"><div><p className="text-sm font-semibold">Existing published design</p><p className="mt-1 text-xs leading-5 text-muted">This is your current live revision. New designs are created freely in Studio; your live site stays unchanged until you publish a replacement.</p></div><Link href="/owner/cms" className="text-xs font-semibold text-brand underline">Create a new design</Link></div> : null}
        <TemplatePreview pages={previewPages} revisionNumber={revisionNumber} />
      </> : (
        <section className="surface-card p-7"><h2 className="font-bold">The saved website has no previewable pages.</h2><p className="mt-2 text-sm text-muted">Create a new revision in Studio to prepare a complete website preview.</p><Link href="/owner/cms" className="secondary-button mt-4">Return to Studio</Link></section>
      )}
    </main>
  );
}
