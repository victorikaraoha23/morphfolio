import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { sql } from "drizzle-orm";
import { ChevronRight } from "lucide-react";
import { getOwnerSession } from "@/lib/auth/session";
import { getDatabase } from "@/lib/db";

export const metadata: Metadata = { title: "Workspace overview", robots: { index: false, follow: false } };

export default async function OwnerDashboardPage() {
  const session = await getOwnerSession();
  if (!session) redirect("/sign-in");
  if (!session.workspaceId) redirect("/sign-in?error=workspace");

  const workspaceId = session.workspaceId;
  const ownerId = BigInt(session.githubUserId);
  const db = getDatabase();

  // A single workspace-scoped query supplies the setup status.
  const result = await db.execute(sql`
    WITH current_portfolio AS (
      SELECT id FROM portfolios WHERE workspace_id = ${workspaceId} LIMIT 1
    )
    SELECT
      (SELECT account_login FROM github_installations
        WHERE workspace_id = ${workspaceId} AND account_github_id = ${ownerId}
          AND uninstalled_at IS NULL AND suspended_at IS NULL LIMIT 1) AS installation_login,
      (SELECT count(*)::int FROM portfolio_profiles
        WHERE portfolio_id = (SELECT id FROM current_portfolio)) AS profiles_total,
      (SELECT count(*)::int FROM portfolio_projects
        WHERE portfolio_id = (SELECT id FROM portfolios WHERE workspace_id = ${workspaceId} LIMIT 1)) AS portfolio_projects_total,
      (SELECT count(*)::int FROM portfolio_revisions
        WHERE portfolio_id = (SELECT id FROM portfolios WHERE workspace_id = ${workspaceId} LIMIT 1)) AS revisions_total,
      (SELECT connection_status::text FROM portfolio_publication_targets
        WHERE workspace_id = ${workspaceId} LIMIT 1) AS publication_connection_status,
      (SELECT pages_setup_status::text FROM portfolio_publication_targets
        WHERE workspace_id = ${workspaceId} LIMIT 1) AS pages_setup_status,
      (SELECT count(*)::int FROM portfolio_deployments
        WHERE workspace_id = ${workspaceId} AND status = 'succeeded') AS successful_deployments_total
  `);
  const metrics = result.rows[0] as {
    installation_login: string | null;
    profiles_total: number;
    portfolio_projects_total: number;
    revisions_total: number;
    publication_connection_status: string | null;
    pages_setup_status: string | null;
    successful_deployments_total: number;
  } | undefined;

  const installation = Boolean(metrics?.installation_login);
  const profileReady = Number(metrics?.profiles_total ?? 0) > 0;
  const projectsReady = Number(metrics?.portfolio_projects_total ?? 0) > 0;
  const contentReady = profileReady && projectsReady;
  const previewReady = Number(metrics?.revisions_total ?? 0) > 0;
  const sitePublished = Number(metrics?.successful_deployments_total ?? 0) > 0 && metrics?.pages_setup_status === "configured";
  const destinationConnected = metrics?.publication_connection_status === "active";

  const steps = [
    { title: "Connect GitHub", detail: "Allow MorphFolio to find your projects. You choose what appears on your website.", href: "/api/github/install", action: "Connect GitHub", done: installation },
    { title: "Choose projects and add your introduction", detail: "Pick the GitHub projects you want to show. MorphFolio prepares short descriptions for you to review.", href: "/owner/repositories", action: "Build your portfolio", done: contentReady },
    { title: "Preview your website", detail: "Check the layout and content before anything is published.", href: "/owner/templates", action: "Open preview", done: previewReady },
    { title: "Publish your website", detail: "Connect a GitHub repository. MorphFolio prepares the publishing branch and guides you through the one-time GitHub Pages setting.", href: "/owner/publishing", action: destinationConnected ? "Finish publishing" : "Set up publishing", done: sitePublished }
  ];
  const completedSteps = steps.filter((step) => step.done).length;
  const nextStep = steps.find((step) => !step.done);
  const progress = Math.round((completedSteps / steps.length) * 100);

  return <>
    <main id="main-content" className="shell min-h-[80vh] py-8 sm:py-12">

      <section className="mb-8 overflow-hidden rounded-[24px] border border-line bg-panel p-6 sm:p-8">
        <div className="grid gap-8 lg:grid-cols-[1fr_auto] lg:items-end">
          <div className="max-w-2xl">
            <p className="eyebrow">{completedSteps === steps.length ? "Portfolio ready" : "Your workspace"}</p>
            <h1 className="mt-3 text-3xl font-bold tracking-[-.06em] sm:text-4xl">{completedSteps === steps.length ? "Your portfolio is live." : "Let's get your portfolio out there."}</h1>
            <p className="mt-3 max-w-xl text-sm leading-7 text-muted">{completedSteps === steps.length ? "Your site has been published. Come back whenever you want to refine your story or update your projects." : "A few guided steps take you from GitHub repositories to a polished, independent website. You stay in control of every detail before it goes live."}</p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              {nextStep ? <Link href={nextStep.href} className="primary-button">{nextStep.action}<ChevronRight size={15} /></Link> : <Link href="/owner/publishing" className="primary-button">View publishing status<ChevronRight size={15} /></Link>}
            </div>
          </div>
          <div className="w-full rounded-2xl border border-line bg-background p-5 lg:w-56">
            <div className="flex items-end justify-between"><span className="text-xs font-semibold text-muted">Setup progress</span><span className="text-2xl font-bold tabular-nums">{progress}%</span></div>
            <div className="mt-4 h-2 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-brand transition-[width]" style={{ width: progress + "%" }} /></div>
            <p className="mt-3 text-xs text-muted">{completedSteps} of {steps.length} steps complete</p>
          </div>
        </div>
      </section>



    </main>
  </>;
}
