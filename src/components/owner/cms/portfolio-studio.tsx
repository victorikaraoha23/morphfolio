"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { LoaderCircle, MessageCircle, Sparkles } from "lucide-react";
import { requestJson } from "@/lib/api/client";

type StudioResult = {
  revisionNumber: number;
  design: {
    title: string;
    description: string;
    missingInformation: string[];
  };
};

export function PortfolioStudio({ projectCount, hasExistingDesign }: { projectCount: number; hasExistingDesign: boolean }) {
  const router = useRouter();
  const [instruction, setInstruction] = useState("");
  const [conversation, setConversation] = useState<Array<{ role: "user" | "assistant"; content: string }>>([]);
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
        body: JSON.stringify({ instruction: instruction.trim(), conversation })
      }, "MorphFolio could not build your portfolio.");
      setResult(next);
      setHasDesign(true);
      const userMessage = instruction.trim();
      const nextConversation = userMessage
        ? [...conversation, { role: "user" as const, content: userMessage }, { role: "assistant" as const, content: `Updated the website: ${next.design.title}.` }]
        : [...conversation, { role: "assistant" as const, content: `Created the first website: ${next.design.title}.` }];
      setConversation(nextConversation.slice(-10));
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
            <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">MorphFolio turns your brief and professional information into an original website. Describe the work you do and the experience you want visitors to have. GitHub and project details can be added later. The AI chooses the layout, visual direction, content presentation, responsive behavior and motion—there are no preset templates or fixed layouts.</p>
          </div>
        </div>
      </div>
      <div className="p-5 sm:p-7">
        <div className="rounded-2xl border border-line bg-background p-4 sm:p-5">
          <label htmlFor="portfolio-studio-instruction" className="flex items-center gap-2 text-sm font-semibold"><MessageCircle size={15} /> Tell the AI what you want</label>
          <textarea id="portfolio-studio-instruction" value={instruction} onChange={(event) => setInstruction(event.target.value)} maxLength={6000} rows={6} className="form-input mt-3 w-full resize-y" placeholder={hasDesign ? "Describe what you want changed: move projects above experience, create a new visual direction, add motion graphics, or redesign the navigation." : "Describe the website you imagine: your preferred colors, typography, layout, header, project presentation, imagery, interactions, motion and overall feeling. You can be as detailed as you like."} />
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs leading-5 text-muted">{projectCount} approved {projectCount === 1 ? "project" : "projects"} available. You can start without GitHub projects; AI will never invent missing achievements or credentials.</p>
            <button type="button" onClick={() => void build()} disabled={busy || (hasDesign && !instruction.trim())} className="primary-button disabled:cursor-wait disabled:opacity-60">
              {busy ? <><LoaderCircle size={15} className="animate-spin" /> Building your website…</> : <><Sparkles size={15} /> {hasDesign ? "Update with AI" : "Build my portfolio"}</>}
            </button>
          </div>
        </div>
        {conversation.length > 0 && <div className="mt-4 space-y-2" aria-label="AI design conversation">{conversation.map((message, index) => <div key={index} className={message.role === "user" ? "ml-6 rounded-xl bg-panel p-3 text-sm" : "mr-6 rounded-xl border border-line p-3 text-sm text-muted"}><span className="mb-1 block text-[10px] font-bold uppercase tracking-wider">{message.role === "user" ? "You" : "MorphFolio AI"}</span>{message.content}</div>)}</div>}
        {busy && <p role="status" aria-live="polite" className="mt-4 flex items-center gap-2 text-sm text-muted"><LoaderCircle size={15} className="animate-spin" /> AI is organizing your content and designing the site. This usually takes a little while. Keep this page open.</p>}
        {error && <p role="alert" className="notice-error mt-4">{error}</p>}
        {result && !busy && <div role="status" className="mt-5 rounded-2xl border border-brand/30 bg-brand/5 p-4 sm:p-5">
          <p className="text-sm font-bold">Your portfolio has been generated.</p>
          <p className="mt-1 text-sm leading-6 text-muted">Revision {result.revisionNumber} · Original AI-designed website</p>
          <h3 className="mt-4 text-lg font-bold">{result.design.title}</h3>
          <p className="mt-2 max-w-2xl whitespace-pre-line text-sm leading-6 text-muted">{result.design.description}</p>
          {result.design.missingInformation.length > 0 && <p className="mt-3 text-xs leading-5 text-muted">To make it stronger later: {result.design.missingInformation.join(" · ")}</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            <Link href="/owner/templates" className="secondary-button">Review your website</Link>
            <Link href="/owner/publishing" className="primary-button">Publish this version →</Link>
          </div>
        </div>}
        <p className="mt-4 text-xs leading-5 text-muted">AI creates an original website from your instructions and verified information. Generated changes remain private until you explicitly publish.</p>
      </div>
    </section>
  );
}
