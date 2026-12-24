import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { and, eq } from "drizzle-orm";

import { PublishingSetup } from "@/components/owner/publishing/publishing-setup";
import { PublishingDeployments } from "@/components/owner/publishing/publishing-deployments";
import { getOwnerSession } from "@/lib/auth/session";
import { getDatabase } from "@/lib/db";
import { getPortfolioForWorkspace } from "@/lib/cms/access";
import { portfolioPublicationTargets } from "@/lib/db/cms-schema";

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
    pagesSetupStatus: portfolioPublicationTargets.pagesSetupStatus
  }).from(portfolioPublicationTargets).where(and(
    eq(portfolioPublicationTargets.portfolioId, portfolio.id),
    eq(portfolioPublicationTargets.workspaceId, session.workspaceId)
  )).limit(1);

  return (
    <main id="main-content" className="shell min-h-[80vh] py-10 sm:py-14">
      <div className="mb-7 flex flex-wrap items-center justify-between gap-3">
        <Link href="/owner/templates" className="text-xs font-semibold text-muted hover:text-foreground">← Back to preview</Link>
        <span className="status-pill">Publish · Final step</span>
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
          <PublishingDeployments enabled={true} />
        </div>
      </div>
    </main>
  );
}
