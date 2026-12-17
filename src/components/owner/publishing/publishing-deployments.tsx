"use client";

import { useCallback, useEffect, useState } from "react";

type Deployment = {
  id: string;
  status: string;
  sourceRevisionNumber: number;
  resultingCommitSha: string | null;
  safeErrorCode: string | null;
  createdAt: string;
  completedAt: string | null;
};

type PublishingState = {
  target: {
    repositoryOwner: string;
    repositoryName: string;
    branchName: string;
    pagesSetupStatus: string;
    lastKnownGoodCommitSha: string | null;
    lastPublishedRevisionNumber: number | null;
  };
  deployments: Deployment[];
};

export function PublishingDeployments({ enabled }: { enabled: boolean }) {
  const [state, setState] = useState<PublishingState | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [rollingBackId, setRollingBackId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const refresh = useCallback(async () => {
    if (!enabled) return;
    setLoading(true);
    try {
      const response = await fetch("/api/owner/publishing/deployments", {
        cache: "no-store",
        headers: { Accept: "application/json" }
      });
      const data = await response.json() as PublishingState & { error?: string };
      if (!response.ok) throw new Error(data.error || "Could not load deployment history.");
      setState(data);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load deployment history.");
    } finally {
      setLoading(false);
    }
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    let mounted = true;
    const controller = new AbortController();
    fetch("/api/owner/publishing/deployments", {
      cache: "no-store",
      headers: { Accept: "application/json" },
      signal: controller.signal
    }).then(async (response) => {
      const data = await response.json() as PublishingState & { error?: string };
      if (!response.ok) throw new Error(data.error || "Could not load deployment history.");
      return data;
    }).then((data) => {
      if (mounted) setState(data);
    }).catch((cause: unknown) => {
      if (mounted && !(cause instanceof DOMException && cause.name === "AbortError")) {
        setError(cause instanceof Error ? cause.message : "Could not load deployment history.");
      }
    });
    return () => {
      mounted = false;
      controller.abort();
    };
  }, [enabled]);

  async function publish() {
    setError("");
    setNotice("");
    if (!confirmed) {
      setError("Confirm that GitHub Pages is enabled for the morphfolio-site branch.");
      return;
    }
    setPublishing(true);
    try {
      const response = await fetch("/api/owner/publishing/deployments", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Accept": "application/json",
          "Idempotency-Key": crypto.randomUUID()
        },
        body: JSON.stringify({ pagesConfirmed: true })
      });
      const data = await response.json() as { status?: string; commitSha?: string; revision?: number; error?: string };
      if (!response.ok) throw new Error(data.error || "Publishing failed.");
      setNotice(data.status === "published_reconciliation_required"
        ? `GitHub accepted commit ${data.commitSha?.slice(0, 12) ?? ""}, but MorphFolio could not save its deployment record. Do not retry until the history is reconciled.`
        : data.commitSha
          ? `Published revision ${data.revision} · commit ${data.commitSha.slice(0, 12)}`
          : "This request was already recorded. Refresh deployment history.");
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Publishing failed.");
      await refresh();
    } finally {
      setPublishing(false);
    }
  }

  async function rollback(deployment: Deployment) {
    if (!deployment.resultingCommitSha || !["succeeded", "rolled_back"].includes(deployment.status)) return;
    const confirmedRollback = window.confirm(
      `Restore portfolio revision ${deployment.sourceRevisionNumber}? This creates a new commit on morphfolio-site and keeps deployment history intact.`
    );
    if (!confirmedRollback) return;

    setError("");
    setNotice("");
    setRollingBackId(deployment.id);
    try {
      const response = await fetch(`/api/owner/publishing/deployments/${deployment.id}/rollback`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ confirm: true })
      });
      const data = await response.json() as { status?: string; commitSha?: string; revision?: number; error?: string };
      if (!response.ok) throw new Error(data.error || "Rollback failed.");
      setNotice(data.status === "rollback_reconciliation_required"
        ? `GitHub accepted rollback commit ${data.commitSha?.slice(0, 12) ?? ""}, but MorphFolio could not save its history record. Do not retry until history is reconciled.`
        : `Restored revision ${data.revision} · new commit ${data.commitSha?.slice(0, 12) ?? ""}`);
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Rollback failed.");
      await refresh();
    } finally {
      setRollingBackId(null);
    }
  }

  if (!enabled) return null;

  return (
    <section className="surface-card p-6 sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="eyebrow">Static deployment</p>
          <h2 className="mt-2 text-xl font-bold">Publish the latest portfolio revision.</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">MorphFolio generates the site from the latest saved revision and commits it to the isolated publishing branch. The default branch is never modified.</p>
        </div>
        <button type="button" onClick={() => void refresh()} disabled={loading || publishing || !!rollingBackId} className="secondary-button">{loading ? "Refreshing…" : "Refresh history"}</button>
      </div>

      <label className="mt-6 flex items-start gap-3 rounded-xl border border-line p-4 text-sm leading-6">
        <input
          type="checkbox"
          checked={confirmed}
          onChange={(event) => setConfirmed(event.target.checked)}
          className="mt-1"
        />
        <span>I have enabled GitHub Pages in this repository and selected <code>morphfolio-site</code> as its publishing source.</span>
      </label>
      <p className="mt-2 text-xs leading-5 text-muted">MorphFolio does not change GitHub Pages settings or repository administration permissions. The first publish creates the dedicated branch if it does not exist.</p>
      <button type="button" onClick={() => void publish()} disabled={!confirmed || publishing || loading || !!rollingBackId} className="primary-button mt-4">
        {publishing ? "Publishing…" : "Publish latest revision"}
      </button>

      {error && <p role="alert" className="notice-error mt-4">{error}</p>}
      {notice && <p role="status" className="mt-4 rounded-xl border border-line p-3 text-sm">{notice}</p>}

      {state && (
        <div className="mt-8 border-t border-line pt-6">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-line p-4">
              <p className="text-xs text-muted">Last published revision</p>
              <p className="mt-1 font-semibold">{state.target.lastPublishedRevisionNumber ?? "Not published yet"}</p>
            </div>
            <div className="rounded-xl border border-line p-4">
              <p className="text-xs text-muted">Last-known-good commit</p>
              <p className="mt-1 break-all font-mono text-xs">{state.target.lastKnownGoodCommitSha ?? "None yet"}</p>
            </div>
          </div>
          <h3 className="mt-7 text-sm font-bold">Deployment history</h3>
          {state.deployments.length ? (
            <ol className="mt-3 divide-y divide-line">
              {state.deployments.map((deployment) => {
                const canRollback = !!deployment.resultingCommitSha &&
                  ["succeeded", "rolled_back"].includes(deployment.status) &&
                  deployment.resultingCommitSha !== state.target.lastKnownGoodCommitSha;
                return (
                  <li key={deployment.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                    <div className="min-w-0">
                      <p className="font-semibold">Revision {deployment.sourceRevisionNumber}</p>
                      <p className="mt-1 text-xs text-muted">{new Date(deployment.createdAt).toLocaleString()}</p>
                      {deployment.resultingCommitSha && <p className="mt-1 break-all font-mono text-xs text-muted">{deployment.resultingCommitSha.slice(0, 12)}</p>}
                      {deployment.safeErrorCode && <p className="mt-1 text-xs text-muted">Diagnostic: {deployment.safeErrorCode}</p>}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-full border border-line px-3 py-1 text-xs font-semibold capitalize">{deployment.status.replaceAll("_", " ")}</span>
                      {canRollback && (
                        <button
                          type="button"
                          onClick={() => void rollback(deployment)}
                          disabled={!!rollingBackId || publishing || loading}
                          className="secondary-button"
                        >
                          {rollingBackId === deployment.id ? "Restoring…" : "Restore"}
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          ) : <p className="mt-3 text-sm text-muted">No deployments yet.</p>}
        </div>
      )}
    </section>
  );
}
