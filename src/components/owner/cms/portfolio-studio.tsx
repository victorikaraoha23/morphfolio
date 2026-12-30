"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowUpRight, Check, Eye, LoaderCircle, LockKeyhole, MessageCircle,
  Monitor, PanelRightClose, PanelRightOpen, Send, ShieldCheck, Sparkles, WandSparkles, X
} from "lucide-react";
import { requestJson } from "@/lib/api/client";
import { TemplatePreview } from "@/components/owner/templates/template-preview";

type PreviewPage = { slug: string; title: string; html: string };
type VisualQuality = {
  status: "passed" | "failed";
  visual: {
    status: "passed" | "needs_repair" | "unavailable";
    score?: number;
    scores?: { artDirection: number; visualHierarchy: number; typography: number; responsiveDesign: number; contentPresentation: number; accessibility: number };
    summary?: string;
    findings?: Array<{ severity: "critical" | "major" | "minor"; page: string; issue: string; correction: string }>;
  } | null;
};
type StudioResult = {
  revisionNumber: number;
  design: { title: string; description: string; missingInformation: string[] };
  quality?: VisualQuality | null;
};
type GenerationStatus = {
  job: {
    status: "queued" | "running" | "succeeded" | "failed" | "cancelled";
    currentStage: string;
    safeErrorCode: string | null;
    resultRevisionNumber: number | null;
    design: StudioResult["design"] | null;
    quality?: VisualQuality | null;
  };
};

const suggestedDirections = [
  "Make it feel more editorial and typography-led",
  "Put my strongest projects before everything else",
  "Give the site a bolder, more expressive visual identity"
];

const generationStages = [
  { id: "planning", label: "Understanding your brief" },
  { id: "authoring", label: "Designing your pages" },
  { id: "stylesheet", label: "Styling your pages" },
  { id: "visual_review", label: "Viewing and refining the design" },
  { id: "finalizing", label: "Saving your preview" }
];

function getStageIndex(stage: string) {
  if (stage === "authoring") return 1;
  if (stage === "stylesheet") return 2;
  if (stage === "visual_review" || stage === "visual_repair" || stage === "quality_repair") return 3;
  if (stage === "finalizing") return 4;
  return 0;
}

