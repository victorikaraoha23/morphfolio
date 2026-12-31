import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { createPortfolioRevision, portfolioSnapshotSchema } from "@/lib/cms/snapshot";
import { renderFolioEditorial } from "@/lib/templates/folio-editorial";
import { inspectRenderedPortfolio } from "@/lib/templates/portfolio-render-qa";
import { inspectPortfolioVisually } from "@/lib/templates/portfolio-visual-qa";
import { getSafeAiErrorCode } from "@/lib/ai/error-code.mjs";
import { inspectAiAuthoredDesign, repairAiAuthoredNavigation, renderAiAuthoredCss, renderAiAuthoredMarkup, validateAiAuthoredDocument } from "@/lib/templates/ai-authored-site";
import {
  claimPortfolioGenerationJob,
  checkpointPortfolioGenerationJob,
  completePortfolioGenerationJob,
  enqueuePortfolioGenerationJob,
  failPortfolioGenerationJob,
  getPortfolioGenerationJobForWorker,
  renewPortfolioGenerationJobLease,
  releasePortfolioGenerationJobForContinuation
} from "@/lib/jobs/portfolio-generation";
import { verifyPortfolioGenerationDispatch } from "@/lib/jobs/qstash";
import { getPortfolioGenerationRetryDecision } from "@/lib/jobs/portfolio-generation-retry.mjs";
import { isVisualRepairStalled } from "@/lib/jobs/visual-repair-progress.mjs";
import { applyPortfolioVisualRepairPatch, portfolioSiteDesignSchema, portfolioSitePlanSchema, toPortfolioSiteDesignPage } from "@/modules/intelligence/portfolio-site-draft";
import {
  generatePortfolioPage,
  generatePortfolioStyles,
  generatePortfolioPlan,
  repairPortfolioDesign,
  repairPortfolioVisually,
  type PortfolioGenerationSnapshot
} from "@/lib/jobs/portfolio-generation-pipeline";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_VISUAL_REPAIR_ROUNDS = 3;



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

function invalidGeneratedOutputError(reason = "generated_output_invalid") {
  const error = new Error("The generated website output did not pass validation.");
  error.name = "AIInvalidStructuredOutputError";
  Object.assign(error, { diagnostic: { reason } });
  return error;
}

