"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";

export function RetryJobButton({ jobId }: { jobId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function retry() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/owner/jobs/retry", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobId })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not retry job.");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not retry job.");
    } finally {
      setBusy(false);
    }
  }

  return <div className="flex items-center gap-2">
    <button type="button" onClick={() => void retry()} disabled={busy} className="secondary-button !min-h-8 !px-3 !text-xs disabled:opacity-60">
      <RefreshCw size={13} className={busy ? "animate-spin" : ""} />Retry
    </button>
    {error ? <span role="alert" className="text-xs text-negative">{error}</span> : null}
  </div>;
}
