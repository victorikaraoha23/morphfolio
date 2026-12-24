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
  const previewReady = Number(metrics?.revisions_total ?? 0) > 0;
  const sitePublished = Number(metrics?.successful_deployments_total ?? 0) > 0 && metrics?.pages_setup_status === "configured";
  const destinationConnected = metrics?.publication_connection_status === "active";

  const steps = [
    { title: "Connect GitHub", detail: "Allow MorphFolio to find your projects. You choose what appears on your website.", href: "/api/github/install", action: "Connect GitHub", done: installation },
    { title: "Choose your projects", detail: "Select the GitHub repositories you want to feature.", href: "/owner/repositories", action: "Choose projects", done: installation && projectsReady },
    { title: "Edit and preview", detail: "Add your introduction, refine the content, and check the finished site.", href: "/owner/cms", action: "Edit portfolio", done: profileReady && previewReady },
    { title: "Publish your website", detail: "Connect a GitHub repository. MorphFolio prepares the publishing branch and guides you through the one-time GitHub Pages setting.", href: "/owner/publishing", action: destinationConnected ? "Finish publishing" : "Set up publishing", done: sitePublished }
  ];
  const completedSteps = steps.filter((step) => step.done).length;
  const nextStep = steps.find((step) => !step.done);
  const progress = Math.round((completedSteps / steps.length) * 100);

  const workflow = [
    { number: "01", title: "Connect GitHub", description: "Give MorphFolio access to find your repositories.", href: "/api/github/install", action: "Connect GitHub", complete: installation },
    { number: "02", title: "Choose your projects", description: "Select the repositories you want to feature on your portfolio.", href: "/owner/repositories", action: "Manage projects", complete: installation && projectsReady },
    { number: "03", title: "Edit and preview", description: "Add your introduction, refine details, and check the finished site.", href: "/owner/cms", action: "Edit portfolio", complete: profileReady && previewReady },
    { number: "04", title: "Publish your website", description: "Put your portfolio online and return here whenever you update it.", href: "/owner/publishing", action: sitePublished ? "View live publishing" : "Set up publishing", complete: sitePublished }
  ];

  return (
    <main id="main-content" className="shell min-h-[80vh] py-8 sm:py-12">
      <section className="mb-8 overflow-hidden rounded-[24px] border border-line bg-panel p-6 sm:p-9">
        <div className="grid gap-8 lg:grid-cols-[1fr_240px] lg:items-center">
          <div className="max-w-2xl">
            <p className="eyebrow">Your portfolio workspace</p>
            <h1 className="mt-3 text-3xl font-bold tracking-[-.06em] sm:text-4xl">{sitePublished ? "Your portfolio is online." : "Build your portfolio, step by step."}</h1>
            <p className="mt-3 max-w-xl text-sm leading-7 text-muted">{sitePublished ? "Your website has been published. Make changes in Build, then publish again when you're ready." : "Everything you need is organized here. Choose projects, review the content, shape your website, then publish it when it is ready."}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              {nextStep ? <Link href={nextStep.href} className="primary-button">{nextStep.action}<ChevronRight size={15} /></Link> : <Link href="/owner/publishing" className="primary-button">View publishing status<ChevronRight size={15} /></Link>}
              <Link href="/owner/cms" className="secondary-button">Edit portfolio</Link>
            </div>
          </div>
          <div className="rounded-2xl border border-line bg-background p-5">
            <div className="flex items-end justify-between"><span className="text-xs font-semibold text-muted">Setup progress</span><span className="text-2xl font-bold tabular-nums">{progress}%</span></div>
            <div className="mt-4 h-2 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-brand transition-[width]" style={{ width: progress + "%" }} /></div>
            <p className="mt-3 text-xs text-muted">{completedSteps} of {steps.length} milestones complete</p>
            <p className="mt-4 border-t border-line pt-3 text-xs leading-5 text-muted">Your work stays private until you choose to publish it.</p>
          </div>
        </div>
      </section>

      <section aria-labelledby="workflow-heading" className="mb-9">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div><p className="eyebrow">A clear path to launch</p><h2 id="workflow-heading" className="mt-1 text-xl font-bold tracking-tight">Your workflow</h2></div>
          <span className="text-xs text-muted">Complete these in order</span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {workflow.map((item) => (
            <article key={item.number} className="surface-card flex min-h-[205px] flex-col p-5">
              <div className="flex items-center justify-between gap-3">
                <span className="font-mono text-xs text-muted">{item.number}</span>
                <span className={`status-pill ${item.complete ? "border-positive/30 text-positive" : ""}`}>{item.complete ? "Complete" : "To do"}</span>
              </div>
              <h3 className="mt-5 text-base font-bold">{item.title}</h3>
              <p className="mt-2 flex-1 text-sm leading-6 text-muted">{item.description}</p>
              <Link href={item.href} className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-brand">{item.action}<ChevronRight size={14} /></Link>
            </article>
          ))}
        </div>
      </section>

      <section aria-labelledby="workspace-tools-heading">
        <div className="mb-4"><p className="eyebrow">When you need them</p><h2 id="workspace-tools-heading" className="mt-1 text-xl font-bold tracking-tight">Workspace tools</h2></div>
        <div className="grid gap-3 md:grid-cols-3">
          <Link href="/owner/drafts" className="surface-card group p-5 transition-colors hover:border-brand"><p className="text-sm font-bold">Review project descriptions</p><p className="mt-1 text-sm leading-6 text-muted">Approve or adjust AI-prepared descriptions before they appear on your site.</p><span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-brand">Review content <ChevronRight size={14} /></span></Link>
          <Link href="/owner/templates" className="surface-card group p-5 transition-colors hover:border-brand"><p className="text-sm font-bold">Website preview</p><p className="mt-1 text-sm leading-6 text-muted">See how your portfolio looks before you publish changes.</p><span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-brand">Open preview <ChevronRight size={14} /></span></Link>
          <Link href="/owner/activity" className="surface-card group p-5 transition-colors hover:border-brand"><p className="text-sm font-bold">Reports and activity</p><p className="mt-1 text-sm leading-6 text-muted">Check recent updates, publishing history, and anything that needs attention.</p><span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-brand">View activity <ChevronRight size={14} /></span></Link>
        </div>
      </section>
    </main>
  );
}
