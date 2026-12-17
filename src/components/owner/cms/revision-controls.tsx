"use client";

import { useState } from "react";
import { Check, Clock3, LoaderCircle, ShieldCheck, Sparkles } from "lucide-react";

export function RevisionControls({ initialRevisionNumber }: { initialRevisionNumber: number }) {
  const [revisionNumber, setRevisionNumber] = useState(initialRevisionNumber);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function createSnapshot() {
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/owner/cms/revisions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expectedRevisionNumber: revisionNumber })
      });
      const result = await response.json();
      if (!response.ok) {
        if (response.status === 409 && Number.isInteger(result.currentRevisionNumber)) {
          setRevisionNumber(result.currentRevisionNumber);
        }
        throw new Error(result.error || "Snapshot could not be created.");
      }
      setRevisionNumber(result.revision.revisionNumber);
      setNotice("Content snapshot saved. This is not a published website.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Snapshot could not be created.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="surface-card flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3">
        <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand"><ShieldCheck size={18} /></div>
        <div><p className="eyebrow">Version history</p><h2 className="mt-1 font-bold">Content revision {revisionNumber}</h2><p className="mt-1 max-w-xl text-xs leading-5 text-muted">Create an immutable snapshot of your current portfolio content for future preview, publishing and rollback.</p>
          {error ? <p role="alert" className="mt-2 text-xs text-negative">{error}</p> : notice ? <p role="status" className="mt-2 flex items-center gap-1.5 text-xs text-positive"><Check size={13} />{notice}</p> : null}
        </div>
      </div>
      <button type="button" onClick={() => void createSnapshot()} disabled={saving} className="secondary-button shrink-0 disabled:opacity-60">
        {saving ? <LoaderCircle size={15} className="animate-spin" /> : <Clock3 size={15} />} Save snapshot
      </button>
    </section>
  );
}
