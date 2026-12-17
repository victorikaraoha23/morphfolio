import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { and, desc, eq, isNull, ne, or, sql } from "drizzle-orm";
import { Activity, AlertTriangle, CheckCircle2, Clock3, FolderGit2, Sparkles } from "lucide-react";
import { DashboardNav } from "@/components/owner/dashboard-nav";
import { GitHubIntegrationCard } from "@/components/owner/github-integration-card";
import { RetryJobButton } from "@/components/owner/retry-job-button";
import { ProcessQueueButton } from "@/components/owner/process-queue-button";
import { getOwnerSession } from "@/lib/auth/session";
import { getDatabase } from "@/lib/db";
import { aiGenerationRuns, backgroundJobs, githubInstallations, ownerAuditEvents, projects, repositories, syncRuns } from "@/lib/db/schema";

export const metadata: Metadata = { title: "Owner dashboard", robots: { index: false, follow: false } };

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
  const db = getDatabase();
  const ownerId = BigInt(session.githubUserId);
  // Aggregate dashboard counters in one database round-trip. The Neon pool is
  // intentionally small, so issuing a dozen parallel selects only queues them
  // on the same connection and adds avoidable page latency.
  const metricsResult = await db.execute(sql`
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
      (SELECT count(*)::int FROM projects
        WHERE workspace_id = ${workspaceId} AND publication_status = 'published') AS published_total,
      (SELECT count(*)::int FROM background_jobs
        WHERE workspace_id = ${workspaceId} AND status = 'failed'
          AND (last_error_code IS NULL OR last_error_code <> 'worker_lease_superseded')) AS failed_jobs_total,
      (SELECT count(*)::int FROM background_jobs
        WHERE workspace_id = ${workspaceId} AND status = 'queued') AS queued_jobs_total,
      (SELECT count(*)::int FROM background_jobs
        WHERE workspace_id = ${workspaceId} AND status = 'running') AS running_jobs_total,
      (SELECT count(*)::int FROM ai_generation_runs
        WHERE workspace_id = ${workspaceId}) AS ai_runs_total
  `);
  const metrics = metricsResult.rows[0] as {
    installation_login: string | null;
    installation_installed_at: Date | null;
    repositories_total: number;
    pending_total: number;
    published_total: number;
    failed_jobs_total: number;
    queued_jobs_total: number;
    running_jobs_total: number;
    ai_runs_total: number;
  } | undefined;

  const [failedJobList, syncRows, recentAiRows, activityRows] = await Promise.all([
    db.select({ id: backgroundJobs.id, jobType: backgroundJobs.jobType, attempts: backgroundJobs.attempts, maxAttempts: backgroundJobs.maxAttempts, lastErrorCode: backgroundJobs.lastErrorCode, createdAt: backgroundJobs.createdAt })
      .from(backgroundJobs).where(and(eq(backgroundJobs.workspaceId, workspaceId), eq(backgroundJobs.status, "failed"), or(isNull(backgroundJobs.lastErrorCode), ne(backgroundJobs.lastErrorCode, "worker_lease_superseded")))).orderBy(desc(backgroundJobs.createdAt)).limit(5),
    db.select({ id: syncRuns.id, status: syncRuns.status, triggerType: syncRuns.triggerType, safeErrorCode: syncRuns.safeErrorCode, createdAt: syncRuns.createdAt, completedAt: syncRuns.completedAt })
      .from(syncRuns).where(eq(syncRuns.workspaceId, workspaceId)).orderBy(desc(syncRuns.createdAt)).limit(5),
    db.select({ id: aiGenerationRuns.id, status: aiGenerationRuns.status, safeErrorCode: aiGenerationRuns.safeErrorCode, createdAt: aiGenerationRuns.createdAt })
      .from(aiGenerationRuns).where(eq(aiGenerationRuns.workspaceId, workspaceId)).orderBy(desc(aiGenerationRuns.createdAt)).limit(5),
    db.select({ id: ownerAuditEvents.id, action: ownerAuditEvents.action, targetType: ownerAuditEvents.targetType, createdAt: ownerAuditEvents.createdAt })
      .from(ownerAuditEvents).where(eq(ownerAuditEvents.workspaceId, workspaceId)).orderBy(desc(ownerAuditEvents.createdAt)).limit(6)
  ]);

  const installation = metrics?.installation_login && metrics.installation_installed_at
    ? { login: metrics.installation_login, installedAt: metrics.installation_installed_at }
    : undefined;
  const repositoriesTotal = Number(metrics?.repositories_total ?? 0);
  const pending = Number(metrics?.pending_total ?? 0);
  const published = Number(metrics?.published_total ?? 0);
  const failedJobs = Number(metrics?.failed_jobs_total ?? 0);
  const queuedJobs = Number(metrics?.queued_jobs_total ?? 0);
  const runningJobs = Number(metrics?.running_jobs_total ?? 0);
  const aiRuns = Number(metrics?.ai_runs_total ?? 0);

  return <>
    <header className="site-header"><div className="shell flex h-[68px] items-center justify-between">
      <Link href="/" className="text-sm font-bold tracking-[-.04em]">MorphFolio<span className="text-brand">.</span> <span className="ml-2 text-xs font-normal text-muted">Owner</span></Link>
      <span className="text-xs text-muted">Private workspace</span>
    </div></header>
    <main className="shell min-h-[80vh] py-10 sm:py-14">
      <DashboardNav email={session.email ?? session.login} />
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div><p className="eyebrow">Workspace overview</p><h1 className="mt-2 text-3xl font-bold tracking-[-.055em] sm:text-4xl">Good to have you back.</h1><p className="mt-2 text-sm text-muted">Your portfolio operations, integrations, and recent activity in one place.</p></div>
        <span className="status-pill">{installation ? "GitHub connected" : "GitHub not connected"}</span>
      </div>
      <section aria-label="Portfolio metrics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Repositories tracked" value={repositoriesTotal} detail="Accessible repository records" icon={FolderGit2} />
        <Metric label="Published projects" value={published} detail="Currently in the public portfolio" icon={CheckCircle2} />
        <Metric label="Pending reviews" value={pending} detail="Projects awaiting your approval" icon={Clock3} />
        <Metric label="Failed background jobs" value={failedJobs} detail="Jobs requiring attention" icon={AlertTriangle} />
      </section>
      <section className="mt-8 grid gap-5 lg:grid-cols-[1.2fr_.8fr]">
        <GitHubIntegrationCard installation={installation ? { login: installation.login, installedAt: installation.installedAt.toISOString() } : null} />
        <div className="surface-card p-6 sm:p-7">
          <p className="eyebrow">Next actions</p><h2 className="mt-2 text-xl font-bold">Keep your portfolio current.</h2>
          <div className="mt-5 flex flex-col gap-3">
            <Link href="/owner/repositories" className="nav-link flex items-center justify-between">Repository inventory <FolderGit2 size={16} /></Link>
            <Link href="/owner/drafts" className="nav-link flex items-center justify-between">Review AI project drafts <CheckCircle2 size={16} /></Link>
            <Link href="/owner/migrate" className="nav-link flex items-center justify-between">Migrate existing projects <Activity size={16} /></Link>
          </div>
        </div>
      </section>
      <section className="mt-8 grid gap-5 lg:grid-cols-2">
        <div className="surface-card p-6">
          <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="eyebrow">Background processing</p><h2 className="mt-2 font-bold">Job queue</h2></div><div className="flex gap-2"><span className="status-pill">{queuedJobs} queued</span><span className="status-pill">{runningJobs} running</span><span className="status-pill">{failedJobs} failed</span></div></div>
          <div className="mt-4 flex flex-col gap-2 border-b border-line pb-4 sm:flex-row sm:items-center sm:justify-between"><p className="max-w-lg text-xs leading-5 text-muted">Process one job for this workspace. Interrupted jobs are checked for lease recovery; content jobs may use your configured AI provider quota.</p><ProcessQueueButton queuedJobs={queuedJobs} runningJobs={runningJobs} /></div>
          {failedJobList.length ? <ul className="mt-4 divide-y divide-line">{failedJobList.map((job) => <li key={job.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="min-w-0"><p className="text-sm font-semibold">{job.jobType.replaceAll("_", " ")}</p><p className="mt-1 text-xs text-muted">{job.lastErrorCode ?? "Unknown error"} · {job.attempts}/{job.maxAttempts} attempts</p><p className="mt-1 text-xs text-muted">{job.createdAt.toLocaleString()}</p></div>
            <RetryJobButton jobId={job.id} />
          </li>)}</ul> : <p className="mt-4 text-sm text-muted">No failed background jobs.</p>}
        </div>
        <div className="surface-card p-6">
          <div className="flex items-center justify-between gap-3"><div><p className="eyebrow">AI operations</p><h2 className="mt-2 font-bold">Generation activity</h2></div><Sparkles size={18} className="text-brand" /></div>
          <p className="mt-3 text-xs text-muted">{process.env.OPENROUTER_API_KEY && process.env.OPENROUTER_ANALYSIS_MODEL ? "Generation configuration detected." : "Generation setup is incomplete."}</p>
          {recentAiRows.length ? <ul className="mt-4 divide-y divide-line">{recentAiRows.map((run) => <li key={run.id} className="flex items-center justify-between gap-3 py-3"><div><p className="text-sm font-semibold">Project analysis</p><p className="mt-1 text-xs text-muted">{run.createdAt.toLocaleString()}</p>{run.safeErrorCode ? <p className="mt-1 text-xs text-negative">{run.safeErrorCode}</p> : null}</div><span className="status-pill">{run.status}</span></li>)}</ul> : <p className="mt-4 text-sm text-muted">No AI generation runs have been recorded yet.</p>}
        </div>
      </section>
      <section className="mt-8 grid gap-5 lg:grid-cols-2">
        <div className="surface-card p-6">
          <div className="flex items-center gap-2"><Activity size={17} className="text-brand" /><h2 className="font-bold">Recent synchronization</h2></div>
          {syncRows.length ? <ul className="mt-4 divide-y divide-line">{syncRows.map((run) => <li key={run.id} className="flex items-center justify-between gap-4 py-3 text-sm"><div><p className="font-semibold capitalize">{run.triggerType} sync</p><p className="mt-1 text-xs text-muted">{run.createdAt.toLocaleString()}</p></div><span className="status-pill">{run.status}</span></li>)}</ul> : <p className="mt-4 text-sm text-muted">No synchronization runs have been recorded yet.</p>}
        </div>
        <div className="surface-card p-6">
          <div className="flex items-center gap-2"><Clock3 size={17} className="text-brand" /><h2 className="font-bold">Owner activity</h2></div>
          {activityRows.length ? <ul className="mt-4 divide-y divide-line">{activityRows.map((event) => <li key={event.id} className="py-3"><p className="text-sm font-semibold">{event.action.replaceAll("_", " ").replaceAll(".", " · ")}</p><p className="mt-1 text-xs text-muted">{event.targetType} · {event.createdAt.toLocaleString()}</p></li>)}</ul> : <p className="mt-4 text-sm text-muted">Your important workspace actions will appear here.</p>}
        </div>
      </section>
      {failedJobs > 0 ? <p className="notice-error mt-6" role="status">{failedJobs} background job(s) failed and need attention.</p> : null}
    </main>
  </>;
}
