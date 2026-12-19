"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Sparkles, Save } from "lucide-react";
import { requestJson } from "@/lib/api/client";

type Profile = {
  displayName: string;
  headline: string | null;
  biography: string | null;
  location: string | null;
  avatarUrl: string | null;
  contactEmail: string | null;
  availability: "open_to_work" | "open_to_collaboration" | "not_available" | null;
};
type Draft = { headline: string; biography: string; usedProjectSlugs: string[]; missingInformation: string[] };
type Audience = "recruiters" | "clients" | "collaborators" | "general";

export function PortfolioGenerator({ initialProfile, defaultDisplayName, projectCount }: {
  initialProfile: Profile | null;
  defaultDisplayName: string;
  projectCount: number;
}) {
  const router = useRouter();
  const [facts, setFacts] = useState("");
  const [audience, setAudience] = useState<Audience>("general");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [headline, setHeadline] = useState(initialProfile?.headline ?? "");
  const [biography, setBiography] = useState(initialProfile?.biography ?? "");
  const [busy, setBusy] = useState<"generate" | "save" | "">("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function generate() {
    setBusy("generate"); setError(""); setNotice(""); setDraft(null);
    try {
      const result = await requestJson<{ draft: Draft }>("/api/owner/portfolio/generate", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ facts, audience })
      }, "Could not generate your portfolio introduction.");
      setDraft(result.draft);
      setHeadline(result.draft.headline);
      setBiography(result.draft.biography);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not generate your portfolio introduction.");
    } finally { setBusy(""); }
  }

  async function save() {
    const displayName = initialProfile?.displayName?.trim() || defaultDisplayName.trim();
    if (!displayName) { setError("Save your display name in the profile editor before applying this draft."); return; }
    setBusy("save"); setError(""); setNotice("");
    try {
      await requestJson("/api/owner/cms/profile", {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName,
          headline: headline.trim() || null,
          biography: biography.trim() || null,
          location: initialProfile?.location ?? null,
          avatarUrl: initialProfile?.avatarUrl ?? null,
          contactEmail: initialProfile?.contactEmail ?? null,
          availability: initialProfile?.availability ?? "not_available"
        })
      }, "Could not save your portfolio profile.");
      setNotice("Profile saved. Create a content revision below to preview it, then publish when ready.");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save your portfolio profile.");
    } finally { setBusy(""); }
  }

  const inputClass = "mt-2 w-full rounded-xl border border-line bg-[var(--surface)] px-3.5 py-3 text-sm outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/15";

  return (
    <section className="surface-card p-5 sm:p-7">
      <div className="flex items-start gap-3">
        <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand"><Sparkles size={18} /></div>
        <div><p className="eyebrow">AI-assisted setup</p><h2 className="mt-1 text-xl font-bold">Draft your introduction</h2>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-muted">Generate a headline and biography from facts you provide and projects already in your portfolio. Review and edit every word before saving. AI will not invent employers, degrees, years of experience or results.</p>
        </div>
      </div>
      {projectCount === 0 ? <p className="mt-5 rounded-xl border border-line bg-panel p-4 text-sm text-muted">Add or approve at least one project first. Approved GitHub projects appear in your portfolio editor automatically.</p> : <>
        <div className="mt-5 grid gap-4 sm:grid-cols-[1fr_220px]">
          <label className="block text-xs font-semibold">Your background and facts
            <textarea value={facts} onChange={(event) => setFacts(event.target.value)} rows={4} maxLength={3000} className={inputClass + " resize-y"} placeholder="Describe your role, the kind of work you do, experience or achievements you want included, and what you want visitors to contact you about. Only include details you can verify." />
            <span className="mt-1 block text-[11px] font-normal text-muted">{facts.length}/3000 characters · Minimum 30</span>
          </label>
          <label className="block text-xs font-semibold">Write for
            <select value={audience} onChange={(event) => setAudience(event.target.value as Audience)} className={inputClass}>
              <option value="general">General audience</option>
              <option value="recruiters">Recruiters</option>
              <option value="clients">Potential clients</option>
              <option value="collaborators">Collaborators</option>
            </select>
            <span className="mt-3 block text-xs font-normal leading-5 text-muted">Your facts and up to 12 portfolio project entries are processed by MorphFolio’s configured AI provider. This request does not save a draft until you choose Save.</span>
          </label>
        </div>
        <button type="button" onClick={() => void generate()} disabled={busy !== "" || facts.trim().length < 30} className="primary-button mt-4 disabled:opacity-50">
          {busy === "generate" ? <LoaderCircle size={15} className="animate-spin" /> : <Sparkles size={15} />} Generate draft
        </button>
      </>}
      {draft ? <div className="mt-6 border-t border-line pt-5">
        <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold">Review your generated introduction</h3><span className="status-pill">Draft only · Not published</span></div>
        <label className="mt-4 block text-xs font-semibold">Headline
          <input value={headline} onChange={(event) => setHeadline(event.target.value)} maxLength={180} className={inputClass} />
        </label>
        <label className="mt-4 block text-xs font-semibold">Biography
          <textarea value={biography} onChange={(event) => setBiography(event.target.value)} rows={6} maxLength={8000} className={inputClass + " resize-y"} />
        </label>
        <p className="mt-3 text-xs text-muted">Based on: {draft.usedProjectSlugs.join(", ")}</p>
        {draft.missingInformation.length ? <div className="mt-3 rounded-xl border border-line bg-panel p-3"><p className="text-xs font-semibold">Information that could improve this draft</p><ul className="mt-2 list-disc space-y-1 pl-4 text-xs leading-5 text-muted">{draft.missingInformation.map((item) => <li key={item}>{item}</li>)}</ul></div> : null}
        <button type="button" onClick={() => void save()} disabled={busy !== "" || !headline.trim() || !biography.trim()} className="primary-button mt-4 disabled:opacity-50">
          {busy === "save" ? <LoaderCircle size={15} className="animate-spin" /> : <Save size={15} />} Save profile draft
        </button>
      </div> : null}
      {error ? <p role="alert" className="notice-error mt-4">{error}</p> : null}
      {notice ? <p role="status" className="notice-success mt-4">{notice}</p> : null}
    </section>
  );
}
