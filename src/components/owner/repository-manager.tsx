"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AlertCircle, Check, ExternalLink, Github, RefreshCw, ShieldCheck } from "lucide-react";
import { requestJson } from "@/lib/api/client";

type Repository = {
  id: string; fullName: string; htmlUrl: string; description: string | null;
  projectId: string | null; projectPublicationStatus: "pending_review" | "published" | "excluded" | "unpublished" | null;
  automaticUpdatesEnabled: boolean | null;
  visibility: "public" | "private" | "internal" | "unknown";
  isArchived: boolean; isFork: boolean; isDisabled: boolean; isDeleted: boolean;
  isAccessible: boolean; ownerExcluded: boolean; privateAnalysisOptIn: boolean;
  lastReadmePath: string | null; lastReadmeSha: string | null;
  syncStatus: "pending" | "syncing" | "succeeded" | "failed" | "inaccessible";
  safeErrorCode: string | null; updatedAt: string;
};
type Inventory = {
  connected: boolean; installation?: { accountLogin: string };
  repositories: Repository[];
};

export function RepositoryManager({ ownerLogin }: { ownerLogin: string }) {
  const [data, setData] = useState<Inventory | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [recovering, setRecovering] = useState(false);
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    setError("");
    try {
      const result = await requestJson<Inventory>("/api/github/repositories", { cache: "no-store" }, "Could not load repositories.");
      setData(result);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load repositories.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => {
    let active = true;
    requestJson<Inventory>("/api/github/repositories", { cache: "no-store" }, "Could not load repositories.")
      .then((result) => {
        if (active) setData(result);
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
      const result = await requestJson<{ coalesced: boolean }>("/api/github/sync", { method: "POST" }, "Repository sync failed.");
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
      await requestJson("/api/github/repositories", { method: "POST" }, "Could not recover the GitHub installation.");
      setNotice("Existing GitHub installation recovered. Repository inventory sync has been queued.");
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not recover the GitHub installation.");
    } finally { setRecovering(false); }
  }

  async function toggle(repo: Repository) {
    setSaving(repo.id); setError("");
    try {
      await requestJson("/api/github/repositories", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repositoryId: repo.id, ownerExcluded: !repo.ownerExcluded })
      }, "Could not update repository.");
      setData((current) => current ? {
        ...current,
        repositories: current.repositories.map((item) =>
          item.id === repo.id ? { ...item, ownerExcluded: !repo.ownerExcluded } : item)
      } : current);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update repository.");
    } finally { setSaving(null); }
  }

  async function toggleAutomaticUpdates(repo: Repository) {
    if (!repo.projectId || repo.projectPublicationStatus !== "published" || repo.automaticUpdatesEnabled === null) return;
    const nextValue = !repo.automaticUpdatesEnabled;
    setSaving(repo.id); setError(""); setNotice("");
    try {
      await requestJson("/api/github/repositories", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repositoryId: repo.id, automaticUpdatesEnabled: nextValue })
      }, "Could not update automatic publishing.");
      setData((current) => current ? {
        ...current,
        repositories: current.repositories.map((item) =>
          item.id === repo.id ? { ...item, automaticUpdatesEnabled: nextValue } : item)
      } : current);
      setNotice(nextValue
        ? "Automatic updates are on. Verified project changes can be published automatically."
        : "Automatic updates are paused. New project suggestions will wait for your review.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update automatic publishing.");
    } finally { setSaving(null); }
  }

  async function togglePrivateAnalysis(repo: Repository) {
    setSaving(repo.id); setError("");
    try {
      await requestJson("/api/github/repositories", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repositoryId: repo.id, privateAnalysisOptIn: !repo.privateAnalysisOptIn })
      }, "Could not update private analysis consent.");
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
  const included = repos.filter((repo) => !repo.ownerExcluded && repo.isAccessible && !repo.isDeleted && !repo.isDisabled).length;

  return <div className="mt-10 space-y-7">
    <section className="surface-card p-5 sm:p-6">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="flex items-center gap-2 text-sm font-semibold"><span className="size-2 rounded-full bg-positive" /> Connected as @{data.installation?.accountLogin ?? ownerLogin}</p>
          <p className="mt-2 text-xs text-muted">{included} of {repos.length} projects included in your portfolio suggestions</p>
        </div>
        <button type="button" onClick={sync} disabled={syncing} className="primary-button disabled:opacity-60">
          <RefreshCw size={15} className={syncing ? "animate-spin" : ""} />
          {syncing ? "Checking GitHub…" : "Refresh project list"}
        </button>
      </div>

    </section>

    <section className="rounded-2xl border border-line bg-background p-4 sm:p-5">
      <div><h2 className="text-lg font-bold">Choose which projects to feature</h2><p className="mt-1 max-w-2xl text-sm leading-6 text-muted">Included projects can become portfolio suggestions. You review every description before it is added to your website.</p></div>
      {repos.length === 0 ? <p className="mt-5 rounded-xl border border-dashed border-line p-8 text-center text-sm text-muted">
        {"No projects found yet. Refresh the list to check GitHub again."}
      </p> : <ul className="mt-5 divide-y divide-line">
        {repos.map((repo) => {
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
              {unavailable && <p className="mt-2 rounded-lg border border-line bg-panel px-3 py-2 text-xs leading-5 text-muted">
                {repo.isDeleted ? "This repository was deleted on GitHub. Its saved portfolio content is kept, but it is no longer eligible for publishing." :
                  repo.isDisabled ? "GitHub has disabled this repository. Re-enable it on GitHub before using it again." :
                    repo.safeErrorCode === "installation_access_removed" ? "MorphFolio no longer has access to this repository. Check the GitHub App repository access, then refresh the project list." :
                      "This repository is currently unavailable. Check its access in GitHub, then refresh the project list."}
              </p>}
              {(repo.visibility === "private" || repo.visibility === "internal" || repo.privateAnalysisOptIn) && <p className="mt-2 max-w-xl text-xs text-muted">MorphFolio will not read this private repository’s README unless you allow AI analysis. If enabled, README text is sent to the configured AI service to prepare its project description.</p>}
              <a href={repo.htmlUrl} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline">Open on GitHub <ExternalLink size={12} /></a>
            </div>
            <div className="flex shrink-0 items-center justify-between gap-4 sm:flex-col sm:items-end">
              <span className={`text-xs font-semibold ${repo.ownerExcluded ? "text-muted" : "text-positive"}`}>{repo.ownerExcluded ? "Excluded from suggestions" : "Included in suggestions"}</span>
              {(repo.projectId && repo.projectPublicationStatus === "published" && repo.automaticUpdatesEnabled !== null) ||
                repo.visibility === "private" || repo.visibility === "internal" || repo.privateAnalysisOptIn ? (
                <details className="max-w-56 rounded-lg border border-line px-3 py-2">
                  <summary className="cursor-pointer text-xs font-semibold text-muted">More settings</summary>
                  <div className="mt-3 space-y-3">
                    {repo.projectId && repo.projectPublicationStatus === "published" && repo.automaticUpdatesEnabled !== null && <div>
                      <p className="text-xs font-semibold">{repo.automaticUpdatesEnabled ? "Automatic updates are on" : "Updates need your review"}</p>
                      <button type="button" disabled={saving === repo.id || unavailable || repo.ownerExcluded}
                        onClick={() => void toggleAutomaticUpdates(repo)}
                        className="mt-1 text-xs font-semibold text-brand underline-offset-4 hover:underline disabled:opacity-40">
                        {repo.automaticUpdatesEnabled ? "Pause automatic updates" : "Enable automatic updates"}
                      </button>
                    </div>}
                    {(repo.visibility === "private" || repo.visibility === "internal" || repo.privateAnalysisOptIn) && <div>
                      <p className="text-xs leading-5 text-muted">Private README content is not analyzed unless you explicitly allow it.</p>
                      <button type="button" disabled={saving === repo.id || unavailable}
                        onClick={() => void togglePrivateAnalysis(repo)}
                        className="mt-2 text-xs font-semibold text-brand underline-offset-4 hover:underline disabled:opacity-40">
                        {repo.privateAnalysisOptIn ? "Turn off private AI access" : "Allow AI to read README"}
                      </button>
                    </div>}
                  </div>
                </details>
              ) : null}
              <button type="button" disabled={saving === repo.id || unavailable}
                onClick={() => void toggle(repo)}
                className="secondary-button !min-h-9 !px-3 !text-xs disabled:opacity-40">
                {saving === repo.id ? <RefreshCw size={13} className="animate-spin" /> : repo.ownerExcluded ? <Check size={13} /> : <AlertCircle size={13} />}
                {repo.ownerExcluded ? "Include project" : "Exclude project"}
              </button>
            </div>
          </li>;
        })}
      </ul>}
    </section>

    <aside className="rounded-xl border border-line bg-panel p-4 text-xs leading-6 text-muted">
      <p className="flex items-center gap-2 font-semibold text-foreground"><ShieldCheck size={14} /> Your projects stay under your control</p>
      <p className="mt-2">MorphFolio prepares suggestions from included projects only. You approve each description before it appears on your portfolio. Your GitHub repositories are never changed.</p>
    </aside>
    {notice && <p role="status" className="text-sm text-positive">{notice}</p>}
    {error && <div role="alert" className="notice-error flex items-start gap-2"><AlertCircle size={16} className="mt-0.5 shrink-0" />{error}</div>}
  </div>;
}
