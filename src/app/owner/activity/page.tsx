import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { and, desc, eq, isNull, ne, or, sql } from "drizzle-orm";
import { Activity, AlertTriangle, Clock3, Sparkles } from "lucide-react";
import { DashboardNav } from "@/components/owner/dashboard-nav";
import { RetryJobButton } from "@/components/owner/retry-job-button";
import { ProcessQueueButton } from "@/components/owner/process-queue-button";
import { getOwnerSession } from "@/lib/auth/session";
import { getDatabase } from "@/lib/db";
import { aiGenerationRuns, backgroundJobs, ownerAuditEvents, syncRuns } from "@/lib/db/schema";

export const metadata: Metadata = { title: "Activity & diagnostics", robots: { index: false, follow: false } };

export default async function WorkspaceActivityPage() {
  const session = await getOwnerSession();
  if (!session) redirect("/sign-in");
  if (!session.workspaceId) redirect("/sign-in?error=workspace");

  const db = getDatabase();
  const workspaceId = session.workspaceId;
  const [failedJobList, queueResult, syncRows, recentAiRows, activityRows] = await Promise.all([
    db.select({ id: backgroundJobs.id, jobType: backgroundJobs.jobType, attempts: backgroundJobs.attempts, maxAttempts: backgroundJobs.maxAttempts, lastErrorCode: backgroundJobs.lastErrorCode, createdAt: backgroundJobs.createdAt })
      .from(backgroundJobs).where(and(eq(backgroundJobs.workspaceId, workspaceId), eq(backgroundJobs.status, "failed"), or(isNull(backgroundJobs.lastErrorCode), ne(backgroundJobs.lastErrorCode, "worker_lease_superseded")))).orderBy(desc(backgroundJobs.createdAt)).limit(10),
    db.execute(sql`SELECT count(*) FILTER (WHERE status = 'queued')::int AS queued, count(*) FILTER (WHERE status = 'running')::int AS running FROM background_jobs WHERE workspace_id = ${workspaceId}`),
    db.select({ id: syncRuns.id, status: syncRuns.status, triggerType: syncRuns.triggerType, safeErrorCode: syncRuns.safeErrorCode, createdAt: syncRuns.createdAt, completedAt: syncRuns.completedAt })
      .from(syncRuns).where(eq(syncRuns.workspaceId, workspaceId)).orderBy(desc(syncRuns.createdAt)).limit(10),
    db.select({ id: aiGenerationRuns.id, status: aiGenerationRuns.status, safeErrorCode: aiGenerationRuns.safeErrorCode, createdAt: aiGenerationRuns.createdAt })
      .from(aiGenerationRuns).where(eq(aiGenerationRuns.workspaceId, workspaceId)).orderBy(desc(aiGenerationRuns.createdAt)).limit(10),
    db.select({ id: ownerAuditEvents.id, action: ownerAuditEvents.action, targetType: ownerAuditEvents.targetType, createdAt: ownerAuditEvents.createdAt })
      .from(ownerAuditEvents).where(eq(ownerAuditEvents.workspaceId, workspaceId)).orderBy(desc(ownerAuditEvents.createdAt)).limit(20)
  ]);

  const queueMetrics = queueResult.rows[0] as { queued: number; running: number } | undefined;
  const queuedJobs = Number(queueMetrics?.queued ?? 0);
  const runningJobs = Number(queueMetrics?.running ?? 0);
  const failedJobs = failedJobList.length;

  return (
    <main className="shell min-h-[80vh] py-8 sm:py-12">
      <DashboardNav email={session.email ?? session.login} />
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
            <div className="min-w-0"><p className="text-sm font-semibold">{job.jobType.replaceAll("_", " ")}</p><p className="mt-1 text-xs text-muted">{job.lastErrorCode ?? "Unknown error"} · {job.attempts}/{job.maxAttempts} attempts</p><p className="mt-1 text-xs text-muted">{job.createdAt.toLocaleString()}</p></div>
            <RetryJobButton jobId={job.id} />
          </li>)}</ul> : <p className="mt-4 text-sm text-muted">No failed background jobs.</p>}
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
