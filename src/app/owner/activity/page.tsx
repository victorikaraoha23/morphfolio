import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { sql } from "drizzle-orm";
import { Activity, Clock3, Sparkles } from "lucide-react";
import { RetryJobButton } from "@/components/owner/retry-job-button";
import { ProcessQueueButton } from "@/components/owner/process-queue-button";
import { getOwnerSession } from "@/lib/auth/session";
import { getDatabase } from "@/lib/db";
import { getJobFailureDetails, canManuallyRetryJob } from "@/lib/jobs/policy.mjs";

export const metadata: Metadata = { title: "Reports and activity", robots: { index: false, follow: false } };

export default async function WorkspaceActivityPage() {
  const session = await getOwnerSession();
  if (!session) redirect("/sign-in");
  if (!session.workspaceId) redirect("/sign-in?error=workspace");

  const db = getDatabase();
  const workspaceId = session.workspaceId;
  // One round trip keeps the dashboard responsive with the intentionally small
  // per-instance Neon pool. Each collection is independently scoped and limited.
  const activityResult = await db.execute(sql`
    SELECT
      COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
          'id', id, 'jobType', job_type, 'attempts', attempts,
          'maxAttempts', max_attempts, 'lastErrorCode', last_error_code,
          'createdAt', created_at
        ) ORDER BY created_at DESC)
        FROM (
          SELECT id, job_type, attempts, max_attempts, last_error_code, created_at
          FROM background_jobs
          WHERE workspace_id = ${workspaceId}
            AND status = 'failed'
            AND (last_error_code IS NULL OR last_error_code <> 'worker_lease_superseded')
          ORDER BY created_at DESC LIMIT 10
        ) failed_jobs
      ), '[]'::jsonb) AS failed_jobs,
      (SELECT count(*)::int FROM background_jobs
        WHERE workspace_id = ${workspaceId}
          AND status = 'failed'
          AND (last_error_code IS NULL OR last_error_code <> 'worker_lease_superseded')) AS failed_jobs_total,
      (SELECT jsonb_build_object(
        'queued', count(*) FILTER (WHERE status = 'queued')::int,
        'running', count(*) FILTER (WHERE status = 'running')::int
      ) FROM background_jobs WHERE workspace_id = ${workspaceId}) AS queue_metrics,
      COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
          'id', id, 'status', status, 'triggerType', trigger_type,
          'safeErrorCode', safe_error_code, 'createdAt', created_at, 'completedAt', completed_at
        ) ORDER BY created_at DESC)
        FROM (SELECT id, status, trigger_type, safe_error_code, created_at, completed_at
          FROM sync_runs WHERE workspace_id = ${workspaceId}
          ORDER BY created_at DESC LIMIT 10) sync_history
      ), '[]'::jsonb) AS sync_rows,
      COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
          'id', id, 'status', status, 'safeErrorCode', safe_error_code, 'createdAt', created_at
        ) ORDER BY created_at DESC)
        FROM (SELECT id, status, safe_error_code, created_at FROM ai_generation_runs
          WHERE workspace_id = ${workspaceId} ORDER BY created_at DESC LIMIT 10) ai_history
      ), '[]'::jsonb) AS recent_ai_rows,
      COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
          'id', id, 'action', action, 'targetType', target_type, 'createdAt', created_at
        ) ORDER BY created_at DESC)
        FROM (SELECT id, action, target_type, created_at FROM owner_audit_events
          WHERE workspace_id = ${workspaceId} ORDER BY created_at DESC LIMIT 20) audit_history
      ), '[]'::jsonb) AS activity_rows,
      COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
          'id', id, 'status', status, 'revision', source_revision_number,
          'createdAt', created_at, 'completedAt', completed_at,
          'safeErrorCode', safe_error_code
        ) ORDER BY created_at DESC)
        FROM (SELECT id, status, source_revision_number, created_at, completed_at,
            safe_error_code
          FROM portfolio_deployments WHERE workspace_id = ${workspaceId}
          ORDER BY created_at DESC LIMIT 5) deployment_history
      ), '[]'::jsonb) AS deployment_rows
  `);

  type ActivityRow = { id: string; createdAt: string | Date };
  const resultRow = activityResult.rows[0] as {
    failed_jobs: Array<ActivityRow & { jobType: string; attempts: number; maxAttempts: number; lastErrorCode: string | null }>;
    failed_jobs_total: number;
    queue_metrics: { queued: number; running: number };
    sync_rows: Array<ActivityRow & { status: string; triggerType: string; safeErrorCode: string | null; completedAt: string | Date | null }>;
    recent_ai_rows: Array<ActivityRow & { status: string; safeErrorCode: string | null }>;
    activity_rows: Array<ActivityRow & { action: string; targetType: string }>;
    deployment_rows: Array<ActivityRow & { status: string; revision: number; completedAt: string | Date | null; safeErrorCode: string | null }>;
  };
  const asDate = (value: string | Date) => value instanceof Date ? value : new Date(value);
  const failedJobList = resultRow.failed_jobs.map((job) => ({ ...job, createdAt: asDate(job.createdAt), failure: getJobFailureDetails(job.lastErrorCode), canRetry: canManuallyRetryJob(job.lastErrorCode, job.attempts, 8) }));
  const queueMetrics = resultRow.queue_metrics;
  const syncRows = resultRow.sync_rows.map((run) => ({
    ...run,
    createdAt: asDate(run.createdAt),
    completedAt: run.completedAt ? asDate(run.completedAt) : null
  }));
  const recentAiRows = resultRow.recent_ai_rows.map((run) => ({ ...run, createdAt: asDate(run.createdAt) }));
  const activityRows = resultRow.activity_rows.map((event) => ({ ...event, createdAt: asDate(event.createdAt) }));
  const deploymentRows = resultRow.deployment_rows.map((deployment) => ({
    ...deployment,
    createdAt: asDate(deployment.createdAt),
    completedAt: deployment.completedAt ? asDate(deployment.completedAt) : null
  }));

  const queuedJobs = Number(queueMetrics?.queued ?? 0);
  const runningJobs = Number(queueMetrics?.running ?? 0);
  const failedJobs = Number(resultRow.failed_jobs_total ?? 0);
  const retryableFailureCount = failedJobList.filter((job) => job.canRetry).length;

  return (
    <main id="main-content" className="shell min-h-[80vh] py-8 sm:py-12">
      <header className="mb-8">
        <p className="eyebrow">Workspace reports</p>
        <h1 className="mt-2 text-3xl font-bold tracking-[-.055em] sm:text-4xl">Reports and activity</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">A clear record of what MorphFolio has done, what is still processing, and what needs your attention.</p>
      </header>

      <section className="mb-6 rounded-2xl border border-line bg-panel p-5 sm:p-6" aria-live="polite">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="eyebrow">Workspace status</p>
            <h2 className="mt-2 text-lg font-bold">{retryableFailureCount > 0 ? `${retryableFailureCount} task${retryableFailureCount === 1 ? "" : "s"} can be retried` : failedJobs > 0 ? `${failedJobs} past task${failedJobs === 1 ? "" : "s"} failed` : queuedJobs + runningJobs > 0 ? "Your updates are being processed" : "No outstanding work"}</h2>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-muted">{retryableFailureCount > 0 ? "Open technical details to review failed tasks and retry the ones that are safe to run again. Your last successful website publication is preserved." : failedJobs > 0 ? "These are recorded failures, not necessarily active problems. Open technical details to inspect the history. Your last successful website publication is preserved." : queuedJobs + runningJobs > 0 ? "MorphFolio is working through your latest GitHub or content updates. This page will show the result when processing finishes." : "There are no queued or running background tasks right now. Recent changes and publishing events are listed below."}</p>
          </div>
          <span className="status-pill">{retryableFailureCount > 0 ? "Review tasks" : failedJobs > 0 ? "Past failures" : queuedJobs + runningJobs > 0 ? "In progress" : "Up to date"}</span>
        </div>
      </section>

      <div className="mb-3"><p className="eyebrow">At a glance</p><h2 className="mt-1 text-lg font-bold">Processing summary</h2></div>
      <section className="mb-6 grid gap-3 sm:grid-cols-3">
        <article className="surface-card p-5"><p className="text-xs text-muted">Waiting to process</p><p className="mt-2 text-3xl font-bold tabular-nums">{queuedJobs}</p></article>
        <article className="surface-card p-5"><p className="text-xs text-muted">Currently processing</p><p className="mt-2 text-3xl font-bold tabular-nums">{runningJobs}</p></article>
        <article className="surface-card p-5"><p className="text-xs text-muted">Past failures</p><p className="mt-2 text-3xl font-bold tabular-nums">{failedJobs}</p></article>
      </section>

      <div className="mb-3"><p className="eyebrow">What has happened</p><h2 className="mt-1 text-lg font-bold">Recent activity</h2></div>
      <section className="mb-5 surface-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><p className="eyebrow">Your public website</p><h2 className="mt-1 font-bold">Publishing history</h2></div>
          <Link href="/owner/publishing" className="text-xs font-bold text-brand underline">Open publishing</Link>
        </div>
        {deploymentRows.length ? <ol className="mt-4 divide-y divide-line">
          {deploymentRows.map((deployment) => <li key={deployment.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div><p className="text-sm font-semibold">Website revision {deployment.revision}</p><p className="mt-1 text-xs text-muted">{deployment.createdAt.toLocaleString()}{deployment.completedAt ? ` · completed ${deployment.completedAt.toLocaleString()}` : " · awaiting completion"}</p>{deployment.safeErrorCode ? <p className="mt-1 text-xs text-negative">{deployment.safeErrorCode.replaceAll("_", " ")}</p> : null}</div>
            <div className="flex items-center gap-2"><span className="status-pill">{deployment.status.replaceAll("_", " ")}</span></div>
          </li>)}
        </ol> : <p className="mt-3 text-sm text-muted">No website publications have been recorded yet. Your first successful publish will appear here.</p>}
      </section>

      <section className="grid gap-5 lg:grid-cols-2">
        <div className="surface-card p-6">
          <div className="flex items-center gap-2"><Activity size={17} className="text-brand" /><h2 className="font-bold">GitHub updates</h2></div>
          {syncRows.length ? <ul className="mt-4 divide-y divide-line">{syncRows.map((run) => <li key={run.id} className="flex items-center justify-between gap-4 py-3 text-sm"><div><p className="font-semibold capitalize">{run.triggerType} sync</p><p className="mt-1 text-xs text-muted">{run.createdAt.toLocaleString()}</p>{run.safeErrorCode ? <p className="mt-1 text-xs text-negative">{run.safeErrorCode}</p> : null}</div><span className="status-pill">{run.status}</span></li>)}</ul> : <p className="mt-4 text-sm text-muted">No synchronization runs have been recorded yet.</p>}
        </div>

        <div className="surface-card p-6">
          <div className="flex items-center gap-2"><Clock3 size={17} className="text-brand" /><h2 className="font-bold">Recent actions</h2></div>
          {activityRows.length ? <ul className="mt-4 divide-y divide-line">{activityRows.map((event) => <li key={event.id} className="py-3"><p className="text-sm font-semibold">{event.action.replaceAll("_", " ").replaceAll(".", " · ")}</p><p className="mt-1 text-xs text-muted">{event.targetType} · {event.createdAt.toLocaleString()}</p></li>)}</ul> : <p className="mt-4 text-sm text-muted">Important workspace actions will appear here.</p>}
        </div>
      </section>

      <details className="mt-6 rounded-2xl border border-line bg-panel p-5 sm:p-6">
        <summary className="cursor-pointer text-sm font-semibold">Technical details, retries, and generation history</summary>
        <p className="mt-2 text-xs leading-5 text-muted">These controls are optional. Most of the time, you only need the workspace status and recent activity above.</p>
        <div className="mt-4 grid gap-5 lg:grid-cols-2">
        <div className="surface-card p-6">
          <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="eyebrow">Technical details</p><h2 className="mt-2 font-bold">Background jobs</h2></div><ProcessQueueButton queuedJobs={queuedJobs} runningJobs={runningJobs} /></div>
          <p className="mt-3 text-xs leading-5 text-muted">Process one queued job for this workspace. Content jobs may use your configured AI provider quota.</p>
          {failedJobList.length ? <ul className="mt-4 divide-y divide-line">{failedJobList.map((job) => <li key={job.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="min-w-0"><p className="text-sm font-semibold">{job.failure.title}</p><p className="mt-1 text-sm text-muted">{job.failure.description}</p><p className="mt-1 text-xs text-muted">{job.attempts}/{job.maxAttempts} attempts · {job.createdAt.toLocaleString()}</p><p className="mt-1 text-[11px] text-muted">Reference: {job.lastErrorCode ?? "unknown_error"}</p></div>
            <div className="shrink-0">{job.canRetry ? <RetryJobButton jobId={job.id} /> : <span className="status-pill">Needs attention</span>}</div>
          </li>)}</ul> : <p className="mt-4 text-sm text-muted">No failed background jobs.</p>}
          {failedJobs > failedJobList.length ? <p className="mt-3 text-xs text-muted">Showing the latest {failedJobList.length} of {failedJobs} failed jobs.</p> : null}
        </div>

        <div className="surface-card p-6">
          <div className="flex items-center justify-between gap-3"><div><p className="eyebrow">Content generation</p><h2 className="mt-2 font-bold">AI generation history</h2></div><Sparkles size={18} className="text-brand" /></div>
          <p className="mt-3 text-xs text-muted">Recent automated preparation of your GitHub project descriptions.</p>
          {recentAiRows.length ? <ul className="mt-4 divide-y divide-line">{recentAiRows.map((run) => <li key={run.id} className="flex items-center justify-between gap-3 py-3"><div><p className="text-sm font-semibold">Project analysis</p><p className="mt-1 text-xs text-muted">{run.createdAt.toLocaleString()}</p>{run.safeErrorCode ? <p className="mt-1 text-xs text-negative">{run.safeErrorCode}</p> : null}</div><span className="status-pill">{run.status}</span></li>)}</ul> : <p className="mt-4 text-sm text-muted">No AI generation runs have been recorded yet.</p>}
        </div>
        </div>
      </details>
    </main>
  );
}
