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

  const stages = [
    { id: "planning", label: "Understanding your brief" },
    { id: "design", label: "Designing the website" },
    { id: "finalizing", label: "Preparing your preview" }
  ];
  const activeStageIndex = stage === "design" ? 1 : stage === "finalizing" ? 2 : 0;

  return (
    <section className="studio-panel">
      <header className="studio-intro">
        <div className="studio-title-mark"><Sparkles size={21} strokeWidth={1.7} aria-hidden="true" /></div>
        <div className="studio-intro-copy">
          <div className="studio-overline"><span>PORTFOLIO STUDIO</span><span className="studio-private-tag"><i /> Private draft</span></div>
          <h2>Give your work a place to stand out.</h2>
          <p>Describe the experience you want people to have. MorphFolio creates an original website around your work—not a template—and you can reshape it as often as you need.</p>
        </div>
      </header>

      <div className="studio-workspace-grid">
        <div className="studio-main-column">
          <div className="studio-prompt-card">
            <div className="studio-prompt-heading">
              <label htmlFor="portfolio-studio-instruction"><MessageCircle size={15} aria-hidden="true" /> Your creative direction</label>
              <span>{instruction.length.toLocaleString()} / 6,000</span>
            </div>
            <textarea id="portfolio-studio-instruction" value={instruction} onChange={(event) => setInstruction(event.target.value)} maxLength={6000} rows={7} className="studio-prompt-input" placeholder={hasDesign ? "Tell MorphFolio what to change: rethink the visual direction, move projects above experience, make the hero more expressive, or introduce subtle motion." : "I’m a [your role] working on [your kind of work]. I want a portfolio that feels [describe the mood]. Feature [important projects or experience], with [visual ideas, colors, typography, or interactions]…"} />
            <div className="studio-prompt-bottom">
              <p>{projectCount} approved {projectCount === 1 ? "project" : "projects"} available. You can begin without GitHub; missing facts will never be invented.</p>
              <div className="studio-prompt-actions">
                {busy && activeJobId ? <button type="button" onClick={() => void cancelBuild()} className="secondary-button">Cancel</button> : null}
                <button type="button" onClick={() => void build()} disabled={busy || (hasDesign && !instruction.trim())} className="primary-button studio-generate-button disabled:cursor-wait disabled:opacity-60">
                  {busy ? <><LoaderCircle size={15} className="animate-spin" /> Working…</> : <><Sparkles size={15} /> {hasDesign ? "Refine website" : "Create my website"}</>}
                </button>
              </div>
            </div>
          </div>

          {conversation.length > 0 ? <div className="studio-conversation" aria-label="AI design conversation">
            <p className="studio-section-caption">RECENT DIRECTION</p>
            {conversation.map((message, index) => <div key={index} className={`studio-message ${message.role === "user" ? "is-user" : "is-assistant"}`}>
              <span>{message.role === "user" ? "YOUR REQUEST" : "MORPHFOLIO"}</span><p>{message.content}</p>
            </div>)}
          </div> : null}

          {busy ? <div className="studio-progress-card" role="status" aria-live="polite">
            <div className="studio-progress-heading"><span className="studio-progress-spinner"><LoaderCircle size={17} className="animate-spin" /></span><div><strong>Your website is taking shape</strong><small>You can leave this page. Work continues in the background.</small></div></div>
            <ol className="studio-stage-list">{stages.map((item, index) => <li key={item.id} className={index < activeStageIndex ? "is-complete" : index === activeStageIndex ? "is-current" : ""}><i />{item.label}</li>)}</ol>
          </div> : null}
          {error ? <p role="alert" className="notice-error mt-4">{error}</p> : null}
          {result && !busy ? <div role="status" className="studio-result-card">
            <div className="studio-result-kicker"><span className="studio-result-check">✓</span> WEBSITE CREATED <span>REVISION {result.revisionNumber}</span></div>
            <h3>{result.design.title}</h3>
            <p>{result.design.description}</p>
            {result.design.missingInformation.length > 0 ? <div className="studio-missing-info"><strong>Could be stronger with</strong><span>{result.design.missingInformation.join(" · ")}</span></div> : null}
            <div className="studio-result-actions"><Link href="/owner/templates" className="secondary-button">Review website</Link><Link href="/owner/publishing" className="primary-button">Publish website <span aria-hidden="true">→</span></Link></div>
          </div> : null}
          <p className="studio-privacy-note">Your website stays private until you explicitly publish it. Every successful generation is saved as a revision.</p>
        </div>

        <aside className="studio-side-column">
          <div className="studio-side-block">
            <p className="studio-section-caption">HOW IT WORKS</p>
            <ol className="studio-how-list">
              <li><span>01</span><div><strong>Start with a brief</strong><p>Write naturally. Add detail now or later.</p></div></li>
              <li><span>02</span><div><strong>Make it yours</strong><p>Ask for visual, structural, and content changes.</p></div></li>
              <li><span>03</span><div><strong>Publish when ready</strong><p>Review the actual site before it goes live.</p></div></li>
            </ol>
          </div>
          <div className="studio-side-note">
            <span className="studio-note-icon"><span aria-hidden="true">✳</span></span>
            <strong>Your facts stay yours.</strong>
            <p>MorphFolio uses your information and approved sources. It does not invent employers, credentials, achievements, or results.</p>
          </div>
          <div className="studio-side-footer"><span className="studio-side-dot" /> AI-generated · Human-approved</div>
        </aside>
      </div>
    </section>
  );
}
