"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AlertCircle, Check, Clock3, ExternalLink, Github, LockKeyhole, RefreshCw, ShieldCheck } from "lucide-react";

type Repository = {
  id: string; fullName: string; htmlUrl: string; description: string | null;
  visibility: "public" | "private" | "internal" | "unknown";
  isArchived: boolean; isFork: boolean; isDisabled: boolean; isDeleted: boolean;
  isAccessible: boolean; ownerExcluded: boolean; privateAnalysisOptIn: boolean;
  lastReadmePath: string | null; lastReadmeSha: string | null;
  syncStatus: "pending" | "syncing" | "succeeded" | "failed" | "inaccessible";
  safeErrorCode: string | null; updatedAt: string;
};
type SyncRun = {
  id: string; status: string; triggerType: string; safeErrorCode: string | null;
  completedAt: string | null; createdAt: string;
};
type Inventory = {
  connected: boolean; installation?: { accountLogin: string };
  repositories: Repository[]; syncRuns: SyncRun[];
};

function inventoryErrorMessage(result: { error?: unknown; code?: unknown }) {
  const messages: Record<string, string> = {
    github_app_configuration: "MorphFolio cannot authenticate as the GitHub App. Check the production App ID and private-key configuration.",
    github_installation_discovery_failed: "MorphFolio could not discover the installed GitHub App. Check the App installation and owner account.",
    installation_persistence_failed: "GitHub was found, but MorphFolio could not save the installation in its database.",
    inventory_database_unavailable: "MorphFolio could not read the repository inventory database.",
    repository_inventory_failed: "The repository inventory failed unexpectedly. Check the server diagnostic log.",
    installation_suspended: "The GitHub App installation is suspended. Resume it in GitHub App settings before syncing repositories."
  };
  const code = typeof result.code === "string" ? result.code : "";
  if (messages[code]) return `${messages[code]} (diagnostic: ${code})`;
  if (/^github_installation_discovery_http_\d{3}$/.test(code)) {
    return `GitHub rejected the App installation discovery request (HTTP ${code.slice(-3)}).`;
  }
  return typeof result.error === "string" ? result.error : "Could not load repositories.";
}

function dateLabel(value: string | null) {
  return value ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value)) : "Never";
}
function repositoryStatus(repo: Repository) {
  if (!repo.isAccessible || repo.isDeleted || repo.isDisabled) return "Inaccessible";
  if (repo.syncStatus === "failed") return "Sync failed";
  if (repo.syncStatus === "syncing") return "Syncing";
  if (repo.syncStatus === "succeeded") return repo.lastReadmeSha ? "README synchronized" : "Inventory current";
  return "Discovered";
}

