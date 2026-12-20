import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { sql } from "drizzle-orm";
import { Activity, Clock3, Sparkles } from "lucide-react";
import { RetryJobButton } from "@/components/owner/retry-job-button";
import { ProcessQueueButton } from "@/components/owner/process-queue-button";
import { getOwnerSession } from "@/lib/auth/session";
import { getDatabase } from "@/lib/db";
import { getJobFailureDetails, canManuallyRetryJob } from "@/lib/jobs/policy.mjs";

export const metadata: Metadata = { title: "Activity & diagnostics", robots: { index: false, follow: false } };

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
      ), '[]'::jsonb) AS activity_rows
  `);

  type ActivityRow = { id: string; createdAt: string | Date };
  const resultRow = activityResult.rows[0] as {
    failed_jobs: Array<ActivityRow & { jobType: string; attempts: number; maxAttempts: number; lastErrorCode: string | null }>;
    failed_jobs_total: number;
    queue_metrics: { queued: number; running: number };
    sync_rows: Array<ActivityRow & { status: string; triggerType: string; safeErrorCode: string | null; completedAt: string | Date | null }>;
    recent_ai_rows: Array<ActivityRow & { status: string; safeErrorCode: string | null }>;
    activity_rows: Array<ActivityRow & { action: string; targetType: string }>;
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

  const queuedJobs = Number(queueMetrics?.queued ?? 0);
  const runningJobs = Number(queueMetrics?.running ?? 0);
  const failedJobs = Number(resultRow.failed_jobs_total ?? 0);

  return (
    <main id="main-content" className="shell min-h-[80vh] py-8 sm:py-12">
      <header className="mb-8">
        <p className="eyebrow">Workspace operations</p>
        <h1 className="mt-2 text-3xl font-bold tracking-[-.055em] sm:text-4xl">Activity & diagnostics</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">Detailed sync history, AI activity and background job controls. These technical details stay out of your main workspace until you need them.</p>
      </header>

      <section className="mb-6 grid gap-3 sm:grid-cols-3">
        <article className="surface-card p-5"><p className="text-xs text-muted">Queued jobs</p><p className="mt-2 text-3xl font-bold tabular-nums">{queuedJobs}</p></article>
        <article className="surface-card p-5"><p className="text-xs text-muted">Running jobs</p><p className="mt-2 text-3xl font-bold tabular-nums">{runningJobs}</p></article>
        <article className="surface-card p-5"><p className="text-xs text-muted">Failed jobs</p><p className="mt-2 text-3xl font-bold tabular-nums">{failedJobs}</p></article>
      </section>

      <section className="grid gap-5 lg:grid-cols-2">
        <div className="surface-card p-6">
          <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="eyebrow">Background processing</p><h2 className="mt-2 font-bold">Job queue</h2></div><ProcessQueueButton queuedJobs={queuedJobs} runningJobs={runningJobs} /></div>
          <p className="mt-3 text-xs leading-5 text-muted">Process one queued job for this workspace. Content jobs may use your configured AI provider quota.</p>
          {failedJobList.length ? <ul className="mt-4 divide-y divide-line">{failedJobList.map((job) => <li key={job.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="min-w-0"><p className="text-sm font-semibold">{job.failure.title}</p><p className="mt-1 text-sm text-muted">{job.failure.description}</p><p className="mt-1 text-xs text-muted">{job.attempts}/{job.maxAttempts} attempts · {job.createdAt.toLocaleString()}</p><p className="mt-1 text-[11px] text-muted">Reference: {job.lastErrorCode ?? "unknown_error"}</p></div>
            <div className="shrink-0">{job.canRetry ? <RetryJobButton jobId={job.id} /> : <span className="status-pill">Needs attention</span>}</div>
          </li>)}</ul> : <p className="mt-4 text-sm text-muted">No failed background jobs.</p>}
          {failedJobs > failedJobList.length ? <p className="mt-3 text-xs text-muted">Showing the latest {failedJobList.length} of {failedJobs} failed jobs.</p> : null}
        </div>

        <div className="surface-card p-6">
          <div className="flex items-center justify-between gap-3"><div><p className="eyebrow">AI operations</p><h2 className="mt-2 font-bold">Generation activity</h2></div><Sparkles size={18} className="text-brand" /></div>
          <p className="mt-3 text-xs text-muted">{process.env.OPENROUTER_API_KEY && process.env.OPENROUTER_ANALYSIS_MODEL ? "Generation configuration detected." : "Generation setup is incomplete."}</p>
          {recentAiRows.length ? <ul className="mt-4 divide-y divide-line">{recentAiRows.map((run) => <li key={run.id} className="flex items-center justify-between gap-3 py-3"><div><p className="text-sm font-semibold">Project analysis</p><p className="mt-1 text-xs text-muted">{run.createdAt.toLocaleString()}</p>{run.safeErrorCode ? <p className="mt-1 text-xs text-negative">{run.safeErrorCode}</p> : null}</div><span className="status-pill">{run.status}</span></li>)}</ul> : <p className="mt-4 text-sm text-muted">No AI generation runs have been recorded yet.</p>}
        </div>

        <div className="surface-card p-6">
          <div className="flex items-center gap-2"><Activity size={17} className="text-brand" /><h2 className="font-bold">Recent synchronization</h2></div>
          {syncRows.length ? <ul className="mt-4 divide-y divide-line">{syncRows.map((run) => <li key={run.id} className="flex items-center justify-between gap-4 py-3 text-sm"><div><p className="font-semibold capitalize">{run.triggerType} sync</p><p className="mt-1 text-xs text-muted">{run.createdAt.toLocaleString()}</p>{run.safeErrorCode ? <p className="mt-1 text-xs text-negative">{run.safeErrorCode}</p> : null}</div><span className="status-pill">{run.status}</span></li>)}</ul> : <p className="mt-4 text-sm text-muted">No synchronization runs have been recorded yet.</p>}
        </div>

        <div className="surface-card p-6">
          <div className="flex items-center gap-2"><Clock3 size={17} className="text-brand" /><h2 className="font-bold">Workspace activity</h2></div>
          {activityRows.length ? <ul className="mt-4 divide-y divide-line">{activityRows.map((event) => <li key={event.id} className="py-3"><p className="text-sm font-semibold">{event.action.replaceAll("_", " ").replaceAll(".", " · ")}</p><p className="mt-1 text-xs text-muted">{event.targetType} · {event.createdAt.toLocaleString()}</p></li>)}</ul> : <p className="mt-4 text-sm text-muted">Important workspace actions will appear here.</p>}
        </div>
      </section>
    </main>
  );
}
