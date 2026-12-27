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
  sourceBranch: string | null;
  sourcePath: string | null;
  settingsUrl: string;
  branch: string;
};

type PublishingState = {
  target: {
    repositoryOwner: string;
    repositoryName: string;
    branchName: string;
    pagesSetupStatus: string;
    websiteUrl: string;
    lastKnownGoodCommitSha: string | null;
    lastPublishedRevisionNumber: number | null;
  };
  deployments: Deployment[];
};

export function PublishingDeployments({ enabled, canPublish = true }: { enabled: boolean; canPublish?: boolean }) {
  const [state, setState] = useState<PublishingState | null>(null);
  const [pages, setPages] = useState<PagesState | null>(null);
  const [loading, setLoading] = useState(true);
  const [publishing, setPublishing] = useState(false);
  const [rollingBackId, setRollingBackId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [publishedUrl, setPublishedUrl] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!enabled) return;
    setLoading(true);
    setError("");
    // Pages configuration is informational. A slow GitHub Pages lookup must
    // never hold the publish action hostage.
    void requestJson<PagesState>("/api/owner/publishing/pages", {
      cache: "no-store",
      headers: { Accept: "application/json" }
    }, "Could not check GitHub Pages.")
      .then(setPages)
      .catch(() => setPages(null));
    try {
      const data = await requestJson<PublishingState>("/api/owner/publishing/deployments", {
        cache: "no-store",
        headers: { Accept: "application/json" }
      }, "Could not load deployment history.");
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
    requestJson<PublishingState>("/api/owner/publishing/deployments", {
      cache: "no-store",
      headers: { Accept: "application/json" },
      signal: controller.signal
    }, "Could not load deployment history.")
      .then((data) => { if (mounted) setState(data); })
      .catch((cause: unknown) => {
        if (mounted && !(cause instanceof ApiClientError && cause.code === "request_cancelled")) {
          setError(cause instanceof Error ? cause.message : "Could not load deployment history.");
        }
      })
      .finally(() => { if (mounted) setLoading(false); });
    requestJson<PagesState>("/api/owner/publishing/pages", {
      cache: "no-store",
      headers: { Accept: "application/json" },
      signal: controller.signal
    }, "Could not check GitHub Pages.")
      .then((data) => { if (mounted) setPages(data); })
      .catch(() => { if (mounted) setPages(null); });
    return () => {
      mounted = false;
      controller.abort();
    };
  }, [enabled]);

  async function publish() {
    if (!canPublish) return;
    setError("");
    setNotice("");
    setPublishing(true);
    try {
      const data = await requestJson<{ status?: string; commitSha?: string; revision?: number; websiteUrl?: string }>("/api/owner/publishing/deployments", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Accept": "application/json",
          "Idempotency-Key": crypto.randomUUID()
        },
        body: JSON.stringify({})
      }, "Publishing failed.");
      if (data.websiteUrl) setPublishedUrl(data.websiteUrl);
      setNotice(data.status === "published_reconciliation_required"
        ? "Your website files reached GitHub, but MorphFolio could not confirm the saved publish record. Check the publishing history before trying again."
        : data.commitSha
          ? `Portfolio revision ${data.revision ?? "latest"} has been published to GitHub.`
          : "This publish request was already recorded. Your latest website status is shown below.");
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
        ? "The previous website version was sent to GitHub, but MorphFolio could not confirm the saved history. Check the publishing history before making another change."
        : "The selected website version has been restored.");
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Rollback failed.");
      await refresh();
    } finally {
      setRollingBackId(null);
    }
  }

  if (!enabled) return null;

  const latestSuccessfulDeployment = state?.deployments.find((deployment) =>
    deployment.status === "succeeded" || deployment.status === "rolled_back"
  ) ?? null;
  const websiteUrl = pages?.liveUrl || state?.target.websiteUrl || publishedUrl;
  const websiteIsLive = Boolean(latestSuccessfulDeployment && pages?.status === "configured" && websiteUrl);

  return (
    <section className="surface-card p-6 sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="eyebrow">Your website</p>
          <h2 className="mt-2 text-xl font-bold">Ready when you are.</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">Publish the latest saved portfolio revision, including your AI-generated changes. You can publish again whenever you update it.</p>
        </div>
        <button type="button" onClick={() => void refresh()} disabled={loading || publishing || !!rollingBackId} className="text-xs font-semibold text-brand underline">{loading ? "Checking…" : "Check status"}</button>
      </div>

      {latestSuccessfulDeployment && (
        <div className="mt-5 rounded-2xl border border-brand/30 bg-brand/5 p-5 sm:p-6" role="status" aria-live="polite">
          {websiteIsLive && websiteUrl ? (
            <>
              <p className="text-xs font-semibold uppercase tracking-wide text-brand">Your website is live</p>
              <h3 className="mt-2 text-xl font-bold">Your portfolio is online.</h3>
              <a className="mt-2 block break-all text-sm font-medium text-brand underline underline-offset-4" href={websiteUrl} target="_blank" rel="noopener noreferrer">{websiteUrl}</a>
              <a className="primary-button mt-4 inline-flex" href={websiteUrl} target="_blank" rel="noopener noreferrer">Visit your website ↗</a>
            </>
          ) : pages ? (
            <>
              <p className="text-xs font-semibold uppercase tracking-wide text-brand">Website files published</p>
              {websiteUrl && <p className="mt-2 break-all text-sm"><span className="text-muted">Website address: </span><a className="font-medium text-brand underline" href={websiteUrl} target="_blank" rel="noopener noreferrer">{websiteUrl}</a></p>}
              {pages.status === "needs_setup" ? (
                <>
                  <h3 className="mt-2 text-xl font-bold">GitHub Pages is not enabled yet.</h3>
                  <p className="mt-2 text-sm leading-6 text-muted">Your portfolio files are already published. Open the repository settings, choose “Deploy from a branch”, select <strong>{pages.branch}</strong> and <strong>/(root)</strong>, then save.</p>
                </>
              ) : pages.status === "misconfigured" ? (
                <>
                  <h3 className="mt-2 text-xl font-bold">GitHub Pages is using a different publishing source.</h3>
                  <p className="mt-2 text-sm leading-6 text-muted">
                    {pages.sourceBranch
                      ? <>GitHub currently publishes from <strong>{pages.sourceBranch}</strong> / <strong>{pages.sourcePath ?? "unknown folder"}</strong>.</>
                      : <>GitHub is not reporting a branch-based publishing source. The repository may be configured to publish with GitHub Actions.</>}
                    {" "}MorphFolio publishes from <strong>{pages.branch}</strong> / <strong>/(root)</strong>. Update the source in repository settings and save.
                  </p>
                  {!pages.branchExists && <p className="mt-2 text-sm text-muted">The expected publishing branch is not currently visible to MorphFolio. Publish your website again after checking the connection.</p>}
                </>
              ) : pages.status === "permission_required" ? (
                <>
                  <h3 className="mt-2 text-xl font-bold">MorphFolio needs permission to check your website.</h3>
                  <p className="mt-2 text-sm leading-6 text-muted">GitHub has not granted the connected MorphFolio app access to read Pages settings. Update its Pages permission to read access (write also works), approve the change on GitHub, then reconnect if GitHub asks you to.</p>
                </>
              ) : (
                <>
                  <h3 className="mt-2 text-xl font-bold">GitHub could not confirm your Pages settings.</h3>
                  <p className="mt-2 text-sm leading-6 text-muted">Your portfolio files are published, but GitHub did not allow MorphFolio to verify the website configuration. Check that the MorphFolio app is installed for this repository and has Pages read access.</p>
                </>
              )}
              {pages.settingsUrl && <a className="primary-button mt-4 inline-flex" href={pages.settingsUrl} target="_blank" rel="noopener noreferrer">{pages.status === "needs_setup" ? "Enable GitHub Pages ↗" : "Review GitHub Pages settings ↗"}</a>}
            </>
          ) : (
            <>
              <p className="text-xs font-semibold uppercase tracking-wide text-brand">Publish recorded</p>
              <h3 className="mt-2 text-xl font-bold">We could not verify whether the website is live.</h3>
              {websiteUrl && <a className="mt-2 block break-all text-sm font-medium text-brand underline" href={websiteUrl} target="_blank" rel="noopener noreferrer">{websiteUrl}</a>}
              <p className="mt-2 text-sm leading-6 text-muted">Your publish is recorded. Select “Check status” above to try checking the public website address again.</p>
            </>
          )}
        </div>
      )}

      <button type="button" onClick={() => void publish()} disabled={publishing || !!rollingBackId || !canPublish} aria-busy={publishing} className="primary-button mt-5 disabled:cursor-not-allowed disabled:opacity-50">
        {publishing ? "Publishing your website…" : !canPublish ? "Create an AI design to publish changes" : latestSuccessfulDeployment ? "Publish latest changes" : "Publish website"}
      </button>
      {!canPublish ? <p className="mt-3 text-xs leading-5 text-muted">Your existing live website is safe. This newer revision does not contain an AI-authored design yet. Create or refine it in Studio before publishing changes; rollback remains available below.</p> : null}
      {publishing ? <p role="status" aria-live="polite" className="mt-3 flex items-center gap-2 text-sm text-muted"><span className="size-4 animate-spin rounded-full border-2 border-brand border-r-transparent" />Sending your latest portfolio revision to GitHub. Keep this page open; this can take a little while.</p> : loading ? <p className="mt-3 text-xs text-muted">Loading publishing history in the background. You can still publish.</p> : null}

      {error && <p role="alert" className="notice-error mt-4">{error}</p>}
      {notice && <p role="status" className="mt-4 rounded-xl border border-line p-3 text-sm">{notice}</p>}

      {state && (
        <details className="mt-7 border-t border-line pt-5">
          <summary className="cursor-pointer text-xs font-semibold text-muted">Publishing history and recovery</summary>
          <div className="mt-5">
          {(() => {
            if (!latestSuccessfulDeployment) return null;
            const branchUrl = "https://github.com/" + encodeURIComponent(state.target.repositoryOwner) + "/" + encodeURIComponent(state.target.repositoryName) + "/tree/" + encodeURIComponent(state.target.branchName);
            return (
              <div className="mb-6 rounded-xl border border-line p-4 sm:p-5">
                <p className="eyebrow">Published portfolio</p>
                <p className="mt-1 font-semibold">Revision {latestSuccessfulDeployment.sourceRevisionNumber} is published.</p>
                <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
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
                          disabled={!!rollingBackId || publishing}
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