export function RepositoryManager({ ownerLogin }: { ownerLogin: string }) {
  const [data, setData] = useState<Inventory | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [recovering, setRecovering] = useState(false);
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<"all" | "included" | "excluded">("all");

  const refresh = useCallback(async () => {
    setError("");
    try {
      const response = await fetch("/api/github/repositories", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(inventoryErrorMessage(result));
      setData(result as Inventory);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load repositories.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/github/repositories", { cache: "no-store" })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(inventoryErrorMessage(result));
        if (active) setData(result as Inventory);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : "Could not load repositories.");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function sync() {
    setSyncing(true); setError("");
    try {
      const response = await fetch("/api/github/sync", { method: "POST" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Repository sync failed.");
      setNotice(result.coalesced
        ? "A repository inventory sync is already queued."
        : "Repository inventory sync queued. The inventory will update as background processing completes.");
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Repository sync failed.");
    } finally { setSyncing(false); }
  }

  async function recoverInstallation() {
    setRecovering(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/github/repositories", { method: "POST" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not recover the GitHub installation.");
      setNotice("Existing GitHub installation recovered. Repository inventory sync has been queued.");
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not recover the GitHub installation.");
    } finally { setRecovering(false); }
  }

  async function toggle(repo: Repository) {
    setSaving(repo.id); setError("");
    try {
      const response = await fetch("/api/github/repositories", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repositoryId: repo.id, ownerExcluded: !repo.ownerExcluded })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not update repository.");
      setData((current) => current ? {
        ...current,
        repositories: current.repositories.map((item) =>
          item.id === repo.id ? { ...item, ownerExcluded: !repo.ownerExcluded } : item)
      } : current);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update repository.");
    } finally { setSaving(null); }
  }

  async function togglePrivateAnalysis(repo: Repository) {
    setSaving(repo.id); setError("");
    try {
      const response = await fetch("/api/github/repositories", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repositoryId: repo.id, privateAnalysisOptIn: !repo.privateAnalysisOptIn })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not update private analysis consent.");
      setData((current) => current ? {
        ...current,
        repositories: current.repositories.map((item) =>
          item.id === repo.id ? { ...item, privateAnalysisOptIn: !repo.privateAnalysisOptIn } : item)
      } : current);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update private analysis consent.");
    } finally { setSaving(null); }
  }

  if (loading) return <div className="surface-card mt-10 p-6 text-sm text-muted">Loading repository inventory…</div>;
  if (!data && error) return <section className="surface-card mt-10 p-6 sm:p-8" role="alert">
    <p className="text-sm text-negative">{error}</p>
    <button type="button" onClick={() => void refresh()} className="secondary-button mt-4">Try again</button>
  </section>;
  if (!data?.connected) return <section className="surface-card mt-10 p-6 sm:p-8">
    <div className="flex size-12 items-center justify-center rounded-2xl bg-brand-soft text-brand"><Github size={23} /></div>
    <h2 className="mt-5 text-xl font-bold">Connect your GitHub App</h2>
    <p className="mt-2 max-w-xl text-sm leading-7 text-muted">No active GitHub App installation was found for this owner account. Connect it to import repository metadata. Access remains read-only.</p>
    <div className="mt-6 flex flex-wrap gap-3">
      <button type="button" onClick={() => void recoverInstallation()} disabled={recovering}
        className="primary-button disabled:opacity-60">
        <RefreshCw size={15} className={recovering ? "animate-spin" : ""} />
        {recovering ? "Checking existing installation…" : "Recover existing installation"}
      </button>
      <Link href="/api/github/install" className="secondary-button">Install GitHub App</Link>
    </div>
    {error && <p role="alert" className="mt-4 text-sm text-negative">{error}</p>}
  </section>;

  const repos = data.repositories;
  const included = repos.filter((repo) => !repo.ownerExcluded).length;
  const excluded = repos.length - included;
  const visible = repos.filter((repo) =>
    filter === "all" || (filter === "included" ? !repo.ownerExcluded : repo.ownerExcluded));

  return <div className="mt-10 space-y-7">
    <section className="surface-card p-5 sm:p-6">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="flex items-center gap-2 text-sm font-semibold"><span className="size-2 rounded-full bg-positive" /> Connected as @{data.installation?.accountLogin ?? ownerLogin}</p>
          <p className="mt-2 text-xs text-muted">GitHub App · sync read-only; publishing scoped</p>
        </div>
        <button type="button" onClick={sync} disabled={syncing} className="primary-button disabled:opacity-60">
          <RefreshCw size={15} className={syncing ? "animate-spin" : ""} />
          {syncing ? "Syncing inventory…" : "Sync repositories"}
        </button>
      </div>
      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ["Repositories found", repos.length], ["Included", included],
          ["Excluded", excluded], ["Inaccessible", repos.filter((repo) => !repo.isAccessible).length]
        ].map(([label, value]) => <div key={label} className="rounded-xl border border-line bg-background p-4">
          <p className="text-2xl font-bold tabular-nums">{value}</p><p className="mt-1 text-xs text-muted">{label}</p>
        </div>)}
      </div>
    </section>

    <section className="rounded-2xl border border-line bg-background p-4 sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div><h2 className="text-lg font-bold">Repositories</h2><p className="mt-1 text-xs text-muted">Select which repositories future automation may consider.</p></div>
        <div className="flex gap-1 rounded-full border border-line bg-panel p-1" aria-label="Filter repositories">
          {(["all", "included", "excluded"] as const).map((value) => <button key={value}
            type="button" onClick={() => setFilter(value)} aria-pressed={filter === value}
            className={`rounded-full px-3 py-2 text-xs font-semibold capitalize ${filter === value ? "bg-background text-foreground shadow-sm" : "text-muted"}`}>{value}</button>)}
        </div>
      </div>
      {visible.length === 0 ? <p className="mt-5 rounded-xl border border-dashed border-line p-8 text-center text-sm text-muted">
        {repos.length ? "No repositories match this filter." : "No repositories discovered yet. Run a sync to import them."}
      </p> : <ul className="mt-5 divide-y divide-line">
        {visible.map((repo) => {
          const unavailable = !repo.isAccessible || repo.isDeleted || repo.isDisabled;
          return <li key={repo.id} className="flex flex-col gap-4 py-5 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="break-all text-sm font-bold">{repo.fullName}</h3>
                <span className="status-pill capitalize">{repo.visibility}</span>
                {repo.isArchived && <span className="status-pill">Archived</span>}
                {repo.isFork && <span className="status-pill">Fork</span>}
              </div>
              <p className="mt-2 text-sm leading-6 text-muted">{repo.description || "No repository description."}</p>
              {(repo.visibility === "private" || repo.visibility === "internal" || repo.privateAnalysisOptIn) && <p className="mt-2 text-xs text-muted">Consent sends README excerpts to the configured external AI provider for analysis. Revoking consent scrubs stored private source excerpts and AI-generated content.</p>}
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] text-muted">
                <span className="inline-flex items-center gap-1.5"><LockKeyhole size={12} /> {repo.privateAnalysisOptIn ? "Private README AI consent enabled" : repo.visibility === "private" || repo.visibility === "internal" ? "Private README not accessed" : "README sync enabled"}</span>
                <span className="inline-flex items-center gap-1.5"><Clock3 size={12} /> Inventory updated: {dateLabel(repo.updatedAt)}</span>
                <span>{repositoryStatus(repo)}</span>
                {repo.lastReadmePath && <span>README: {repo.lastReadmePath}</span>}
              </div>
              {repo.safeErrorCode && <p className="mt-2 text-xs text-negative">Sync detail: {repo.safeErrorCode.replaceAll("_", " ")}</p>}
              <a href={repo.htmlUrl} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline">Open on GitHub <ExternalLink size={12} /></a>
            </div>
            <div className="flex shrink-0 items-center justify-between gap-4 sm:flex-col sm:items-end">
              <span className={`text-xs font-semibold ${repo.ownerExcluded ? "text-muted" : "text-positive"}`}>{repo.ownerExcluded ? "Excluded" : "Included"}</span>
              {(repo.visibility === "private" || repo.visibility === "internal" || repo.privateAnalysisOptIn) && <button type="button"
                disabled={saving === repo.id || unavailable}
                onClick={() => void togglePrivateAnalysis(repo)}
                className="secondary-button !min-h-9 !px-3 !text-xs disabled:opacity-40">
                {repo.privateAnalysisOptIn ? "Revoke README AI consent" : "Allow README AI analysis"}
              </button>}
              <button type="button" disabled={saving === repo.id || unavailable}
                onClick={() => void toggle(repo)}
                className="secondary-button !min-h-9 !px-3 !text-xs disabled:opacity-40">
                {saving === repo.id ? <RefreshCw size={13} className="animate-spin" /> : repo.ownerExcluded ? <Check size={13} /> : <AlertCircle size={13} />}
                {repo.ownerExcluded ? "Include" : "Exclude"}
              </button>
            </div>
          </li>;
        })}
      </ul>}
    </section>

    <section className="surface-card p-5 sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <div><h2 className="text-base font-bold">Recent inventory syncs</h2><p className="mt-1 text-xs text-muted">Latest repository inventory operations</p></div>
        <button type="button" onClick={() => void refresh()} className="icon-button" aria-label="Refresh inventory"><RefreshCw size={15} /></button>
      </div>
      {data.syncRuns.length ? <ul className="mt-4 divide-y divide-line">
        {data.syncRuns.map((run) => <li key={run.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs">
          <div><p className="font-semibold capitalize">{run.triggerType} sync · {run.status}</p><p className="mt-1 text-muted">{dateLabel(run.createdAt)}</p></div>
          <span className="text-muted">{run.safeErrorCode ? run.safeErrorCode.replaceAll("_", " ") : run.completedAt ? `Completed ${dateLabel(run.completedAt)}` : "In progress"}</span>
        </li>)}
      </ul> : <p className="mt-4 text-sm text-muted">No sync runs recorded yet.</p>}
    </section>

    <aside className="rounded-xl border border-line bg-panel p-4 text-xs leading-6 text-muted">
      <p className="flex items-center gap-2 font-semibold text-foreground"><ShieldCheck size={14} /> Privacy and publication safeguards</p>
      <p className="mt-2">Default-branch README changes are checked and analyzed into evidence-backed project drafts. New projects remain pending your approval. Private and internal README content is never fetched or sent to the AI provider unless you explicitly enable consent for that repository; revoking consent prevents future analysis and scrubs retained private README excerpts, AI outputs, and AI-generated project content. Existing hand-curated portfolio entries remain unchanged until their database migration.</p>
    </aside>
    {notice && <p role="status" className="text-sm text-positive">{notice}</p>}
    {error && <div role="alert" className="notice-error flex items-start gap-2"><AlertCircle size={16} className="mt-0.5 shrink-0" />{error}</div>}
  </div>;
}