export function PortfolioStudio({
  projectCount,
  hasExistingDesign,
  previewPages,
  revisionNumber
}: {
  projectCount: number;
  hasExistingDesign: boolean;
  previewPages: PreviewPage[];
  revisionNumber: number;
}) {
  const router = useRouter();
  const [instruction, setInstruction] = useState("");
  const [conversation, setConversation] = useState<Array<{ role: "user" | "assistant"; content: string }>>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<StudioResult | null>(null);
  const [hasGeneratedDesign, setHasGeneratedDesign] = useState(false);
  const hasDesign = hasExistingDesign || hasGeneratedDesign;
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [aiPanelOpen, setAiPanelOpen] = useState(true);
  const [stage, setStage] = useState("queued");
  const idempotencyKeyRef = useRef<string | null>(null);

  useEffect(() => {
    let stopped = false;
    void requestJson<{ job: { id: string; status: string } | null }>(
      "/api/owner/portfolio/generations",
      { cache: "no-store" },
      "Could not restore generation progress."
    ).then(({ job }) => {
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
        const status = await requestJson<GenerationStatus>(
          "/api/owner/portfolio/generations/" + activeJobId,
          { cache: "no-store" },
          "Could not check generation progress."
        );
        if (stopped) return;
        setStage(status.job.currentStage);
        if (status.job.status === "succeeded") {
          if (status.job.design && status.job.resultRevisionNumber) {
            setResult({ revisionNumber: status.job.resultRevisionNumber, design: status.job.design, quality: status.job.quality });
            setHasGeneratedDesign(true);
            setConversation((items) => [
              ...items,
              { role: "assistant" as const, content: "Created the website: " + status.job.design?.title + "." }
            ].slice(-10));
            router.refresh();
          }
          setBusy(false);
          setActiveJobId(null);
          return;
        }
        if (status.job.status === "failed" || status.job.status === "cancelled") {
          const code = status.job.safeErrorCode ?? "repository_analysis_failed";
          const failureMessages: Record<string, string> = {
            ai_provider_timeout: "The AI service took too long to respond. Your previous website is unchanged. Retry in a moment.",
            ai_provider_unavailable: "The AI service is temporarily unavailable. Your previous website is unchanged. Try again shortly.",
            ai_provider_rate_limited: "The AI service is receiving too many requests. Your previous website is unchanged. Wait a moment and retry.",
            ai_provider_auth_failed: "MorphFolio could not authenticate with the AI service. Your previous website is unchanged. Check the AI Gateway connection.",
            ai_provider_access_denied: "Vercel AI Gateway denied access to the selected model. Your previous website is unchanged. Check model access for the Vercel team connected to MorphFolio.",
            ai_model_not_found: "The configured AI model is unavailable. Your previous website is unchanged. Contact support.",
            ai_provider_request_failed: "The AI service returned an unexpected response. Your previous website is unchanged. Retry once; if it repeats, contact support.",
            ai_invalid_structured_output: "The AI response was incomplete or did not match the website format. Your previous website is unchanged. Retry with a shorter brief.",
            repository_analysis_failed: "The AI generation stage failed unexpectedly. Your previous website is unchanged. Retry once; if it repeats, contact support.",
            repository_analysis_input_invalid: "Some portfolio information could not be prepared for generation. Check your profile and project details, then retry."
          };
          setError(status.job.status === "cancelled"
            ? "Generation cancelled. Your previous website is unchanged."
            : failureMessages[code] ?? "Website generation failed (" + code + "). Your previous website is unchanged. Retry once or contact support if it repeats.");
          setBusy(false);
          setActiveJobId(null);
          return;
        }
      } catch (cause) {
        if (stopped) return;
        if (cause && typeof cause === "object" && "status" in cause && [401, 403, 404].includes(Number(cause.status))) {
          setError("Your generation is saved, but this page can no longer read its status. Refresh after signing in again.");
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
      await requestJson(
        "/api/owner/portfolio/generations/" + activeJobId,
        { method: "DELETE", headers: { Accept: "application/json" } },
        "Could not cancel this generation."
      );
      setActiveJobId(null);
      setBusy(false);
      setError("Generation cancelled. Your previous website is unchanged.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "This generation can no longer be cancelled.");
    }
  }

  async function build() {
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const userMessage = instruction.trim();
      const next = await requestJson<{ jobId: string; status: string }>(
        "/api/owner/portfolio/studio",
        {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({
            idempotencyKey: idempotencyKeyRef.current ?? (idempotencyKeyRef.current = crypto.randomUUID()),
            instruction: userMessage,
            conversation
          })
        },
        "MorphFolio could not start your portfolio generation."
      );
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

  const activeStageIndex = getStageIndex(stage);
  const hasPreview = previewPages.length > 0;

  return (
    <section className="studio-experience">
      <header className="studio-page-heading">
        <div>
          <div className="studio-heading-meta">
            <span className="studio-kicker">MORPHFOLIO STUDIO</span>
            <span className="studio-private-tag"><LockKeyhole size={11} /> Private workspace</span>
          </div>
          <h1>{hasDesign ? "Shape your portfolio." : "Build your portfolio."}</h1>
          <p>Describe what you want. MorphFolio designs the website, checks it, and prepares it for you to publish.</p>
        </div>
        <div className="studio-heading-actions">
          {hasDesign ? <Link href="/owner/templates" className="secondary-button"><Eye size={14} /> Open preview</Link> : null}
          <Link href="/owner/publishing" className={"studio-publish-link" + (hasDesign ? " is-ready" : "")}>
            {hasDesign ? "Publish website" : "Publishing"} <ArrowUpRight size={14} />
          </Link>
        </div>
      </header>

      <div className={"studio-builder-grid" + (aiPanelOpen ? "" : " is-ai-collapsed")}>
        <section className="studio-canvas-workspace" aria-label="Website preview">
          <div className="studio-canvas-header">
            <div>
              <span className="studio-canvas-kicker"><Monitor size={13} /> LIVE CANVAS</span>
              <strong>{hasPreview ? "Your website" : "Your website preview"}</strong>
            </div>
            <div className={"studio-canvas-state" + (hasPreview ? " is-saved" : "")}>
              <i /> {hasPreview ? "Saved · v" + revisionNumber : "Waiting for first design"}
            </div>
            <button
              type="button"
              className="studio-ai-toggle"
              onClick={() => setAiPanelOpen((open) => !open)}
              aria-expanded={aiPanelOpen}
              aria-controls="studio-ai-workspace"
            >
              {aiPanelOpen ? <PanelRightClose size={15} /> : <PanelRightOpen size={15} />}
              {aiPanelOpen ? "Hide AI panel" : "Open AI tools"}
            </button>
          </div>
          {hasPreview ? (
            <TemplatePreview key={"studio-preview-" + revisionNumber} pages={previewPages} revisionNumber={revisionNumber} />
          ) : (
            <div className="studio-empty-canvas">
              <div className="studio-browser-frame">
                <div className="studio-browser-bar"><span /><span /><span /><i>your-portfolio.com</i><b /></div>
                <div className="studio-browser-content">
                  <div className="studio-browser-kicker" />
                  <div className="studio-browser-title"><span /><span /></div>
                  <div className="studio-browser-copy"><span /><span /><span /></div>
                  <div className="studio-browser-actions"><i /><i /></div>
                  <div className="studio-browser-projects"><span /><span /><span /></div>
                </div>
              </div>
              <span className="studio-empty-icon"><Sparkles size={17} /></span>
              <h2>Your canvas is ready.</h2>
              <p>Once you describe your vision, your original website will appear here. Preview it on desktop and mobile before publishing.</p>
              <div className="studio-canvas-assurance"><ShieldCheck size={13} /> Nothing goes live without your approval</div>
            </div>
          )}
          <div className="studio-canvas-footer">
            <span><ShieldCheck size={12} /> Private preview</span>
            <span>{hasPreview ? "Desktop and mobile checks available" : "Built around your work, not a preset template"}</span>
          </div>
        </section>

        {aiPanelOpen ? <button type="button" className="studio-ai-backdrop" aria-label="Close AI tools backdrop" onClick={() => setAiPanelOpen(false)} /> : null}

        <section
          id="studio-ai-workspace"
          className={"studio-ai-workspace " + (aiPanelOpen ? "is-open" : "is-closed")}
          aria-label="AI website builder"
          aria-hidden={!aiPanelOpen}
          inert={!aiPanelOpen}
        >
          <div className="studio-ai-toolbar">
            <span className="studio-ai-avatar"><WandSparkles size={16} /></span>
            <div><strong>MorphFolio AI</strong><small>Creative director · Website builder</small></div>
            <span className="studio-ai-status"><i /> Ready</span>
            <button type="button" className="studio-ai-close" aria-label="Close AI tools" onClick={() => setAiPanelOpen(false)}>
              <X size={16} />
            </button>
          </div>

          <div className="studio-chat-history" aria-live="polite">
            {conversation.length === 0 ? (
              <div className="studio-welcome">
                <span className="studio-welcome-mark"><Sparkles size={19} /></span>
                <p className="studio-welcome-eyebrow">LET’S MAKE SOMETHING DISTINCTIVE</p>
                <h2>{hasDesign ? "What should we improve?" : "What should your portfolio feel like?"}</h2>
                <p>Tell me about your work, the people you want to reach, and the visual direction you have in mind. You can be as detailed as you like.</p>
                <div className="studio-suggestion-list">
                  {suggestedDirections.map((suggestion) => (
                    <button key={suggestion} type="button" onClick={() => setInstruction(suggestion)} disabled={busy}>
                      <span>{suggestion}</span><ArrowUpRight size={13} />
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="studio-conversation" aria-label="Design conversation">
                {conversation.map((message, index) => (
                  <article key={message.role + "-" + index} className={"studio-message " + (message.role === "user" ? "is-user" : "is-assistant")}>
                    <span>{message.role === "user" ? "YOU" : "MORPHFOLIO AI"}</span>
                    <p>{message.content}</p>
                  </article>
                ))}
              </div>
            )}
          </div>

          {busy ? (
            <div className="studio-generation-progress" role="status" aria-live="polite">
              <div className="studio-progress-top">
                <span className="studio-progress-icon"><LoaderCircle size={16} className="animate-spin" /></span>
                <div><strong>Your website is being built</strong><small>This runs in the background. You can leave this page.</small></div>
                {activeJobId ? <button type="button" onClick={() => void cancelBuild()}>Cancel</button> : null}
              </div>
              <ol className="studio-progress-steps">
                {generationStages.map((item, index) => (
                  <li key={item.id} className={index < activeStageIndex ? "is-complete" : index === activeStageIndex ? "is-current" : ""}>
                    <span>{index < activeStageIndex ? <Check size={10} /> : index + 1}</span>{item.label}
                  </li>
                ))}
              </ol>
            </div>
          ) : null}

          {error ? <div role="alert" className="studio-error-message"><ShieldCheck size={16} /><span>{error}</span></div> : null}

          {result && !busy ? (
            <div className="studio-success-message" role="status">
              <span><Check size={14} /></span>
              <div>
                <strong>{result.design.title} is ready</strong>
                <small>Revision {result.revisionNumber} · Your previous live website has not changed.</small>
                <small className="studio-quality-summary">
                  {result.quality?.visual?.status === "passed"
                    ? `Visual review passed · ${result.quality.visual.score ?? "—"}/100`
                    : result.quality?.visual?.status === "needs_repair"
                      ? `Visual review found remaining design issues · ${result.quality.visual.score ?? "—"}/100. Review the preview before publishing.`
                      : "Visual review unavailable. Static checks ran; visual approval was not confirmed."}
                </small>
                {result.quality?.visual?.summary ? <small className="studio-quality-summary">{result.quality.visual.summary}</small> : null}
                {result.quality?.visual?.scores ? (
                  <div className="studio-quality-breakdown" aria-label="Visual quality breakdown">
                    {([
                      ["Art direction", result.quality.visual.scores.artDirection],
                      ["Hierarchy", result.quality.visual.scores.visualHierarchy],
                      ["Typography", result.quality.visual.scores.typography],
                      ["Responsive", result.quality.visual.scores.responsiveDesign],
                      ["Content", result.quality.visual.scores.contentPresentation],
                      ["Accessibility", result.quality.visual.scores.accessibility]
                    ] as const).map(([label, score]) => (
                      <span key={label}>{label}: <strong>{score}</strong></span>
                    ))}
                  </div>
                ) : null}
                {result.quality?.visual?.findings?.length ? (
                  <ul className="studio-quality-findings">
                    {result.quality.visual.findings.slice(0, 4).map((finding, index) => (
                      <li key={finding.page + finding.issue + index}><strong>{finding.severity}</strong> · {finding.page}: {finding.issue}</li>
                    ))}
                  </ul>
                ) : null}
              </div>
              <Link href="/owner/templates">Review <ArrowUpRight size={13} /></Link>
            </div>
          ) : null}

          <form className="studio-composer" onSubmit={(event) => { event.preventDefault(); if (!busy && (instruction.trim() || !hasDesign)) void build(); }}>
            <label htmlFor="portfolio-studio-instruction">
              <MessageCircle size={14} /> {hasDesign ? "Describe the changes you want" : "Describe the portfolio you want"}
            </label>
            <textarea
              id="portfolio-studio-instruction"
              value={instruction}
              onChange={(event) => setInstruction(event.target.value)}
              maxLength={6_000}
              rows={5}
              disabled={busy}
              placeholder={hasDesign
                ? "For example: Move the featured projects above my experience, make the hero more expressive, and use a calmer colour palette…"
                : "I’m a [your role] working on [your kind of work]. I want a portfolio that feels [mood or style]. Feature [projects or experience] and make it easy for visitors to [goal]…"}
            />
            <div className="studio-composer-footer">
              <div className="studio-source-hint">
                <span>{projectCount} {projectCount === 1 ? "project" : "projects"} available</span>
                <span>·</span>
                <span>GitHub is optional</span>
                <span className="studio-character-count">{instruction.length.toLocaleString()} / 6,000</span>
              </div>
              <button type="submit" className="primary-button studio-submit-button" disabled={busy || (hasDesign && !instruction.trim())}>
                {busy ? <><LoaderCircle size={14} className="animate-spin" /> Building</> : <><Send size={14} /> {hasDesign ? "Refine website" : "Generate website"}</>}
              </button>
            </div>
          </form>
          <p className="studio-privacy-line"><LockKeyhole size={11} /> Your website stays private until you choose to publish it.</p>
        </section>
      </div>
    </section>
  );
}