function visualQualityGateError(reason: "visual_review_unavailable" | "visual_review_did_not_pass") {
  const error = new Error("The generated website did not pass the required visual quality review.");
  error.name = "PortfolioVisualQualityGateError";
  Object.assign(error, { diagnostic: { reason } });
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
  let checkpoint = (job.checkpoint ?? {}) as Record<string, unknown>;
  let activeStage = job.currentStage;
  const generationDeadline = Date.now() + 54_000;
  const stageTimeout = (maximumMs: number) => {
    const remainingMs = generationDeadline - Date.now() - 1_500;
    if (remainingMs < 1_000) {
      const error = new Error("The portfolio generation time budget was exhausted.");
      error.name = "TimeoutError";
      throw error;
    }
    return Math.min(maximumMs, remainingMs);
  };

  try {
    if (!snapshot.context || !snapshot.usageEventId || !Number.isInteger(snapshot.expectedRevisionNumber)) {
      throw new Error("portfolio_generation_snapshot_invalid");
    }


    const saveCheckpoint = async (stage: string, nextCheckpoint: Record<string, unknown>) => {
      const saved = await checkpointPortfolioGenerationJob({
        jobId: job.id,
        workspaceId: job.workspaceId,
        workerId,
        stage,
        checkpoint: nextCheckpoint
      });
      if (saved) {
        checkpoint = nextCheckpoint;
        activeStage = stage;
      }
      return saved;
    };

    // Model retries belong to the stage that failed, not to the overall job.
    // A worker replay caused by a timeout in CSS must not switch planning or
    // page authoring to Gemini. Only invalid output or an access denial marks
    // the affected stage for the alternate model; transient failures retry Qwen.
    const beginStageAttempt = async (stage: string): Promise<number | null> => {
      const attempts = checkpoint.stageAttempts && typeof checkpoint.stageAttempts === "object"
        ? checkpoint.stageAttempts as Record<string, number>
        : {};
      const nextAttempt = (Number(attempts[stage]) || 0) + 1;
      const nextCheckpoint = {
        ...checkpoint,
        stageAttempts: { ...attempts, [stage]: nextAttempt }
      };
      if (!await saveCheckpoint(activeStage, nextCheckpoint)) return null;
      const fallbackStages = checkpoint.fallbackStages && typeof checkpoint.fallbackStages === "object"
        ? checkpoint.fallbackStages as Record<string, boolean>
        : {};
      return fallbackStages[stage] ? 2 : 1;
    };

    const enqueueNextStage = async () => {
      // Checkpoint state is durable; release ownership before publishing so
      // the next delivery can claim the job immediately instead of waiting
      // for this worker's four-minute lease to expire.
      const released = await releasePortfolioGenerationJobForContinuation({
        jobId: job.id,
        workspaceId: job.workspaceId,
        workerId
      });
      if (!released) return NextResponse.json({ accepted: true, ignored: true });
      await enqueuePortfolioGenerationJob(job.id, 1);
      return NextResponse.json({ accepted: true, continuationScheduled: true });
    };

    let plan = checkpoint.plan
      ? portfolioSitePlanSchema.parse(checkpoint.plan)
      : null;
    if (!plan) {
      activeStage = "planning";
      const modelAttempt = await beginStageAttempt("planning");
      if (modelAttempt === null) return NextResponse.json({ accepted: true, ignored: true });
      plan = await generatePortfolioPlan(snapshot, job.workspaceId, modelAttempt, stageTimeout(18_000));
      if (!await saveCheckpoint("authoring", { ...checkpoint, plan })) {
        return NextResponse.json({ accepted: true, ignored: true });
      }
      return await enqueueNextStage();
    }

    const generatedPages = {
      ...((checkpoint.pages && typeof checkpoint.pages === "object" ? checkpoint.pages : {}) as
        Record<string, { slug: string; title: string; description: string; markup: string }>)
    };
    const missingPages = plan.pages.filter((page) => !generatedPages[page.slug]);
    if (missingPages.length) {
      activeStage = "authoring";
      const modelAttempt = await beginStageAttempt("authoring");
      if (modelAttempt === null) return NextResponse.json({ accepted: true, ignored: true });
      const previewSnapshot = buildPreviewSnapshot(snapshot.context);
      const pageResults = await Promise.allSettled(missingPages.map(async (pagePlan) => {
        const page = await generatePortfolioPage(
          snapshot, plan!, pagePlan.slug, job.workspaceId, modelAttempt, stageTimeout(45_000)
        );
        try {
          validateAiAuthoredDocument([page], "body { display: block; }");
          const renderedMarkup = renderAiAuthoredMarkup(
            previewSnapshot, page.markup, plan!.pages.map((item) => item.slug)
          );
          if (!renderedMarkup.trim()) throw new Error("empty rendered page");
          return page;
        } catch {
          throw invalidGeneratedOutputError();
        }
      }));

      let successfulPageCount = 0;
      pageResults.forEach((result) => {
        if (result.status === "fulfilled") {
          generatedPages[result.value.slug] = result.value;
          successfulPageCount += 1;
        }
      });
      if (successfulPageCount) {
        const nextCheckpoint = { ...checkpoint, plan, pages: generatedPages };
        if (!await saveCheckpoint("authoring", nextCheckpoint)) {
          return NextResponse.json({ accepted: true, ignored: true });
        }
      }
      const failedPage = pageResults.find((result) => result.status === "rejected");
      if (failedPage?.status === "rejected") throw failedPage.reason;
      return await enqueueNextStage();
    }

    let css = typeof checkpoint.css === "string" ? checkpoint.css : null;
    if (!css) {
      activeStage = "stylesheet";
      const modelAttempt = await beginStageAttempt("stylesheet");
      if (modelAttempt === null) return NextResponse.json({ accepted: true, ignored: true });
      const pagesForStylesheet = plan.pages.map(({ slug }) => generatedPages[slug]).filter(Boolean);
      css = await generatePortfolioStyles(
        snapshot, plan, pagesForStylesheet, job.workspaceId, modelAttempt, stageTimeout(40_000)
      );
      try {
        validateAiAuthoredDocument([], css);
        if (!renderAiAuthoredCss(css).trim()) throw new Error("empty safe stylesheet");
      } catch {
        throw invalidGeneratedOutputError("stylesheet_sanitization_failed");
      }
      const nextCheckpoint = { ...checkpoint, plan, pages: generatedPages, css };
      if (!await saveCheckpoint("finalizing", nextCheckpoint)) {
        return NextResponse.json({ accepted: true, ignored: true });
      }
      return await enqueueNextStage();
    } else if (activeStage !== "finalizing") {
      const nextCheckpoint = { ...checkpoint, plan, pages: generatedPages, css };
      if (!await saveCheckpoint("finalizing", nextCheckpoint)) {
        return NextResponse.json({ accepted: true, ignored: true });
      }
    }

    const leaseValid = await renewPortfolioGenerationJobLease({
      jobId: job.id, workspaceId: job.workspaceId, workerId
    });
    if (!leaseValid) return NextResponse.json({ accepted: true, ignored: true });

    const generatedDesign = portfolioSiteDesignSchema.parse({
      title: plan.title,
      description: plan.description,
      pages: plan.pages.map((page) => toPortfolioSiteDesignPage(generatedPages[page.slug])),
      css,
      missingInformation: plan.missingInformation
    });
    let design = checkpoint.repairedDesign
      ? portfolioSiteDesignSchema.parse(checkpoint.repairedDesign)
      : generatedDesign;
    let qualityFindings = inspectAiAuthoredDesign(design, { classNames: plan.classNames });
    if (qualityFindings.length) {
      // Link defects are fully diagnosable from the generated HTML and sitemap.
      // Repair them locally instead of asking a model to rewrite ~40–50 KB of
      // otherwise valid markup and CSS merely to fix href attributes.
      design = repairAiAuthoredNavigation(design);
      qualityFindings = inspectAiAuthoredDesign(design, { classNames: plan.classNames });
    }

    if (qualityFindings.length) {
      activeStage = "quality_repair";
      if (checkpoint.qualityRepairAttempted) throw invalidGeneratedOutputError("quality_repair_already_attempted");
      const modelAttempt = await beginStageAttempt("quality_repair");
      if (modelAttempt === null) return NextResponse.json({ accepted: true, ignored: true });
      const repairedDesign = await repairPortfolioDesign(
        snapshot, design, qualityFindings, job.workspaceId, modelAttempt, stageTimeout(26_000)
      );
      const sitemapPreserved = repairedDesign.pages.length === plan.pages.length
        && repairedDesign.pages.every((page, index) => page.slug === plan.pages[index]?.slug);
      if (!sitemapPreserved) throw invalidGeneratedOutputError("quality_repair_changed_sitemap");
      validateAiAuthoredDocument(repairedDesign.pages, repairedDesign.css);
      qualityFindings = inspectAiAuthoredDesign(repairedDesign, { classNames: plan.classNames });
      if (qualityFindings.length) throw invalidGeneratedOutputError("quality_repair_findings_remain");

      const nextCheckpoint = {
        ...checkpoint,
        plan,
        pages: generatedPages,
        css,
        qualityRepairAttempted: true,
        repairedDesign
      };
      if (!await saveCheckpoint("finalizing", nextCheckpoint)) {
        return NextResponse.json({ accepted: true, ignored: true });
      }
      design = repairedDesign;
    }

    try {
      validateAiAuthoredDocument(design.pages, design.css);
    } catch {
      throw invalidGeneratedOutputError("final_template_validation_failed");
    }

    // Persist the result summary before revision creation so the owner-facing
    // status endpoint can return the completed design metadata after success.
    if (!await saveCheckpoint("finalizing", {
      ...checkpoint,
      plan,
      pages: generatedPages,
      css,
      design: {
        title: design.title,
        description: design.description,
        missingInformation: design.missingInformation
      }
    })) {
      return NextResponse.json({ accepted: true, ignored: true });
    }

    // Deterministic render QA: run the exact production static renderer before
    // persisting a ready revision. This catches unsafe HTML/CSS sanitization
    // and static export-contract failures without executing generated code.
    const previewSnapshot = buildPreviewSnapshot(snapshot.context, design);
    let rendered: ReturnType<typeof renderFolioEditorial>;
    try {
      rendered = renderFolioEditorial(previewSnapshot);
    } catch {
      throw invalidGeneratedOutputError("static_render_failed");
    }
    const htmlFiles = Object.entries(rendered.files).filter(([filename]) => filename.endsWith(".html"));
    if (htmlFiles.some(([, html]) => html.length < 200)) {
      throw invalidGeneratedOutputError("static_render_output_incomplete");
    }
    let renderQa = inspectRenderedPortfolio(rendered.files, design.pages.length);
    if (renderQa.status !== "passed") {
      const failedChecks = renderQa.static.checks
        .filter((check) => check.status === "failed")
        .map((check) => check.name);
      console.error("[portfolio-generation-worker] rendered_portfolio_qa_failed", {
        jobId: job.id,
        failedChecks: failedChecks.slice(0, 12)
      });
      if (!await saveCheckpoint("finalizing", { ...checkpoint, renderQa })) {
        return NextResponse.json({ accepted: true, ignored: true });
      }
      throw invalidGeneratedOutputError("rendered_portfolio_qa_failed");
    }
    // Render the exported HTML in headless Chromium and ask the configured
    // primary multimodal model to critique desktop/mobile screenshots. Browser
    // or vision-provider outages are recorded as unavailable, never as passed.
    let visualQa = checkpoint.visualQa && typeof checkpoint.visualQa === "object"
      ? checkpoint.visualQa as Awaited<ReturnType<typeof inspectPortfolioVisually>>
      : null;
    const visualQaWasCheckpointed = Boolean(visualQa);
    if (!visualQa) {
      if (!await saveCheckpoint("visual_review", { ...checkpoint, renderQa })) {
        return NextResponse.json({ accepted: true, ignored: true });
      }
      visualQa = await inspectPortfolioVisually(rendered.files, { deadlineAtMs: Date.now() + stageTimeout(32_000) });
      if (!await saveCheckpoint("finalizing", { ...checkpoint, renderQa, visualQa })) {
        return NextResponse.json({ accepted: true, ignored: true });
      }
    }

    // Give visual repair its own worker invocation. This keeps browser capture,
    // two bounded vision-model attempts, and repair generation inside separate
    // execution budgets rather than racing the 60-second worker deadline.
    const visualRepairRounds = Number.isInteger(checkpoint.visualRepairRounds)
      ? Number(checkpoint.visualRepairRounds) : 0;
    const visualRepairHistory = Array.isArray(checkpoint.visualRepairHistory)
      ? checkpoint.visualRepairHistory as Array<{ score: number; blockingCount: number; signature: string }>
      : [];
    const visualFindingSignature = visualQa.findings
      .map((finding) => [finding.page, finding.severity, finding.issue].join(":"))
      .sort().join("|");
    const previousVisualReview = visualRepairHistory.at(-1);
    const blockingFindingCount = visualQa.findings.filter((finding) =>
      finding.severity === "critical" || finding.severity === "major"
    ).length;
    const visualRepairStalled = previousVisualReview
      ? isVisualRepairStalled({
          score: visualQa.score ?? 0,
          blockingCount: blockingFindingCount,
          signature: visualFindingSignature
        }, previousVisualReview)
      : false;
    if (visualQa.status === "needs_repair"
      && visualRepairRounds < MAX_VISUAL_REPAIR_ROUNDS
      && !visualRepairStalled
      && !visualQaWasCheckpointed) {
      if (!await saveCheckpoint("visual_repair", { ...checkpoint, renderQa, visualQa, visualRepairRounds })) {
        return NextResponse.json({ accepted: true, ignored: true });
      }
      return await enqueueNextStage();
    }

    // Each round applies a narrow, exact-anchor HTML patch and/or appended CSS
    // overrides. The complete site is never rewritten for a screenshot defect.
    if (visualQa.status === "needs_repair"
      && visualRepairRounds < MAX_VISUAL_REPAIR_ROUNDS
      && !visualRepairStalled) {
      activeStage = "visual_repair";
      const visualDiagnostics = visualQa.findings.map((finding) =>
        `[${finding.severity}] ${finding.page}: ${finding.issue} Correction: ${finding.correction}`
      );
      const modelAttempt = await beginStageAttempt("visual_repair");
      if (modelAttempt === null) return NextResponse.json({ accepted: true, ignored: true });
      const patch = await repairPortfolioVisually(
        snapshot, design, visualDiagnostics, plan.designSystem, job.workspaceId, modelAttempt, stageTimeout(24_000)
      );
      let visuallyRepaired;
      try {
        visuallyRepaired = applyPortfolioVisualRepairPatch(design, patch);
        validateAiAuthoredDocument(visuallyRepaired.pages, visuallyRepaired.css);
      } catch {
        throw invalidGeneratedOutputError("visual_repair_patch_invalid");
      }
      const repairedSnapshot = buildPreviewSnapshot(snapshot.context, visuallyRepaired);
      rendered = renderFolioEditorial(repairedSnapshot);
      renderQa = inspectRenderedPortfolio(rendered.files, visuallyRepaired.pages.length);
      if (renderQa.status !== "passed") throw invalidGeneratedOutputError("visual_repair_render_validation_failed");
      design = visuallyRepaired;
      const nextRepairRound = visualRepairRounds + 1;
      const nextVisualRepairHistory = [
        ...visualRepairHistory,
        { score: visualQa.score ?? 0, blockingCount: blockingFindingCount, signature: visualFindingSignature }
      ].slice(-MAX_VISUAL_REPAIR_ROUNDS);
      if (!await saveCheckpoint("visual_review", {
        ...checkpoint, plan, pages: generatedPages, css, repairedDesign: design,
        renderQa, visualQa: null, visualRepairRounds: nextRepairRound,
        visualRepairHistory: nextVisualRepairHistory,
        stageAttempts: { ...(checkpoint.stageAttempts ?? {}), visual_repair: 0 }
      })) {
        return NextResponse.json({ accepted: true, ignored: true });
      }
      return await enqueueNextStage();
    }

    // Visual QA is a hard readiness gate: failed or unavailable review must not create a ready revision.
    renderQa = {
      ...renderQa,
      visual: visualQa,
      browser: { status: visualQa.status },
      status: renderQa.status === "passed" && visualQa.status === "passed" ? "passed" : "failed"
    } as typeof renderQa;
    if (!await saveCheckpoint("finalizing", { ...checkpoint, renderQa, visualQa })) {
      return NextResponse.json({ accepted: true, ignored: true });
    }
    if (visualQa.status === "unavailable") throw visualQualityGateError("visual_review_unavailable");
    if (visualQa.status !== "passed") throw visualQualityGateError("visual_review_did_not_pass");

    // Revision creation and siteDesign persistence share one transaction. The
    // generationJobId unique index makes a replay after a crash idempotent.
    activeStage = "finalizing";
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
      // The scheduled watchdog replays this idempotent finalization if the
      // revision commits but the job ledger cannot be closed in this request.
    }
    return NextResponse.json({ accepted: true, completed, revisionNumber: revision.revisionNumber });
  } catch (error) {
    const code = error instanceof Error && error.name === "PortfolioVisualQualityGateError" ? "portfolio_visual_quality_gate_failed" : getSafeAiErrorCode(error);
    const fallbackStages = checkpoint.fallbackStages && typeof checkpoint.fallbackStages === "object"
      ? checkpoint.fallbackStages as Record<string, boolean>
      : {};
    const stageAttempts = checkpoint.stageAttempts && typeof checkpoint.stageAttempts === "object"
      ? checkpoint.stageAttempts as Record<string, number>
      : {};
    const activeStageAttempts = Number(stageAttempts[activeStage]) || 0;
    const fallbackWasAlreadyUsed = Boolean(fallbackStages[activeStage]);
    const retryDecision = getPortfolioGenerationRetryDecision({
      code,
      stageAttempt: activeStageAttempts,
      fallbackUsed: fallbackWasAlreadyUsed
    });
    if (retryDecision.useFallback) fallbackStages[activeStage] = true;
    await checkpointPortfolioGenerationJob({
      jobId: job.id,
      workspaceId: job.workspaceId,
      workerId,
      stage: activeStage,
      checkpoint: { ...checkpoint, fallbackStages }
    }).catch(() => false);
    const retryDelaySeconds = retryDecision.retryDelaySeconds;
    const failed = await failPortfolioGenerationJob({
      jobId: job.id,
      workspaceId: job.workspaceId,
      workerId,
      safeErrorCode: code,
      // Once the alternate model has also returned malformed structured
      // output, repeating the same fallback request cannot improve reliability.
      retryable: retryDecision.retryable
        && code !== "portfolio_visual_quality_gate_failed",
      retryDelaySeconds
    });
    if (failed?.status === "queued") {
      await enqueuePortfolioGenerationJob(job.id, retryDelaySeconds).catch(() => undefined);
    }
    const errorRecord = error && typeof error === "object" ? error as Record<string, unknown> : null;
    const diagnostic = errorRecord?.diagnostic && typeof errorRecord.diagnostic === "object"
      ? errorRecord.diagnostic as Record<string, unknown>
      : null;
    console.error("[portfolio-generation-worker] stage_failed", {
      jobId: job.id,
      stage: activeStage,
      code,
      errorName: typeof errorRecord?.name === "string" ? errorRecord.name.slice(0, 80) : "UnknownError",
      diagnosticReason: typeof diagnostic?.reason === "string" ? diagnostic.reason.slice(0, 100) : null,
      retryScheduled: failed?.status === "queued"
    });
    return NextResponse.json({ accepted: true, failed: failed?.status === "failed", retryScheduled: failed?.status === "queued" });
  }
}
