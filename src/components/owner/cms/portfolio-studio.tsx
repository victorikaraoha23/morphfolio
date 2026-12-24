"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { LoaderCircle, MessageCircle, Sparkles } from "lucide-react";
import { requestJson } from "@/lib/api/client";

type StudioResult = {
  revisionNumber: number;
  design: {
    theme: string;
    accent: string;
    layout: string;
    heroHeadline: string;
    heroBiography: string;
    missingInformation: string[];
  };
};

export function PortfolioStudio({ projectCount, hasExistingDesign }: { projectCount: number; hasExistingDesign: boolean }) {
  const router = useRouter();
  const [instruction, setInstruction] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<StudioResult | null>(null);
  const [hasDesign, setHasDesign] = useState(hasExistingDesign);

  async function build() {
    setBusy(true);
    setError("");
    try {
      const next = await requestJson<StudioResult>("/api/owner/portfolio/studio", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ instruction: instruction.trim() })
      }, "MorphFolio could not build your portfolio.");
      setResult(next);
      setHasDesign(true);
      setInstruction("");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "MorphFolio could not build your portfolio.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="surface-card overflow-hidden">
      <div className="border-b border-line bg-panel/60 p-5 sm:p-7">
        <div className="flex items-start gap-3">
          <div className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand/10 text-brand"><Sparkles size={20} /></div>
          <div>
            <p className="eyebrow">AI portfolio studio</p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight">Let AI build your portfolio.</h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">MorphFolio uses your profile, approved GitHub projects, skills, experience and education to create the complete presentation: page structure, visual direction, section order and copy. You direct it; you do not have to assemble the site yourself.</p>
          </div>
        </div>
      </div>
      <div className="p-5 sm:p-7">
        <div className="rounded-2xl border border-line bg-background p-4 sm:p-5">
          <label htmlFor="portfolio-studio-instruction" className="flex items-center gap-2 text-sm font-semibold"><MessageCircle size={15} /> Tell the AI what you want</label>
          <textarea id="portfolio-studio-instruction" value={instruction} onChange={(event) => setInstruction(event.target.value)} maxLength={1200} rows={3} className="form-input mt-3 w-full resize-y" placeholder="Leave this blank to build the first version. Or ask for a change, e.g. ‘Make it feel like a premium product designer portfolio, use a darker visual style, and make the projects the focus.’" />
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs leading-5 text-muted">{projectCount} approved {projectCount === 1 ? "project" : "projects"} available. AI will not invent missing achievements or credentials.</p>
            <button type="button" onClick={() => void build()} disabled={busy} className="primary-button disabled:cursor-wait disabled:opacity-60">
              {busy ? <><LoaderCircle size={15} className="animate-spin" /> Building your website…</> : <><Sparkles size={15} /> {hasDesign ? "Apply AI changes" : "Build my portfolio"}</>}
            </button>
          </div>
        </div>
        {busy && <p role="status" aria-live="polite" className="mt-4 flex items-center gap-2 text-sm text-muted"><LoaderCircle size={15} className="animate-spin" /> AI is organizing your content and designing the site. This usually takes a little while. Keep this page open.</p>}
        {error && <p role="alert" className="notice-error mt-4">{error}</p>}
        {result && !busy && <div role="status" className="mt-5 rounded-2xl border border-brand/30 bg-brand/5 p-4 sm:p-5">
          <p className="text-sm font-bold">Your portfolio has been generated.</p>
          <p className="mt-1 text-sm leading-6 text-muted">Revision {result.revisionNumber} · {result.design.theme} visual direction · {result.design.layout} layout · {result.design.accent} accent.</p>
          <h3 className="mt-4 text-lg font-bold">{result.design.heroHeadline}</h3>
          <p className="mt-2 max-w-2xl whitespace-pre-line text-sm leading-6 text-muted">{result.design.heroBiography}</p>
          {result.design.missingInformation.length > 0 && <p className="mt-3 text-xs leading-5 text-muted">To make it stronger later: {result.design.missingInformation.join(" · ")}</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            <Link href="/owner/templates" className="secondary-button">Review your website</Link>
            <Link href="/owner/publishing" className="primary-button">Publish this version →</Link>
          </div>
        </div>}
        <p className="mt-4 text-xs leading-5 text-muted">AI generates a safe, structured website design using MorphFolio’s supported components. It does not execute arbitrary code or overwrite your GitHub source repositories. Changes remain private until you publish.</p>
      </div>
    </section>
  );
}
