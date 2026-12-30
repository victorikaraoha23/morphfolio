import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { getOwnerSession } from "@/lib/auth/session";
import { cancelPortfolioGenerationJob, getPortfolioGenerationJob } from "@/lib/jobs/portfolio-generation";
import { isSameOriginRequest } from "@/lib/security/request-origin.mjs";

export const runtime = "nodejs";

const paramsSchema = z.object({ jobId: z.string().uuid() });

export async function GET(_request: NextRequest, context: { params: Promise<{ jobId: string }> }) {
  const session = await getOwnerSession();
  if (!session?.workspaceId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const params = paramsSchema.safeParse(await context.params);
  if (!params.success) return NextResponse.json({ error: "Generation was not found." }, { status: 404 });
  const job = await getPortfolioGenerationJob(params.data.jobId, session.workspaceId);
  if (!job) return NextResponse.json({ error: "Generation was not found." }, { status: 404 });
  const checkpoint = job.checkpoint as {
    design?: { title?: string; description?: string; missingInformation?: string[] };
    repairedDesign?: { title?: string; description?: string; missingInformation?: string[] };
    plan?: { title?: string; description?: string; missingInformation?: string[] };
    renderQa?: {
      status?: "passed" | "failed";
      static?: { status?: "passed" | "failed"; checks?: Array<{ name: string; status: "passed" | "failed"; detail?: string }> };
      browser?: { status?: "not_run" | "unavailable" | "passed" | "needs_repair" };
      visual?: {
        status?: "passed" | "needs_repair" | "unavailable";
        score?: number;
        scores?: { artDirection: number; visualHierarchy: number; typography: number; responsiveDesign: number; contentPresentation: number; accessibility: number };
        summary?: string;
        findings?: Array<{ severity: "critical" | "major" | "minor"; page: string; issue: string; correction: string }>;
        pagesCaptured?: string[];
        browserErrors?: string[];
        browserDiagnostics?: Array<{ page: string; viewport: string; width: number; contentWidth: number; height: number; horizontalOverflow: boolean; brokenImages: number; missingAlt: number; emptyLinks: number }>;
      };
    };
  };
  const designSummary = checkpoint.design ?? checkpoint.repairedDesign ?? checkpoint.plan;
  return NextResponse.json({ job: {
    id: job.id, status: job.status, currentStage: job.currentStage,
    safeErrorCode: job.safeErrorCode, resultRevisionNumber: job.resultRevisionNumber,
    createdAt: job.createdAt, updatedAt: job.updatedAt, completedAt: job.completedAt,
    design: designSummary ? {
      title: designSummary.title ?? "Your portfolio",
      description: designSummary.description ?? "",
      missingInformation: designSummary.missingInformation ?? []
    } : null,
    quality: checkpoint.renderQa ? {
      status: checkpoint.renderQa.status ?? "failed",
      static: {
        status: checkpoint.renderQa.static?.status ?? "unavailable",
        checks: (checkpoint.renderQa.static?.checks ?? []).slice(0, 40)
      },
      browser: { status: checkpoint.renderQa.visual?.status ?? checkpoint.renderQa.browser?.status ?? "not_run" },
      visual: checkpoint.renderQa.visual ? {
        status: checkpoint.renderQa.visual.status ?? "unavailable",
        score: checkpoint.renderQa.visual.score,
        scores: checkpoint.renderQa.visual.scores,
        summary: checkpoint.renderQa.visual.summary,
        findings: (checkpoint.renderQa.visual.findings ?? []).slice(0, 12),
        pagesCaptured: (checkpoint.renderQa.visual.pagesCaptured ?? []).slice(0, 8),
        browserErrors: (checkpoint.renderQa.visual.browserErrors ?? []).slice(0, 8),
        browserDiagnostics: (checkpoint.renderQa.visual.browserDiagnostics ?? []).slice(0, 12)
      } : null
    } : null
  } }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function DELETE(request: NextRequest, context: { params: Promise<{ jobId: string }> }) {
  const session = await getOwnerSession();
  if (!session?.workspaceId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!isSameOriginRequest(request.headers.get("origin"), request.nextUrl.origin)) {
    return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  }
  const params = paramsSchema.safeParse(await context.params);
  if (!params.success) return NextResponse.json({ error: "Generation was not found." }, { status: 404 });
  const cancelled = await cancelPortfolioGenerationJob(params.data.jobId, session.workspaceId);
  if (!cancelled) return NextResponse.json({ error: "This generation can no longer be cancelled." }, { status: 409 });
  return NextResponse.json({ cancelled: true }, { headers: { "Cache-Control": "private, no-store" } });
}
