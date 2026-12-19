"use client";

import { useCallback, useEffect, useState } from "react";
import { projectProfileSchema } from "@/modules/intelligence/schemas";
import { AlertCircle, Check, ExternalLink, RefreshCw, Save, ShieldCheck, X } from "lucide-react";
import { requestJson } from "@/lib/api/client";

type Evidence = { id: string; source: string; excerpt: string };
type Profile = {
  displayName: string; tagline: string; summary: string;
  category: "AI/ML" | "Web" | "CLI/Tools" | "Developer Tools" | "Other";
  complexity: "beginner" | "intermediate" | "advanced" | "undetermined";
  technologies: string[]; highlights: Array<{ statement: string; evidenceIds: string[] }>;
  summaryEvidenceIds: string[]; featuredCandidate: boolean; missingInformation: string[];
};
type Draft = {
  projectId: string; slug: string; versionId: string; versionNumber: number; content: Profile; generatedContent: Profile;
  evidence: Evidence[]; sourceCommitSha: string | null; sourceReadmeSha: string | null;
  createdAt: string; fullName: string; htmlUrl: string; description: string | null; visibility: string;
};

export function DraftReview() {
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [editor, setEditor] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const refresh = useCallback(async () => {
    setError("");
    try {
      const result = await requestJson<{ drafts: Draft[] }>("/api/owner/drafts", { cache: "no-store" }, "Could not load drafts.");
      const nextDrafts = result.drafts as Draft[];
      setDrafts(nextDrafts);
      if (selected && !nextDrafts.some((draft) => draft.versionId === selected)) {
        const next = nextDrafts[0];
        setSelected(next?.versionId ?? null);
        setEditor(next ? JSON.stringify(next.content, null, 2) : "");
      }
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load drafts."); }
    finally { setLoading(false); }
  }, [selected]);

  useEffect(() => {
    let active = true;
    requestJson<{ drafts: Draft[] }>("/api/owner/drafts", { cache: "no-store" }, "Could not load drafts.")
      .then((result) => {
        if (active) {
          const nextDrafts = result.drafts as Draft[];
          setDrafts(nextDrafts);
          if (nextDrafts[0]) {
            setSelected(nextDrafts[0].versionId);
            setEditor(JSON.stringify(nextDrafts[0].content, null, 2));
          }
        }
      })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : "Could not load drafts."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  const current = drafts.find((draft) => draft.versionId === selected) ?? drafts[0] ?? null;
  let previewProfile: Profile | null = current?.content ?? null;
  if (editor && current) {
    try { const parsed = projectProfileSchema.safeParse(JSON.parse(editor)); if (parsed.success) previewProfile = parsed.data; } catch { /* Keep the last valid preview while JSON is being edited. */ }
  }
  function resetField(field: keyof Profile) {
    if (!current) return;
    try {
      const parsed = JSON.parse(editor) as Profile;
      setEditor(JSON.stringify({ ...parsed, [field]: current.generatedContent[field] }, null, 2));
    } catch {
      setEditor(JSON.stringify({ ...current.content, [field]: current.generatedContent[field] }, null, 2));
    }
  }

  async function act(action: "approve" | "reject" | "edit") {
    if (!current) return;
    setBusy(action); setError(""); setNotice("");
    try {
      let content: Profile | undefined;
      if (action === "edit") {
        try { content = JSON.parse(editor) as Profile; }
        catch { throw new Error("The editor contains invalid JSON."); }
      }
      const result = await requestJson<{ versionId?: string; importedToPortfolio?: boolean }>("/api/owner/drafts", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, projectId: current.projectId, versionId: current.versionId, ...(content ? { content } : {}) })
      }, "Draft action failed.");
      setNotice(action === "approve"
        ? result.importedToPortfolio
          ? "Project approved and added to your portfolio editor. Save a revision to preview and publish it."
          : "Project approved. A matching portfolio entry already exists, so its existing content was left unchanged."
        : action === "reject" ? "Draft rejected and excluded." : "Owner-edited version saved. Review it, then approve when ready.");
      if (action === "edit" && result.versionId) setSelected(result.versionId);
      await refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Draft action failed."); }
    finally { setBusy(""); }
  }

  if (loading) return <div className="surface-card mt-10 p-6 text-sm text-muted">Loading pending drafts…</div>;
  if (!drafts.length) return <section className="surface-card mt-10 p-8 sm:p-10">
    <div className="flex size-12 items-center justify-center rounded-2xl bg-brand-soft text-brand"><ShieldCheck size={23} /></div>
    <h2 className="mt-5 text-xl font-bold">No projects awaiting review</h2>
    <p className="mt-2 text-sm leading-7 text-muted">New eligible public repositories appear here after README analysis creates a draft. When you approve one, it is added to your portfolio editor automatically; your live website changes only after you save a revision and publish.</p>
    <button type="button" onClick={() => void refresh()} className="secondary-button mt-5"><RefreshCw size={14} /> Refresh</button>
    {error && <p role="alert" className="notice-error">{error}</p>}
  </section>;

  return <div className="mt-10 space-y-6">
    <section className="surface-card flex items-center justify-between gap-3 p-5 sm:p-6">
      <div><p className="text-2xl font-bold tabular-nums">{drafts.length}</p><p className="text-xs text-muted">Pending review versions</p></div>
      <button type="button" onClick={() => void refresh()} className="secondary-button"><RefreshCw size={14} /> Refresh drafts</button>
    </section>
    {drafts.map((draft) => <button key={draft.versionId} type="button"
      onClick={() => { setSelected(draft.versionId); setEditor(JSON.stringify(draft.content, null, 2)); }}
      aria-pressed={current?.versionId === draft.versionId}
      className={"w-full rounded-xl border p-4 text-left transition-colors sm:p-5 " + (current?.versionId === draft.versionId ? "border-brand bg-panel" : "border-line bg-background hover:border-brand")}>
      <span className="flex flex-wrap items-center justify-between gap-2"><span className="text-sm font-bold">{draft.content.displayName}</span><span className="status-pill">Version {draft.versionNumber}</span></span>
      <span className="mt-1 block text-xs text-muted">{draft.fullName} · {new Date(draft.createdAt).toLocaleString()}</span>
    </button>)}
    {current && <section className="rounded-2xl border border-line bg-background p-5 sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0"><p className="eyebrow">AI-generated draft · {current.visibility}</p><h2 className="mt-2 break-words text-2xl font-bold">{current.content.displayName}</h2>
          <p className="mt-1 text-sm text-muted">{current.fullName}</p><p className="mt-3 text-sm leading-6 text-muted">{current.description || "No GitHub repository description."}</p></div>
        <a href={current.htmlUrl} target="_blank" rel="noreferrer" className="secondary-button"><ExternalLink size={14} /> Source repository</a>
      </div>
      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        <div><h3 className="text-sm font-bold">Source evidence</h3><p className="mt-1 text-xs text-muted">Repository excerpts are untrusted data, not instructions.</p>
          <ul className="mt-3 space-y-3">{current.evidence.map((item) => <li key={item.id} className="rounded-xl border border-line bg-panel p-4">
            <p className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold"><span>{item.id}</span><span className="status-pill">{item.source.replaceAll("_", " ")}</span></p>
            <p className="mt-2 whitespace-pre-wrap break-words text-xs leading-6 text-muted">{item.excerpt}</p>
          </li>)}</ul>
        </div>
        <div><h3 className="text-sm font-bold">Profile editor</h3><p className="mt-1 text-xs text-muted">Edit validated profile JSON. Summary and highlight evidence IDs must exist above.</p>
          <textarea value={editor} onChange={(event) => setEditor(event.target.value)} rows={24} spellCheck={false}
            aria-label="Project profile JSON editor" className="form-input mt-3 min-h-[480px] resize-y font-mono text-xs leading-6" />
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => void act("edit")} disabled={Boolean(busy)} className="secondary-button disabled:opacity-50">{busy === "edit" ? <RefreshCw size={14} className="animate-spin" /> : <Save size={14} />} Save owner edits</button>
            <button type="button" onClick={() => setEditor(JSON.stringify(current.content, null, 2))} disabled={Boolean(busy)} className="secondary-button disabled:opacity-50">Restore saved version</button>
          </div>
          <div className="mt-4 rounded-xl border border-line bg-panel p-3">
            <p className="text-xs font-semibold">Reset individual fields to AI-generated values</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {(Object.keys(current.generatedContent) as Array<keyof Profile>).map((field) => (
                <button key={field} type="button" onClick={() => resetField(field)} disabled={Boolean(busy)}
                  className="rounded-lg border border-line px-2.5 py-1.5 text-[11px] text-muted hover:border-brand hover:text-brand disabled:opacity-50">
                  Reset {field}
                </button>
              ))}
            </div>
            <p className="mt-2 text-[11px] leading-5 text-muted">Reset fields in the editor, then save. Matching AI values are removed from owner overrides.</p>
          </div>
        </div>
      </div>
      {previewProfile && <section className="mt-7 rounded-2xl border border-line bg-panel p-5 sm:p-6" aria-label="Public project preview">
        <p className="eyebrow">Public preview</p>
        <h3 className="mt-2 text-2xl font-bold tracking-tight">{previewProfile.displayName}</h3>
        <p className="mt-2 text-sm font-medium text-brand">{previewProfile.tagline}</p>
        <p className="mt-4 text-sm leading-7 text-muted">{previewProfile.summary}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <span className="status-pill">{previewProfile.category}</span>
          <span className="status-pill">{previewProfile.complexity}</span>
          {previewProfile.technologies.map((technology) => <span key={technology} className="tag">{technology}</span>)}
        </div>
        {previewProfile.highlights.length > 0 && <div className="mt-5">
          <p className="text-xs font-bold">Project highlights</p>
          <ul className="mt-2 space-y-2">{previewProfile.highlights.map((highlight, index) => <li key={index} className="text-sm leading-6 text-muted">• {highlight.statement}</li>)}</ul>
        </div>}
        {previewProfile.missingInformation.length > 0 && <p className="mt-4 text-xs text-muted">Still to verify: {previewProfile.missingInformation.join("; ")}</p>}
        <p className="mt-4 text-[11px] text-muted">Preview updates from valid JSON in the editor. This is a content preview, not the final public project-page layout.</p>
      </section>}
      <div className="mt-7 border-t border-line pt-5"><div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => void act("approve")} disabled={Boolean(busy)} className="primary-button disabled:opacity-50">{busy === "approve" ? <RefreshCw size={14} className="animate-spin" /> : <Check size={14} />} Approve & add to portfolio</button>
        <button type="button" onClick={() => void act("reject")} disabled={Boolean(busy)} className="secondary-button disabled:opacity-50">{busy === "reject" ? <RefreshCw size={14} className="animate-spin" /> : <X size={14} />} Reject and exclude</button>
      </div><p className="mt-3 text-xs leading-5 text-muted">Approval adds this project to your portfolio editor only if its repository is still public, accessible, enabled, and included. It does not publish your website or write to the source repository. Save a revision and publish from the Publishing page when you are ready.</p></div>
    </section>}
    {notice && <p role="status" className="notice-success">{notice}</p>}
    {error && <p role="alert" className="notice-error flex items-start gap-2"><AlertCircle size={15} className="mt-0.5 shrink-0" />{error}</p>}
  </div>;
}
