import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { createPortfolioRevision, portfolioSnapshotSchema } from "@/lib/cms/snapshot";
import { renderFolioEditorial } from "@/lib/templates/folio-editorial";
import { getSafeAiErrorCode } from "@/lib/ai/error-code.mjs";
import { inspectAiAuthoredDesign, renderAiAuthoredCss, renderAiAuthoredMarkup, validateAiAuthoredDocument } from "@/lib/templates/ai-authored-site";
import {
  claimPortfolioGenerationJob,
  checkpointPortfolioGenerationJob,
  completePortfolioGenerationJob,
  enqueuePortfolioGenerationJob,
  failPortfolioGenerationJob,
  getPortfolioGenerationJobForWorker,
  renewPortfolioGenerationJobLease
} from "@/lib/jobs/portfolio-generation";
import { verifyPortfolioGenerationDispatch } from "@/lib/jobs/qstash";
import { portfolioSiteDesignSchema, portfolioSitePlanSchema } from "@/modules/intelligence/portfolio-site-draft";
import {
  generatePortfolioPage,
  generatePortfolioStyles,
  generatePortfolioPlan,
  repairPortfolioDesign,
  type PortfolioGenerationSnapshot
} from "@/lib/jobs/portfolio-generation-pipeline";

export const runtime = "nodejs";
export const maxDuration = 60;

const RETRYABLE_CODES = new Set([
  "ai_provider_timeout", "ai_provider_unavailable", "ai_provider_rate_limited",
  "ai_provider_request_failed", "ai_invalid_structured_output"
]);

function buildPreviewSnapshot(
  context: PortfolioGenerationSnapshot["context"],
  design?: z.infer<typeof portfolioSiteDesignSchema>
) {
  return portfolioSnapshotSchema.parse({
    schemaVersion: 1,
    locale: "en",
    lastSyncedAt: null,
    portfolio: { name: context.portfolio.name, slug: null },
    ...(design ? { design } : {}),
    profile: context.profile ? {
      displayName: context.profile.displayName,
      headline: context.profile.headline,
      biography: context.profile.biography,
      location: context.profile.location,
      avatarUrl: context.profile.avatarUrl,
      contactEmail: context.profile.contactEmail,
      availability: context.profile.availability
    } : null,
    projects: context.projects.map((item, index) => ({
      title: item.title, slug: item.slug, summary: item.summary, description: item.description,
      category: item.category, status: item.status, technologies: item.technologies,
      imageUrl: item.imageUrl, demoUrl: item.demoUrl, sourceUrl: item.sourceUrl,
      featured: item.featured, sortOrder: index
    })),
    experiences: context.experiences.map((item, index) => ({ ...item, sortOrder: index })),
    educations: context.educations.map((item, index) => ({ ...item, sortOrder: index })),
    skills: context.skills.map((item, index) => ({ ...item, sortOrder: index })),
    socialLinks: context.socialLinks.map((item, index) => ({ ...item, sortOrder: index })),
    pages: []
  });
}

function invalidGeneratedOutputError() {
  const error = new Error("The generated website output did not pass validation.");
  error.name = "AIInvalidStructuredOutputError";
  return error;
}

