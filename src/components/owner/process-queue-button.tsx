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

export function ProcessQueueButton({ queuedJobs }: { queuedJobs: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<ProcessResult | null>(null);

  async function processNextBatch() {
    if (busy || queuedJobs < 1) return;
    const confirmed = window.confirm(
      "Process one batch from this workspace? Repository content jobs can call the configured AI provider and use its quota."
    );
    if (!confirmed) return;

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
    <button
      type="button"
      onClick={() => void processNextBatch()}
      disabled={busy || queuedJobs < 1}
      className="primary-button !min-h-9 !px-3 !text-xs disabled:cursor-not-allowed disabled:opacity-50"
    >
      {busy ? <RefreshCw size={14} className="animate-spin" aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}
      {busy ? "Processing…" : "Process next batch"}
    </button>
    {result ? <p role="status" className="text-xs text-muted">
      Processed {result.processed}: {result.succeeded} succeeded, {result.retried} retried, {result.failed} failed. {result.queuedRemaining} remain queued.
    </p> : null}
    {error ? <p role="alert" className="text-xs text-negative">{error}</p> : null}
  </div>;
}
