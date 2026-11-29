import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { and, count, desc, eq, isNull } from "drizzle-orm";
import { Activity, AlertTriangle, CheckCircle2, Clock3, FolderGit2, Github, Sparkles } from "lucide-react";
import { DashboardNav } from "@/components/owner/dashboard-nav";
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
  const db = getDatabase();
  const ownerId = BigInt(session.githubUserId);
  const [installationRows, repositoryRows, pendingRows, failedJobRows, syncRows, aiRows, activityRows] = await Promise.all([
    db.select({ id: githubInstallations.id, login: githubInstallations.accountLogin, installedAt: githubInstallations.installedAt })
      .from(githubInstallations).where(and(eq(githubInstallations.accountGithubId, ownerId), isNull(githubInstallations.uninstalledAt), isNull(githubInstallations.suspendedAt))).limit(1),
    db.select({ total: count() }).from(repositories).where(and(eq(repositories.isAccessible, true), eq(repositories.isDeleted, false))),
    db.select({ total: count() }).from(projects).where(eq(projects.publicationStatus, "pending_review")),
    db.select({ total: count() }).from(backgroundJobs).where(eq(backgroundJobs.status, "failed")),
    db.select({ id: syncRuns.id, status: syncRuns.status, triggerType: syncRuns.triggerType, safeErrorCode: syncRuns.safeErrorCode, createdAt: syncRuns.createdAt, completedAt: syncRuns.completedAt })
      .from(syncRuns).orderBy(desc(syncRuns.createdAt)).limit(5),
    db.select({ total: count() }).from(aiGenerationRuns),
    db.select({ id: ownerAuditEvents.id, action: ownerAuditEvents.action, targetType: ownerAuditEvents.targetType, createdAt: ownerAuditEvents.createdAt })
      .from(ownerAuditEvents).orderBy(desc(ownerAuditEvents.createdAt)).limit(6)
  ]);
  const installation = installationRows[0];
  const repositoriesTotal = repositoryRows[0]?.total ?? 0;
  const pending = pendingRows[0]?.total ?? 0;
  const failedJobs = failedJobRows[0]?.total ?? 0;
  const aiRuns = aiRows[0]?.total ?? 0;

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
        <Metric label="Pending reviews" value={pending} detail="Projects awaiting your approval" icon={Clock3} />
        <Metric label="Failed background jobs" value={failedJobs} detail="Jobs requiring attention" icon={AlertTriangle} />
        <Metric label="AI generation runs" value={aiRuns} detail="Recorded analysis attempts" icon={Sparkles} />
      </section>
      <section className="mt-8 grid gap-5 lg:grid-cols-[1.2fr_.8fr]">
        <div className="surface-card p-6 sm:p-7">
          <div className="flex items-center justify-between gap-3"><div><p className="eyebrow">Integrations</p><h2 className="mt-2 text-xl font-bold">GitHub App</h2></div><Github size={22} className="text-brand" /></div>
          {installation ? <><p className="mt-4 text-sm text-muted">Connected to <strong className="text-foreground">{installation.login}</strong>. Repository access is read-only.</p><p className="mt-2 text-xs text-muted">Installed {installation.installedAt.toLocaleDateString()}</p><Link href="/owner/repositories" className="secondary-button mt-5">Manage repositories</Link></> :
            <><p className="mt-4 text-sm leading-7 text-muted">Connect your GitHub App to discover repositories, monitor changes, and prepare project drafts. MorphFolio requests read-only repository access.</p><Link href="/api/github/install" className="primary-button mt-5">Connect GitHub <Github size={15} /></Link></>}
        </div>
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
