"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Play, RefreshCw } from "lucide-react";

type ProcessResult = {
  processed: number;
  succeeded: number;
  retried: number;
  failed: number;
  queuedRemaining: number;
};

export function ProcessQueueButton({ queuedJobs, runningJobs }: { queuedJobs: number; runningJobs: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<ProcessResult | null>(null);

  async function processNextBatch() {
    if (busy || (queuedJobs < 1 && runningJobs < 1)) return;
    setConfirming(false);
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const response = await fetch("/api/owner/jobs/process", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}"
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Could not process the queue.");
      setResult(payload as ProcessResult);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not process the queue.");
    } finally {
      setBusy(false);
    }
  }

  return <div className="flex flex-col items-start gap-2">
    {!confirming ? (
      <button
        type="button"
        onClick={() => { setError(""); setConfirming(true); }}
        disabled={busy || (queuedJobs < 1 && runningJobs < 1)}
        className="primary-button !min-h-9 !px-3 !text-xs disabled:cursor-not-allowed disabled:opacity-50"
      >
        {busy ? <RefreshCw size={14} className="animate-spin" aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}
        {busy ? "Processing…" : "Process next job"}
      </button>
    ) : (
      <div className="surface-card w-full max-w-sm rounded-xl p-3 sm:w-auto">
        <p className="text-xs font-semibold">Process this job?</p>
        <p className="mt-1 text-xs leading-5 text-muted">
          One job runs per request. Repository analysis can use your configured AI Gateway model quota. Expired interrupted jobs are also checked for recovery.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => setConfirming(false)} className="nav-link !min-h-9 !px-3 text-xs">
            Cancel
          </button>
          <button type="button" onClick={() => void processNextBatch()} className="primary-button !min-h-9 !px-3 !text-xs">
            Confirm and process
          </button>
        </div>
      </div>
    )}
    {busy ? <p role="status" className="text-xs text-muted">Processing the workspace queue…</p> : null}
    {result ? <p role="status" className="text-xs text-muted">
      Processed {result.processed}: {result.succeeded} succeeded, {result.retried} retried, {result.failed} failed. {result.queuedRemaining} remain queued.
    </p> : null}
    {error ? <p role="alert" className="text-xs text-negative">{error}</p> : null}
  </div>;
}
