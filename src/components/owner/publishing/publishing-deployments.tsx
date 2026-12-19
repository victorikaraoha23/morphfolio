"use client";

import { useCallback, useEffect, useState } from "react";
import { ApiClientError, requestJson } from "@/lib/api/client";

type Deployment = {
  id: string;
  status: string;
  sourceRevisionNumber: number;
  resultingCommitSha: string | null;
  safeErrorCode: string | null;
  createdAt: string;
  completedAt: string | null;
};

type PagesState = {
  status: "configured" | "needs_setup" | "misconfigured" | "permission_required" | "blocked";
  branchExists: boolean;
  liveUrl: string | null;
  settingsUrl: string;
  branch: string;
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
  const [pages, setPages] = useState<PagesState | null>(null);
  const [loading, setLoading] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [rollingBackId, setRollingBackId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const refresh = useCallback(async () => {
    if (!enabled) return;
    setLoading(true);
    try {
      const [data, pagesData] = await Promise.all([
        requestJson<PublishingState>("/api/owner/publishing/deployments", {
          cache: "no-store",
          headers: { Accept: "application/json" }
        }, "Could not load deployment history."),
        requestJson<PagesState>("/api/owner/publishing/pages", {
          cache: "no-store",
          headers: { Accept: "application/json" }
        }, "Could not check GitHub Pages.").catch(() => null)
      ]);
      setState(data);
      setPages(pagesData);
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
    Promise.all([
      requestJson<PublishingState>("/api/owner/publishing/deployments", {
        cache: "no-store",
        headers: { Accept: "application/json" },
        signal: controller.signal
      }, "Could not load deployment history."),
      requestJson<PagesState>("/api/owner/publishing/pages", {
        cache: "no-store",
        headers: { Accept: "application/json" },
        signal: controller.signal
      }, "Could not check GitHub Pages.").catch(() => null)
    ]).then(([data, pagesData]) => {
      if (mounted) {
        setState(data);
        setPages(pagesData);
      }
    }).catch((cause: unknown) => {
      if (mounted && !(cause instanceof ApiClientError && cause.code === "request_cancelled")) {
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
    setPublishing(true);
    try {
      const data = await requestJson<{ status?: string; commitSha?: string; revision?: number }>("/api/owner/publishing/deployments", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Accept": "application/json",
          "Idempotency-Key": crypto.randomUUID()
        },
        body: JSON.stringify({})
      }, "Publishing failed.");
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
      `Restore portfolio revision ${deployment.sourceRevisionNumber}? This creates a new commit on ${state?.target.branchName ?? "the publishing branch"} and keeps deployment history intact.`
    );
    if (!confirmedRollback) return;

    setError("");
    setNotice("");
    setRollingBackId(deployment.id);
    try {
      const data = await requestJson<{ status?: string; commitSha?: string; revision?: number }>(`/api/owner/publishing/deployments/${deployment.id}/rollback`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ confirm: true })
      }, "Rollback failed.");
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
          <p className="eyebrow">Your website</p>
          <h2 className="mt-2 text-xl font-bold">Ready when you are.</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">Publish the latest version of your portfolio. You can come back and publish again whenever you make changes.</p>
        </div>
        <button type="button" onClick={() => void refresh()} disabled={loading || publishing || !!rollingBackId} className="text-xs font-semibold text-brand underline">{loading ? "Checking…" : "Check status"}</button>
      </div>

      <button type="button" onClick={() => void publish()} disabled={publishing || loading || !!rollingBackId} className="primary-button mt-5">
        {publishing ? "Publishing your website…" : "Publish website"}
      </button>

      {pages && (
        <div className="mt-5 rounded-xl border border-line p-4 text-sm">
          {pages.status === "configured" && pages.liveUrl ? (
            <div><p className="font-semibold">Your website is live.</p><a className="mt-1 inline-block text-brand underline" href={pages.liveUrl} target="_blank" rel="noreferrer">Open your portfolio ↗</a></div>
          ) : (
            <div><p className="font-semibold">One last step to make it public</p><p className="mt-1 text-muted">GitHub needs you to turn on website hosting once. Open the settings and follow the on-screen instructions.</p><a className="mt-2 inline-block text-brand underline" href={pages.settingsUrl} target="_blank" rel="noreferrer">Finish website setup ↗</a></div>
          )}
        </div>
      )}

      {error && <p role="alert" className="notice-error mt-4">{error}</p>}
      {notice && <p role="status" className="mt-4 rounded-xl border border-line p-3 text-sm">{notice}</p>}

      {state && (
        <details className="mt-7 border-t border-line pt-5">
          <summary className="cursor-pointer text-xs font-semibold text-muted">Publishing history and recovery</summary>
          <div className="mt-5">
          {(() => {
            const latestSuccessfulDeployment = state.deployments.find((deployment) => deployment.status === "succeeded" || deployment.status === "rolled_back");
            if (!latestSuccessfulDeployment) return null;
            const branchUrl = "https://github.com/" + encodeURIComponent(state.target.repositoryOwner) + "/" + encodeURIComponent(state.target.repositoryName) + "/tree/" + encodeURIComponent(state.target.branchName);
            return (
              <div className="mb-6 rounded-xl border border-line p-4 sm:p-5">
                <p className="eyebrow">Published portfolio</p>
                <p className="mt-1 font-semibold">Revision {latestSuccessfulDeployment.sourceRevisionNumber} is published.</p>
                <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
                  {pages?.status === "configured" && pages.liveUrl ? (
                    <a className="font-semibold text-brand underline" href={pages.liveUrl} target="_blank" rel="noreferrer">Open live website ↗</a>
                  ) : (
                    <span className="text-muted">The files are published, but the public website is not live until GitHub Pages is configured.</span>
                  )}
                  <a className="font-semibold text-brand underline" href={branchUrl} target="_blank" rel="noreferrer">View published files on GitHub ↗</a>
                  {pages && pages.status !== "configured" && (
                    <a className="font-semibold text-brand underline" href={pages.settingsUrl} target="_blank" rel="noreferrer">Configure GitHub Pages ↗</a>
                  )}
                </div>
              </div>
            );
          })()}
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
                      {deployment.safeErrorCode === "github_ref_conflict" ? (
                        <p className="mt-2 max-w-xl text-xs leading-5 text-muted">The publishing branch changed while this version was being prepared. No update was applied. Refresh history, wait until no other publish is running, then retry once. If it happens again, inspect recent commits on the publishing branch before retrying.</p>
                      ) : deployment.safeErrorCode ? (
                        <p className="mt-1 text-xs text-muted">Diagnostic: {deployment.safeErrorCode.replaceAll("_", " ")}</p>
                      ) : null}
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
          ) : <p className="mt-3 text-sm text-muted">No previous publishes.</p>}
          </div>
        </details>
      )}
    </section>
  );
}
