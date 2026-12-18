import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { sql } from "drizzle-orm";
import { Activity, CheckCircle2, ChevronRight, Clock3, FolderGit2 } from "lucide-react";
import { DashboardNav } from "@/components/owner/dashboard-nav";
import { GitHubIntegrationCard } from "@/components/owner/github-integration-card";
import { getOwnerSession } from "@/lib/auth/session";
import { getDatabase } from "@/lib/db";

export const metadata: Metadata = { title: "Workspace overview", robots: { index: false, follow: false } };

function toIsoTimestamp(value: Date | string): string | null {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function Metric({ label, value, detail, icon: Icon }: { label: string; value: number | string; detail: string; icon: typeof Activity }) {
  return <article className="surface-card p-5 sm:p-6">
    <div className="flex items-center justify-between gap-3"><p className="text-xs font-semibold text-muted">{label}</p><Icon size={18} className="text-brand" aria-hidden="true" /></div>
    <p className="mt-5 text-3xl font-bold tracking-[-.05em] tabular-nums">{value}</p>
    <p className="mt-2 text-xs text-muted">{detail}</p>
  </article>;
}

export default async function OwnerDashboardPage() {
  const session = await getOwnerSession();
  if (!session) redirect("/sign-in");
  if (!session.workspaceId) redirect("/sign-in?error=workspace");

  const workspaceId = session.workspaceId;
  const ownerId = BigInt(session.githubUserId);
  const db = getDatabase();

  // A single workspace-scoped query supplies all first-screen status and metrics.
  const result = await db.execute(sql`
    WITH current_portfolio AS (
      SELECT id FROM portfolios WHERE workspace_id = ${workspaceId} LIMIT 1
    )
    SELECT
      (SELECT account_login FROM github_installations
        WHERE workspace_id = ${workspaceId} AND account_github_id = ${ownerId}
          AND uninstalled_at IS NULL AND suspended_at IS NULL LIMIT 1) AS installation_login,
      (SELECT installed_at FROM github_installations
        WHERE workspace_id = ${workspaceId} AND account_github_id = ${ownerId}
          AND uninstalled_at IS NULL AND suspended_at IS NULL LIMIT 1) AS installation_installed_at,
      (SELECT count(*)::int FROM repositories
        WHERE workspace_id = ${workspaceId} AND is_accessible = true AND is_deleted = false) AS repositories_total,
      (SELECT count(*)::int FROM projects
        WHERE workspace_id = ${workspaceId} AND publication_status = 'pending_review') AS pending_total,
      (SELECT count(*)::int FROM background_jobs
        WHERE workspace_id = ${workspaceId} AND status = 'failed'
          AND (last_error_code IS NULL OR last_error_code <> 'worker_lease_superseded')) AS failed_jobs_total,
      (SELECT count(*)::int FROM portfolio_profiles
        WHERE portfolio_id = (SELECT id FROM current_portfolio)) AS profiles_total,
      (SELECT count(*)::int FROM portfolio_projects
        WHERE portfolio_id = (SELECT id FROM portfolios WHERE workspace_id = ${workspaceId} LIMIT 1)) AS portfolio_projects_total,
      (SELECT count(*)::int FROM portfolio_revisions
        WHERE portfolio_id = (SELECT id FROM portfolios WHERE workspace_id = ${workspaceId} LIMIT 1)) AS revisions_total,
      (SELECT connection_status::text FROM portfolio_publication_targets
        WHERE workspace_id = ${workspaceId} LIMIT 1) AS publication_connection_status,
      (SELECT count(*)::int FROM portfolio_deployments
        WHERE workspace_id = ${workspaceId} AND status = 'succeeded') AS successful_deployments_total
  `);
  const metrics = result.rows[0] as {
    installation_login: string | null;
    installation_installed_at: Date | string | null;
    repositories_total: number;
    pending_total: number;
    failed_jobs_total: number;
    profiles_total: number;
    portfolio_projects_total: number;
    revisions_total: number;
    publication_connection_status: string | null;
    successful_deployments_total: number;
  } | undefined;

  const installedAt = metrics?.installation_installed_at
    ? toIsoTimestamp(metrics.installation_installed_at)
    : null;
  const installation = metrics?.installation_login && installedAt
    ? { login: metrics.installation_login, installedAt }
    : undefined;
  const repositoriesTotal = Number(metrics?.repositories_total ?? 0);
  const pending = Number(metrics?.pending_total ?? 0);
  const failedJobs = Number(metrics?.failed_jobs_total ?? 0);
  const profileReady = Number(metrics?.profiles_total ?? 0) > 0;
  const projectsReady = Number(metrics?.portfolio_projects_total ?? 0) > 0;
  const contentReady = profileReady && projectsReady;
  const previewReady = Number(metrics?.revisions_total ?? 0) > 0;
  const sitePublished = Number(metrics?.successful_deployments_total ?? 0) > 0;
  const destinationConnected = metrics?.publication_connection_status === "active";

  const steps = [
    { title: "Connect GitHub", detail: "Choose which repositories MorphFolio can read. You can change access any time.", href: "/owner/repositories", action: "Review repositories", done: Boolean(installation) },
    { title: "Build your portfolio", detail: "Add your introduction and choose the projects people should see. Start manually or review GitHub project suggestions.", href: "/owner/cms", action: "Edit profile and projects", done: contentReady },
    { title: "Preview your website", detail: "Check the layout and content before anything is published.", href: "/owner/templates", action: "Open preview", done: previewReady },
    { title: "Publish your website", detail: "Connect a GitHub repository. MorphFolio prepares the publishing branch and guides you through the one-time GitHub Pages setting.", href: "/owner/publishing", action: destinationConnected ? "Finish publishing" : "Set up publishing", done: sitePublished }
  ];
  const completedSteps = steps.filter((step) => step.done).length;
  const nextStep = steps.find((step) => !step.done);
  const nextStepIndex = steps.findIndex((step) => !step.done);
  const progress = Math.round((completedSteps / steps.length) * 100);
  const portfolioProjects = Number(metrics?.portfolio_projects_total ?? 0);
  const revisions = Number(metrics?.revisions_total ?? 0);
  const publishes = Number(metrics?.successful_deployments_total ?? 0);

  return <>
    <header className="site-header"><div className="shell flex h-[68px] items-center justify-between">
      <Link href="/" className="text-sm font-bold tracking-[-.04em]">MorphFolio<span className="text-brand">.</span> <span className="ml-2 text-xs font-normal text-muted">Workspace</span></Link>
      <span className="text-xs text-muted">Signed in as @{session.login}</span>
    </div></header>
    <main className="shell min-h-[80vh] py-8 sm:py-12">
      <DashboardNav email={session.email ?? session.login} />

      <section className="mb-8 overflow-hidden rounded-[24px] border border-line bg-panel p-6 sm:p-8">
        <div className="grid gap-8 lg:grid-cols-[1fr_auto] lg:items-end">
          <div className="max-w-2xl">
            <p className="eyebrow">{completedSteps === steps.length ? "Portfolio ready" : "Your workspace"}</p>
            <h1 className="mt-3 text-3xl font-bold tracking-[-.06em] sm:text-4xl">{completedSteps === steps.length ? "Your portfolio is live." : "Let&apos;s get your portfolio out there."}</h1>
            <p className="mt-3 max-w-xl text-sm leading-7 text-muted">{completedSteps === steps.length ? "Your site has been published. Come back whenever you want to refine your story or update your projects." : "A few guided steps take you from GitHub repositories to a polished, independent website. You stay in control of every detail before it goes live."}</p>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              {nextStep ? <Link href={nextStep.href} className="primary-button">{nextStep.action}<ChevronRight size={15} /></Link> : <Link href="/owner/publishing" className="primary-button">View publishing status<ChevronRight size={15} /></Link>}
              <Link href="/owner/repositories" className="secondary-button">Manage GitHub access</Link>
            </div>
          </div>
          <div className="w-full rounded-2xl border border-line bg-background p-5 lg:w-56">
            <div className="flex items-end justify-between"><span className="text-xs font-semibold text-muted">Setup progress</span><span className="text-2xl font-bold tabular-nums">{progress}%</span></div>
            <div className="mt-4 h-2 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-brand transition-[width]" style={{ width: progress + "%" }} /></div>
            <p className="mt-3 text-xs text-muted">{completedSteps} of {steps.length} steps complete</p>
          </div>
        </div>
      </section>

      <section aria-labelledby="setup-heading" className="mb-8">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div><p className="eyebrow">Guided setup</p><h2 id="setup-heading" className="mt-2 text-xl font-bold">Your next steps</h2></div>
          <span className="text-xs text-muted">No coding required for the normal setup</span>
        </div>
        <ol className="grid gap-3 lg:grid-cols-2">
          {steps.map((step, index) => <li key={step.title} className="surface-card flex gap-4 p-5 sm:p-6">
            <span className={`grid size-9 shrink-0 place-items-center rounded-full border text-sm font-bold ${step.done ? "border-positive/30 bg-positive/10 text-positive" : "border-line bg-background text-muted"}`} aria-label={step.done ? "Complete" : `Step ${index + 1}`}>
              {step.done ? <CheckCircle2 size={17} /> : index + 1}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">{step.title}</h3>{step.done ? <span className="status-pill">Complete</span> : index === nextStepIndex ? <span className="status-pill border-brand/30 text-brand">Next up</span> : <span className="status-pill">Not started</span>}</div>
              <p className="mt-2 text-sm leading-6 text-muted">{step.detail}</p>
              <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2">
                <Link href={step.href} className="inline-flex min-h-9 items-center gap-2 text-sm font-semibold text-brand hover:underline">{step.action}<ChevronRight size={15} /></Link>
                {index === 1 && pending > 0 ? <Link href="/owner/drafts" className="inline-flex min-h-9 items-center text-sm font-semibold text-muted hover:text-brand hover:underline">Review {pending} GitHub suggestions</Link> : null}
              </div>
            </div>
          </li>)}
        </ol>
      </section>

      <section aria-label="Portfolio overview" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Repositories available" value={repositoriesTotal} detail={installation ? `Connected to @${installation.login}` : "Connect GitHub to get started"} icon={FolderGit2} />
        <Metric label="Projects featured" value={portfolioProjects} detail={pending ? `${pending} project suggestions to review` : "Your selected portfolio projects"} icon={CheckCircle2} />
        <Metric label="Portfolio previews" value={revisions} detail="Saved versions you can preview" icon={Clock3} />
        <Metric label="Successful publishes" value={publishes} detail={destinationConnected ? "Publishing destination connected" : "No live website yet"} icon={Activity} />
      </section>

      <section className="mt-8 grid gap-5 lg:grid-cols-[1.2fr_.8fr]">
        <GitHubIntegrationCard installation={installation ? { login: installation.login, installedAt: installation.installedAt } : null} />
        <div className="surface-card p-6 sm:p-7">
          <p className="eyebrow">Built for your workflow</p><h2 className="mt-2 text-xl font-bold">You don&apos;t need to learn GitHub.</h2>
          <p className="mt-3 text-sm leading-7 text-muted">MorphFolio guides repository selection, content editing, preview and publishing. When GitHub requires a one-time action, we show you where to go and exactly what to do. Your default branch is not used for portfolio publishing.</p>
          <Link href="/owner/publishing" className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-brand hover:underline">See how publishing works <ChevronRight size={15} /></Link>
        </div>
      </section>

      <div className="mt-8 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-panel/50 p-5">
        <div><p className="font-semibold">Want to inspect what is happening behind the scenes?</p><p className="mt-1 text-sm text-muted">Sync history, AI runs, background jobs and retry controls live in one place.</p></div>
        <Link href="/owner/activity" className="secondary-button">Open activity & diagnostics <ChevronRight size={15} /></Link>
      </div>
      {failedJobs > 0 ? <p className="notice-error mt-5" role="status">{failedJobs} background job(s) need attention. Open activity & diagnostics to inspect and retry them.</p> : null}
    </main>
  </>;
}