export async function POST(request: NextRequest) {
  const payload = await verifyPortfolioGenerationDispatch(request);
  if (!payload) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  const workerId = randomUUID();
  const existing = await getPortfolioGenerationJobForWorker(payload.jobId);
  if (!existing || ["succeeded", "failed", "cancelled"].includes(existing.status)) {
    return NextResponse.json({ accepted: true, ignored: true });
  }

  // A delayed watchdog recovers a job if this invocation is killed before it
  // can enqueue its successor. The lease expires before the watchdog arrives.
  try {
    await enqueuePortfolioGenerationJob(payload.jobId, 300);
  } catch {
    return NextResponse.json({ error: "The worker recovery signal could not be scheduled." }, { status: 503 });
  }

  const job = await claimPortfolioGenerationJob(payload.jobId, workerId);
  if (!job) return NextResponse.json({ accepted: true, ignored: true });

  const snapshot = {
    ...job.inputSnapshot,
    conversation: job.conversation
  } as unknown as PortfolioGenerationSnapshot & {
    expectedRevisionNumber: number;
    usageEventId: string;
  };
  const checkpoint = (job.checkpoint ?? {}) as Record<string, unknown>;

  try {
    if (!snapshot.context || !snapshot.usageEventId || !Number.isInteger(snapshot.expectedRevisionNumber)) {
      throw new Error("portfolio_generation_snapshot_invalid");
    }

    if (!checkpoint.plan) {
      const plan = await generatePortfolioPlan(snapshot, job.workspaceId, job.attempts);
      const saved = await checkpointPortfolioGenerationJob({
        jobId: job.id, workspaceId: job.workspaceId, workerId,
        stage: "design", checkpoint: { plan }
      });
      if (!saved) return NextResponse.json({ accepted: true, ignored: true });
      try { await enqueuePortfolioGenerationJob(job.id); }
      catch { return NextResponse.json({ error: "The next generation stage could not be queued." }, { status: 503 }); }
      return NextResponse.json({ accepted: true, stage: "planning" });
    }

    const plan = portfolioSitePlanSchema.parse(checkpoint.plan);
    const generatedPages = (checkpoint.pages && typeof checkpoint.pages === "object"
      ? checkpoint.pages
      : {}) as Record<string, { slug: string; title: string; description: string; markup: string }>;
    const nextPage = plan.pages.find((page) => !generatedPages[page.slug]);
    if (nextPage) {
      const page = await generatePortfolioPage(snapshot, plan, nextPage.slug, job.workspaceId, job.attempts);
      const previewSnapshot = buildPreviewSnapshot(snapshot.context);
      try {
        validateAiAuthoredDocument([page], "body { display: block; }");
        const renderedMarkup = renderAiAuthoredMarkup(previewSnapshot, page.markup, plan.pages.map((item) => item.slug));
        if (!/<main\b/i.test(renderedMarkup) || !/<h1\b/i.test(renderedMarkup)) throw new Error("missing semantic content");
      } catch {
        // Do not checkpoint malformed output. The bounded worker retry will
        // regenerate only this page, leaving previously completed pages intact.
        throw invalidGeneratedOutputError();
      }
      const saved = await checkpointPortfolioGenerationJob({
        jobId: job.id, workspaceId: job.workspaceId, workerId,
        stage: "authoring", checkpoint: { ...checkpoint, plan, pages: { ...generatedPages, [page.slug]: page } }
      });
      if (!saved) return NextResponse.json({ accepted: true, ignored: true });
      try { await enqueuePortfolioGenerationJob(job.id); }
      catch { return NextResponse.json({ error: "The next website page could not be queued." }, { status: 503 }); }
      return NextResponse.json({ accepted: true, stage: "authoring", page: page.slug });
    }

    if (typeof checkpoint.css !== "string") {
      const pagesForStylesheet = plan.pages.map(({ slug }) => generatedPages[slug]).filter(Boolean);
      const css = await generatePortfolioStyles(snapshot, plan, pagesForStylesheet, job.workspaceId, job.attempts);
      try {
        validateAiAuthoredDocument([], css);
        if (!renderAiAuthoredCss(css).trim()) throw new Error("empty safe stylesheet");
      } catch {
        // CSS is not checkpointed until the sanitizer confirms it is usable.
        throw invalidGeneratedOutputError();
      }
      const saved = await checkpointPortfolioGenerationJob({
        jobId: job.id, workspaceId: job.workspaceId, workerId,
        stage: "quality_check", checkpoint: { ...checkpoint, plan, pages: generatedPages, css }
      });
      if (!saved) return NextResponse.json({ accepted: true, ignored: true });
      try { await enqueuePortfolioGenerationJob(job.id); }
      catch { return NextResponse.json({ error: "The website validation stage could not be queued." }, { status: 503 }); }
      return NextResponse.json({ accepted: true, stage: "quality_check" });
    }

    if (job.currentStage !== "finalizing") {
      const saved = await checkpointPortfolioGenerationJob({
        jobId: job.id, workspaceId: job.workspaceId, workerId,
        stage: "finalizing", checkpoint: { ...checkpoint, plan, pages: generatedPages, css: checkpoint.css }
      });
      if (!saved) return NextResponse.json({ accepted: true, ignored: true });
      try { await enqueuePortfolioGenerationJob(job.id); }
      catch { return NextResponse.json({ error: "The final website save could not be queued." }, { status: 503 }); }
      return NextResponse.json({ accepted: true, stage: "finalizing" });
    }

    const leaseValid = await renewPortfolioGenerationJobLease({ jobId: job.id, workspaceId: job.workspaceId, workerId });
    if (!leaseValid) return NextResponse.json({ accepted: true, ignored: true });
    const generatedDesign = portfolioSiteDesignSchema.parse({
      title: plan.title,
      description: plan.description,
      pages: plan.pages.map((page) => generatedPages[page.slug]),
      css: checkpoint.css,
      missingInformation: plan.missingInformation
    });
    const design = checkpoint.repairedDesign
      ? portfolioSiteDesignSchema.parse(checkpoint.repairedDesign)
      : generatedDesign;
    const qualityFindings = inspectAiAuthoredDesign(design, { classNames: plan.classNames });
    if (qualityFindings.length) {
      if (checkpoint.qualityRepairAttempted) throw invalidGeneratedOutputError();
      const repairedDesign = await repairPortfolioDesign(snapshot, design, qualityFindings, job.workspaceId, job.attempts);
      const sitemapPreserved = repairedDesign.pages.length === plan.pages.length
        && repairedDesign.pages.every((page, index) => page.slug === plan.pages[index]?.slug);
      if (!sitemapPreserved) throw invalidGeneratedOutputError();
      const saved = await checkpointPortfolioGenerationJob({
        jobId: job.id, workspaceId: job.workspaceId, workerId,
        stage: "finalizing", checkpoint: { ...checkpoint, plan, pages: generatedPages, css: checkpoint.css, qualityRepairAttempted: true, repairedDesign }
      });
      if (!saved) return NextResponse.json({ accepted: true, ignored: true });
      try { await enqueuePortfolioGenerationJob(job.id); }
      catch { return NextResponse.json({ error: "The repaired website could not be queued for final validation." }, { status: 503 }); }
      return NextResponse.json({ accepted: true, stage: "quality_repair" });
    }
    validateAiAuthoredDocument(design.pages, design.css);

    // Deterministic render QA: run the exact production static renderer before
    // persisting a ready revision. This catches sanitization, Mustache and
    // export-contract failures without executing generated code.
    const previewSnapshot = buildPreviewSnapshot(snapshot.context, design);
    const rendered = renderFolioEditorial(previewSnapshot);
    const htmlFiles = Object.entries(rendered.files).filter(([filename]) => filename.endsWith(".html"));
    if (htmlFiles.length !== design.pages.length || htmlFiles.some(([, html]) =>
      html.length < 800 || !/<!doctype html/i.test(html) || !/<main\b/i.test(html) || !/<h1\b/i.test(html)
    )) {
      throw new Error("portfolio_generation_preview_validation_failed");
    }

    // Revision creation and siteDesign persistence share one transaction. The
    // generationJobId unique index makes a replay after a crash idempotent.
    const revision = await createPortfolioRevision({
      portfolioId: job.portfolioId,
      workspaceId: job.workspaceId,
      expectedRevisionNumber: snapshot.expectedRevisionNumber,
      generationJobId: job.id,
      generationWorkerId: workerId,
      designOverride: design as unknown as Record<string, unknown>
    });
    let completed = false;
    try {
      completed = await completePortfolioGenerationJob({
        jobId: job.id, workspaceId: job.workspaceId, workerId,
        revisionNumber: revision.revisionNumber,
        usageEventId: snapshot.usageEventId
      });
    } catch {
      // The immutable revision is already committed. The scheduled watchdog
      // will replay this idempotent finalization and close the job ledger.
    }
    return NextResponse.json({ accepted: true, completed, revisionNumber: revision.revisionNumber });
  } catch (error) {
    const code = getSafeAiErrorCode(error);
    const retryDelaySeconds = code === "ai_provider_rate_limited" ? 45 : code === "ai_provider_unavailable" ? 30 : 15;
    const failed = await failPortfolioGenerationJob({
      jobId: job.id,
      workspaceId: job.workspaceId,
      workerId,
      safeErrorCode: code,
      retryable: RETRYABLE_CODES.has(code),
      retryDelaySeconds
    });
    if (failed?.status === "queued") {
      await enqueuePortfolioGenerationJob(job.id, retryDelaySeconds).catch(() => undefined);
    }
    console.error("[portfolio-generation-worker] stage_failed", {
      jobId: job.id, stage: job.currentStage, code, retryScheduled: failed?.status === "queued"
    });
    return NextResponse.json({ accepted: true, failed: failed?.status === "failed", retryScheduled: failed?.status === "queued" });
  }
}
