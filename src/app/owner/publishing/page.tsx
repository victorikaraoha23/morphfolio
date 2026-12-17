import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";

import { DashboardNav } from "@/components/owner/dashboard-nav";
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

function installUrl(): string | null {
  const slug = process.env.MORPHFOLIO_PUBLISHING_GITHUB_APP_SLUG?.trim();
  return slug && /^[a-z0-9-]+$/i.test(slug)
    ? `https://github.com/apps/${slug}/installations/new`
    : null;
}

export default async function PublishingPage() {
  const session = await getOwnerSession();
  if (!session) redirect("/sign-in");
  if (!session.workspaceId) redirect("/sign-in?error=workspace");

  const portfolio = await getPortfolioForWorkspace(session.workspaceId);
  if (!portfolio) {
    return <main className="shell min-h-[80vh] py-10"><DashboardNav email={session.email ?? session.login} /><p className="notice-error">Portfolio setup is incomplete.</p></main>;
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
    <main className="shell min-h-[80vh] py-10 sm:py-14">
      <DashboardNav email={session.email ?? session.login} />
      <div className="mb-8">
        <p className="eyebrow">Static website delivery</p>
        <h1 className="mt-2 text-3xl font-bold tracking-[-.055em] sm:text-4xl">Publish your portfolio.</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">Connect a GitHub repository for an independent static site. MorphFolio will publish generated files to a dedicated branch; the live site will not depend on MorphFolio being online.</p>
      </div>
      <PublishingSetup installUrl={installUrl()} initialTarget={target ?? null} />
      <div className="mt-6"><PublishingDeployments enabled={Boolean(target)} /></div>
    </main>
  );
}
