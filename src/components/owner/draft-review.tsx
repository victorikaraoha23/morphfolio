"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertCircle, Check, ExternalLink, RefreshCw, ShieldCheck, X } from "lucide-react";
import { requestJson } from "@/lib/api/client";

type Profile = {
  displayName: string;
  tagline: string;
  summary: string;
  category: "AI/ML" | "Web" | "CLI/Tools" | "Developer Tools" | "Other";
  complexity: "beginner" | "intermediate" | "advanced" | "undetermined";
  technologies: string[];
  highlights: Array<{ statement: string; evidenceIds: string[] }>;
  summaryEvidenceIds: string[];
  featuredCandidate: boolean;
  missingInformation: string[];
};
type Draft = {
  projectId: string; slug: string; versionId: string; versionNumber: number;
  reviewType: "first_publish" | "update";
  content: Profile; generatedContent: Profile; evidence: Array<{ id: string; source: string; excerpt: string }>;
  sourceCommitSha: string | null; sourceReadmeSha: string | null; createdAt: string;
  fullName: string; htmlUrl: string; description: string | null; visibility: string;
};

export function DraftReview() {
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [summary, setSummary] = useState("");
  const [technologies, setTechnologies] = useState("");
    const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const current = drafts.find((draft) => draft.versionId === selected) ?? drafts[0] ?? null;

  const load = useCallback(async (preferredVersionId = selected) => {
    setError("");
    try {
      const result = await requestJson<{ drafts: Draft[] }>("/api/owner/drafts", { cache: "no-store" }, "Could not load projects.");
      setDrafts(result.drafts);
      const next = result.drafts.find((draft) => draft.versionId === preferredVersionId) ?? result.drafts[0] ?? null;
      setSelected(next?.versionId ?? null);
      setSummary(next?.content.summary ?? "");
      setTechnologies(next?.content.technologies.join(", ") ?? "");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load projects.");
    } finally { setLoading(false); }
  }, [selected]);

  useEffect(() => {
    let active = true;
    requestJson<{ drafts: Draft[] }>("/api/owner/drafts", { cache: "no-store" }, "Could not load projects.")
      .then((result) => {
        if (!active) return;
        setDrafts(result.drafts);
        const next = result.drafts[0] ?? null;
        setSelected(next?.versionId ?? null);
        setSummary(next?.content.summary ?? "");
        setTechnologies(next?.content.technologies.join(", ") ?? "");
      })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : "Could not load projects."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  function choose(draft: Draft) {
    setSelected(draft.versionId);
    setSummary(draft.content.summary);
    setTechnologies(draft.content.technologies.join(", "));
    setError("");
    setNotice("");
  }

  async function act(action: "approve" | "reject" | "edit" | "publish_update" | "discard_update") {
    if (!current) return;
    setBusy(action); setError(""); setNotice("");
    try {
      const content = action === "edit" ? {
        ...current.content,
        summary: summary.trim(),
        technologies: technologies.split(",").map((item) => item.trim()).filter(Boolean).slice(0, 12)
      } : undefined;
      if (action === "edit" && !summary.trim()) throw new Error("Add a short description before saving.");
      const result = await requestJson<{ versionId?: string; importedToPortfolio?: boolean }>("/api/owner/drafts", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, projectId: current.projectId, versionId: current.versionId, ...(content ? { content } : {}) })
      }, "Could not update this project.");
      setNotice(action === "approve"
        ? result.importedToPortfolio ? "Project added to your portfolio." : "Project approved. Your existing portfolio entry was kept."
        : action === "reject" ? "Project removed from your suggestions."
        : action === "publish_update" ? "The reviewed project update is now published."
        : action === "discard_update" ? "The update was discarded. Your current published version is unchanged."
        : "Project details saved.");
      await load(action === "edit" ? result.versionId ?? selected : selected);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update this project.");
    } finally { setBusy(""); }
  }

  if (loading) return <div className="surface-card mt-8 p-6 text-sm text-muted">Finding your projects…</div>;
  if (!drafts.length) return <section className="surface-card mt-8 p-8 sm:p-10">
    <div className="flex size-12 items-center justify-center rounded-2xl bg-brand-soft text-brand"><ShieldCheck size={23} /></div>
    <h2 className="mt-5 text-xl font-bold">Your projects are up to date</h2>
    <p className="mt-2 max-w-xl text-sm leading-7 text-muted">When MorphFolio finds a project on GitHub, it will prepare a short description here. You can edit it before adding it to your portfolio.</p>
    <button type="button" onClick={() => void load()} className="secondary-button mt-5"><RefreshCw size={14} /> Check again</button>
    {error && <p role="alert" className="notice-error mt-4">{error}</p>}
  </section>;

  return <div className="mt-8 grid gap-5 lg:grid-cols-[280px_1fr]">
    <aside className="surface-card h-fit p-4">
      <div className="flex items-center justify-between gap-2 px-2"><h2 className="text-sm font-bold">Waiting for review</h2><span className="status-pill">{drafts.length}</span></div>
      <p className="mt-1 px-2 text-xs leading-5 text-muted">Choose a project to review its description.</p>
      <ul className="mt-3 space-y-1">
        {drafts.map((draft) => <li key={draft.versionId}>
          <button type="button" onClick={() => choose(draft)} aria-pressed={current?.versionId === draft.versionId}
            className={"w-full rounded-xl p-3 text-left " + (current?.versionId === draft.versionId ? "bg-brand/10" : "hover:bg-panel")}>
            <span className="block text-sm font-semibold">{draft.content.displayName}</span>
            <span className="mt-1 block break-all text-xs text-muted">{draft.fullName}</span>
            <span className="mt-2 inline-flex rounded-full border border-line px-2 py-0.5 text-[10px] font-semibold text-muted">{draft.reviewType === "update" ? "Suggested update" : "New project"}</span>
          </button>
        </li>)}
      </ul>
      <button type="button" onClick={() => void load()} className="secondary-button mt-4 w-full"><RefreshCw size={14} /> Refresh</button>
    </aside>

    {current && <section className="surface-card p-5 sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><p className="eyebrow">{current.reviewType === "update" ? "Review a project update" : "Check this project"}</p><h2 className="mt-2 text-2xl font-bold">{current.content.displayName}</h2>
          <p className="mt-1 text-sm text-muted">{current.description || "GitHub has not provided a project description yet."}</p></div>
        <a href={current.htmlUrl} target="_blank" rel="noreferrer" className="secondary-button"><ExternalLink size={14} /> View project</a>
      </div>
      <div className="mt-6 space-y-5">
        <label className="block text-sm font-semibold">What should visitors know about this project?
          <textarea value={summary} onChange={(event) => setSummary(event.target.value)} rows={4} maxLength={500}
            className="form-input mt-2 w-full resize-y" placeholder="In a few sentences, explain what it does and who it helps." />
          <span className="mt-1 block text-xs font-normal text-muted">A short, clear summary is all most visitors need.</span>
        </label>
        <label className="block text-sm font-semibold">Technologies <span className="font-normal text-muted">(optional)</span>
          <input value={technologies} onChange={(event) => setTechnologies(event.target.value)} className="form-input mt-2 w-full"
            placeholder="e.g. Next.js, Python, PostgreSQL" />
        </label>
        {current.content.missingInformation.length > 0 && <div className="rounded-xl border border-line bg-panel p-4">
          <p className="text-sm font-semibold">A little more information would help</p>
          <p className="mt-1 text-sm leading-6 text-muted">{current.content.missingInformation.join(" ")}</p>
        </div>}
        {current.evidence.length > 0 && <details className="rounded-xl border border-line bg-panel p-4">
          <summary className="cursor-pointer text-sm font-semibold">What this description is based on ({current.evidence.length} sources)</summary>
          <p className="mt-2 text-xs leading-5 text-muted">MorphFolio uses available GitHub information to prepare this draft. Check these excerpts if you want to verify a claim.</p>
          <ul className="mt-3 space-y-3">
            {current.evidence.map((item) => <li key={item.id} className="rounded-lg border border-line bg-background p-3">
              <p className="text-xs font-semibold">{item.source.replaceAll("_", " ")}</p>
              <p className="mt-1 whitespace-pre-wrap break-words text-xs leading-5 text-muted">{item.excerpt}</p>
            </li>)}
          </ul>
        </details>}
      </div>
      <div className="mt-7 flex flex-wrap gap-2 border-t border-line pt-5">
        <button type="button" onClick={() => void act("edit")} disabled={Boolean(busy)} className="secondary-button disabled:opacity-50">
          {busy === "edit" ? <RefreshCw size={14} className="animate-spin" /> : null} Save changes
        </button>
        {current.reviewType === "update" ? <>
          <button type="button" onClick={() => void act("publish_update")} disabled={Boolean(busy)} className="primary-button disabled:opacity-50">
            {busy === "publish_update" ? <RefreshCw size={14} className="animate-spin" /> : <Check size={14} />} Publish update
          </button>
          <button type="button" onClick={() => void act("discard_update")} disabled={Boolean(busy)} className="secondary-button disabled:opacity-50">
            {busy === "discard_update" ? <RefreshCw size={14} className="animate-spin" /> : <X size={14} />} Keep current version
          </button>
        </> : <>
          <button type="button" onClick={() => void act("approve")} disabled={Boolean(busy)} className="primary-button disabled:opacity-50">
            {busy === "approve" ? <RefreshCw size={14} className="animate-spin" /> : <Check size={14} />} Add to portfolio
          </button>
          <button type="button" onClick={() => void act("reject")} disabled={Boolean(busy)} className="secondary-button disabled:opacity-50">
            {busy === "reject" ? <RefreshCw size={14} className="animate-spin" /> : <X size={14} />} Skip
          </button>
        </>}
      </div>
      <p className="mt-3 text-xs leading-5 text-muted">{current.reviewType === "update" ? "Your current published version stays live unless you choose Publish update. Your GitHub repository is never changed." : "Nothing is published until you choose Add to portfolio and then Publish. Your GitHub repository is never changed."}</p>
    </section>}
    {notice && <p role="status" className="notice-success lg:col-span-2">{notice}</p>}
    {error && <p role="alert" className="notice-error flex items-start gap-2 lg:col-span-2"><AlertCircle size={15} className="mt-0.5 shrink-0" />{error}</p>}
  </div>;
}
