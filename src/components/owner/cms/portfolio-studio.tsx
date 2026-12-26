"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { LoaderCircle, MessageCircle, Sparkles } from "lucide-react";
import { requestJson } from "@/lib/api/client";

type StudioResult = {
  revisionNumber: number;
  design: { title: string; description: string; missingInformation: string[] };
};
type GenerationStatus = {
  job: {
    status: "queued" | "running" | "succeeded" | "failed" | "cancelled";
    currentStage: string;
    safeErrorCode: string | null;
    resultRevisionNumber: number | null;
    design: StudioResult["design"] | null;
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
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [stage, setStage] = useState("queued");
  const idempotencyKeyRef = useRef<string | null>(null);

  useEffect(() => {
    let stopped = false;
    void requestJson<{ job: { id: string; status: string } | null }>("/api/owner/portfolio/generations", { cache: "no-store" }, "Could not restore generation progress.")
      .then(({ job }) => {
        if (!stopped && job) {
          setActiveJobId(job.id);
          setStage(job.status);
          setBusy(true);
        }
      }).catch(() => undefined);
    return () => { stopped = true; };
  }, []);

  useEffect(() => {
    if (!activeJobId) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const poll = async () => {
      try {
        const status = await requestJson<GenerationStatus>(`/api/owner/portfolio/generations/${activeJobId}`, { cache: "no-store" }, "Could not check generation progress.");
        if (stopped) return;
        setStage(status.job.currentStage);
        if (status.job.status === "succeeded") {
          if (status.job.design && status.job.resultRevisionNumber) {
            setResult({ revisionNumber: status.job.resultRevisionNumber, design: status.job.design });
            setHasDesign(true);
            setConversation((items) => [...items, { role: "assistant" as const, content: `Created the website: ${status.job.design?.title}.` }].slice(-10));
            router.refresh();
          }
          setBusy(false);
          setActiveJobId(null);
          return;
        }
        if (status.job.status === "failed" || status.job.status === "cancelled") {
          setError(status.job.status === "cancelled" ? "Generation cancelled." : "MorphFolio could not finish this generation. Your previous website is safe. You can try again.");
          setBusy(false);
          setActiveJobId(null);
          return;
        }
      } catch (cause) {
        if (stopped) return;
        if (cause && typeof cause === "object" && "status" in cause && [401, 403, 404].includes(Number(cause.status))) {
          setError("Your generation is still saved, but this page can no longer read its status. Refresh after signing in again.");
          setBusy(false);
          setActiveJobId(null);
          return;
        }
      }
      timer = setTimeout(() => void poll(), 2_500);
    };
    void poll();
    return () => { stopped = true; if (timer) clearTimeout(timer); };
  }, [activeJobId, router]);

  async function cancelBuild() {
    if (!activeJobId) return;
    try {
      await requestJson(`/api/owner/portfolio/generations/${activeJobId}`, { method: "DELETE", headers: { Accept: "application/json" } }, "Could not cancel this generation.");
      setActiveJobId(null);
      setBusy(false);
      setError("Generation cancelled.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "This generation can no longer be cancelled.");
    }
  }

  async function build() {
    setBusy(true);
    setError("");
    try {
      const userMessage = instruction.trim();
      const next = await requestJson<{ jobId: string; status: string }>("/api/owner/portfolio/studio", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ idempotencyKey: idempotencyKeyRef.current ?? (idempotencyKeyRef.current = crypto.randomUUID()), instruction: userMessage, conversation })
      }, "MorphFolio could not start your portfolio generation.");
      setConversation((items) => (userMessage
        ? [...items, { role: "user" as const, content: userMessage }]
        : items).slice(-10));
      setInstruction("");
      idempotencyKeyRef.current = null;
      setStage(next.status);
      setActiveJobId(next.jobId);
    } catch (cause) {
      if (cause && typeof cause === "object" && "status" in cause && Number(cause.status) > 0) {
        idempotencyKeyRef.current = null;
      }
      setError(cause instanceof Error ? cause.message : "MorphFolio could not start your portfolio generation.");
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
            <div className="flex items-center gap-2">
              {busy && activeJobId && <button type="button" onClick={() => void cancelBuild()} className="secondary-button">Cancel</button>}
              <button type="button" onClick={() => void build()} disabled={busy || (hasDesign && !instruction.trim())} className="primary-button disabled:cursor-wait disabled:opacity-60">
                {busy ? <><LoaderCircle size={15} className="animate-spin" /> Building your website…</> : <><Sparkles size={15} /> {hasDesign ? "Update with AI" : "Build my portfolio"}</>}
              </button>
            </div>
          </div>
        </div>
        {conversation.length > 0 && <div className="mt-4 space-y-2" aria-label="AI design conversation">{conversation.map((message, index) => <div key={index} className={message.role === "user" ? "ml-6 rounded-xl bg-panel p-3 text-sm" : "mr-6 rounded-xl border border-line p-3 text-sm text-muted"}><span className="mb-1 block text-[10px] font-bold uppercase tracking-wider">{message.role === "user" ? "You" : "MorphFolio AI"}</span>{message.content}</div>)}</div>}
        {busy && <p role="status" aria-live="polite" className="mt-4 flex items-center gap-2 text-sm text-muted"><LoaderCircle size={15} className="animate-spin" /> {stage === "queued" || stage === "retry_wait" ? "Your request is queued…" : stage === "design" ? "AI is designing your pages and visual system…" : stage === "finalizing" ? "Validating and saving your new website…" : "AI is planning your website…"} You can leave this page; generation continues in the background.</p>}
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
