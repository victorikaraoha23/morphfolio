import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { and, desc, eq } from "drizzle-orm";

import { PublishingSetup } from "@/components/owner/publishing/publishing-setup";
import { PublishingDeployments } from "@/components/owner/publishing/publishing-deployments";
import { getOwnerSession } from "@/lib/auth/session";
import { getDatabase } from "@/lib/db";
import { getPortfolioForWorkspace } from "@/lib/cms/access";
import { portfolioPublicationTargets, portfolioRevisions } from "@/lib/db/cms-schema";
import { portfolioSnapshotSchema } from "@/lib/cms/snapshot";

export const metadata: Metadata = {
  title: "Publishing",
  robots: { index: false, follow: false }
};


export default async function PublishingPage() {
  const session = await getOwnerSession();
  if (!session) redirect("/sign-in");
  if (!session.workspaceId) redirect("/sign-in?error=workspace");

  const portfolio = await getPortfolioForWorkspace(session.workspaceId);
  if (!portfolio) {
    return <main id="main-content" className="shell min-h-[80vh] py-10"><p className="notice-error">Portfolio setup is incomplete.</p></main>;
  }

  const db = getDatabase();
  const [target] = await db.select({
    repositoryOwner: portfolioPublicationTargets.repositoryOwner,
    repositoryName: portfolioPublicationTargets.repositoryName,
    repositoryHtmlUrl: portfolioPublicationTargets.repositoryHtmlUrl,
    branchName: portfolioPublicationTargets.branchName,
    pagesSetupStatus: portfolioPublicationTargets.pagesSetupStatus,
    lastPublishedRevisionNumber: portfolioPublicationTargets.lastPublishedRevisionNumber,
    lastKnownGoodCommitSha: portfolioPublicationTargets.lastKnownGoodCommitSha
  }).from(portfolioPublicationTargets).where(and(
    eq(portfolioPublicationTargets.portfolioId, portfolio.id),
    eq(portfolioPublicationTargets.workspaceId, session.workspaceId)
  )).limit(1);

  const [latestRevision] = await db.select({ revisionNumber: portfolioRevisions.revisionNumber, snapshot: portfolioRevisions.snapshot })
    .from(portfolioRevisions)
    .where(and(eq(portfolioRevisions.portfolioId, portfolio.id), eq(portfolioRevisions.workspaceId, session.workspaceId)))
    .orderBy(desc(portfolioRevisions.revisionNumber)).limit(1);
  const parsedRevision = latestRevision ? portfolioSnapshotSchema.safeParse(latestRevision.snapshot) : null;
  const hasAiDesign = Boolean(parsedRevision?.success && parsedRevision.data.design && "pages" in parsedRevision.data.design);
  const hasExistingPublishedSite = Boolean(target?.lastKnownGoodCommitSha);
  const isCurrentPublishedRevision = Boolean(latestRevision && target?.lastPublishedRevisionNumber === latestRevision.revisionNumber && hasExistingPublishedSite);
  const canPublish = hasAiDesign || isCurrentPublishedRevision;

  return (
    <main id="main-content" className="shell min-h-[80vh] py-10 sm:py-14">
      <div className="mb-7 flex flex-wrap items-center justify-between gap-3">
        <Link href="/owner/templates" className="text-xs font-semibold text-muted hover:text-foreground">← Back to preview</Link>
        <span className="status-pill">Publish when ready</span>
      </div>
      <div className="mb-8">
        <p className="eyebrow">Your website</p>
        <h1 className="mt-2 text-3xl font-bold tracking-[-.055em] sm:text-4xl">Publish your portfolio</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">Connect a place for your website files once. Then publish your saved portfolio whenever you are ready. Your source repositories and default branches stay untouched.</p>
      </div>
      <div className="grid gap-4 lg:grid-cols-[.8fr_1.2fr] lg:items-start">
        <div className="space-y-3">
          <div className="surface-card p-5"><p className="eyebrow">1 · Website location</p><p className="mt-2 text-sm leading-6 text-muted">Choose the GitHub repository where the static website will live.</p></div>
          <div className="surface-card p-5"><p className="eyebrow">2 · GitHub Pages</p><p className="mt-2 text-sm leading-6 text-muted">Enable Pages from the dedicated publishing branch when prompted.</p></div>
          <div className="surface-card p-5"><p className="eyebrow">3 · Publish</p><p className="mt-2 text-sm leading-6 text-muted">Publish changes and get your live website address here.</p></div>
        </div>
        <div className="space-y-6">
          <PublishingSetup initialTarget={target ?? null} />
          {hasAiDesign || hasExistingPublishedSite ? <PublishingDeployments enabled={true} canPublish={canPublish} /> : <section className="surface-card p-6 sm:p-8">
            <p className="eyebrow">One more thing</p>
            <h2 className="mt-2 text-xl font-bold">Create your original website first.</h2>
            <p className="mt-2 text-sm leading-6 text-muted">Your publishing destination can be connected now. Once Studio has saved an AI-designed website, publishing controls will appear here. MorphFolio will not substitute a preset layout.</p>
            <Link href="/owner/cms" className="primary-button mt-5">Open Studio</Link>
          </section>}
        </div>
      </div>
    </main>
  );
}
