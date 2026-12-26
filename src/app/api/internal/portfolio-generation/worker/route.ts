import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { createPortfolioRevision } from "@/lib/cms/snapshot";
import { completeAiGeneration } from "@/lib/ai/usage";
import { getSafeAiErrorCode } from "@/lib/ai/error-code.mjs";
import { validateAiAuthoredDocument } from "@/lib/templates/ai-authored-site";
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
  generatePortfolioDesign,
  generatePortfolioPlan,
  type PortfolioGenerationSnapshot
} from "@/lib/jobs/portfolio-generation-pipeline";

export const runtime = "nodejs";
export const maxDuration = 60;

const RETRYABLE_CODES = new Set([
  "ai_provider_timeout", "ai_provider_unavailable", "ai_provider_rate_limited",
  "ai_provider_request_failed", "ai_invalid_structured_output"
]);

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

  const snapshot = job.inputSnapshot as unknown as PortfolioGenerationSnapshot & {
    expectedRevisionNumber: number;
    usageEventId: string;
  };
  const checkpoint = (job.checkpoint ?? {}) as Record<string, unknown>;

  try {
    if (!snapshot.context || !snapshot.usageEventId || !Number.isInteger(snapshot.expectedRevisionNumber)) {
      throw new Error("portfolio_generation_snapshot_invalid");
    }

    if (!checkpoint.plan) {
      const plan = await generatePortfolioPlan(snapshot, job.workspaceId);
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
    if (!checkpoint.design) {
      const design = await generatePortfolioDesign(snapshot, plan, job.workspaceId);
      const saved = await checkpointPortfolioGenerationJob({
        jobId: job.id, workspaceId: job.workspaceId, workerId,
        stage: "finalizing", checkpoint: { plan, design }
      });
      if (!saved) return NextResponse.json({ accepted: true, ignored: true });
      try { await enqueuePortfolioGenerationJob(job.id); }
      catch { return NextResponse.json({ error: "The finalization stage could not be queued." }, { status: 503 }); }
      return NextResponse.json({ accepted: true, stage: "design" });
    }

    const leaseValid = await renewPortfolioGenerationJobLease({ jobId: job.id, workspaceId: job.workspaceId, workerId });
    if (!leaseValid) return NextResponse.json({ accepted: true, ignored: true });
    const design = portfolioSiteDesignSchema.parse(checkpoint.design);
    validateAiAuthoredDocument(design.pages, design.css);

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
    await completeAiGeneration(snapshot.usageEventId, job.workspaceId, "succeeded");
    let completed = false;
    try {
      completed = await completePortfolioGenerationJob({
        jobId: job.id, workspaceId: job.workspaceId, workerId,
        revisionNumber: revision.revisionNumber
      });
    } catch {
      // The immutable revision is already committed. The scheduled watchdog
      // will replay this idempotent finalization and close the job ledger.
    }
    return NextResponse.json({ accepted: true, completed, revisionNumber: revision.revisionNumber });
  } catch (error) {
    const code = getSafeAiErrorCode(error);
    const failed = await failPortfolioGenerationJob({
      jobId: job.id,
      workspaceId: job.workspaceId,
      workerId,
      safeErrorCode: code,
      retryable: RETRYABLE_CODES.has(code),
      retryDelaySeconds: 15
    });
    if (failed?.status === "queued") {
      await enqueuePortfolioGenerationJob(job.id, 15).catch(() => undefined);
    } else if (failed?.status === "failed" && snapshot.usageEventId) {
      await completeAiGeneration(snapshot.usageEventId, job.workspaceId, "failed", code).catch(() => undefined);
    }
    console.error("[portfolio-generation-worker] stage_failed", {
      jobId: job.id, stage: job.currentStage, code, retryScheduled: failed?.status === "queued"
    });
    return NextResponse.json({ accepted: true, failed: failed?.status === "failed", retryScheduled: failed?.status === "queued" });
  }
}
