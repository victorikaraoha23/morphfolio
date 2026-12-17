import { after, NextRequest, NextResponse } from "next/server";
import { isSameOriginRequest } from "@/lib/security/request-origin.mjs";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getOwnerSession } from "@/lib/auth/session";
import { getDatabase } from "@/lib/db";
import { backgroundJobs, ownerAuditEvents, repositories } from "@/lib/db/schema";
import { processQueuedGitHubJobsAndContinue } from "@/lib/jobs/github";

export const runtime = "nodejs";
export const maxDuration = 60;

const requestSchema = z.object({ jobId: z.string().uuid() }).strict();

export async function POST(request: NextRequest) {
  const session = await getOwnerSession();
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!session.workspaceId) return NextResponse.json({ error: "Workspace context required." }, { status: 403 });
  const workspaceId = session.workspaceId;
  if (!isSameOriginRequest(request.headers.get("origin"), request.nextUrl.origin)) {
    return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  }

  const parsed = requestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "A valid job ID is required." }, { status: 400 });

  try {
    const db = getDatabase();
    const [job] = await db.select({
      id: backgroundJobs.id, jobType: backgroundJobs.jobType, payload: backgroundJobs.payload,
      status: backgroundJobs.status, dedupeKey: backgroundJobs.dedupeKey, lastErrorCode: backgroundJobs.lastErrorCode
    }).from(backgroundJobs).where(and(
      eq(backgroundJobs.id, parsed.data.jobId),
      eq(backgroundJobs.workspaceId, workspaceId)
    )).limit(1);
    if (!job) return NextResponse.json({ error: "Job not found." }, { status: 404 });
    if (job.status !== "failed") return NextResponse.json({ error: "Only failed jobs can be retried." }, { status: 409 });\n    if (job.lastErrorCode === "worker_lease_superseded") return NextResponse.json({ error: "A newer job already replaces this expired job." }, { status: 409 });

    const now = new Date();
    await db.transaction(async (tx) => {
      const [queued] = await tx.update(backgroundJobs).set({
        status: "queued", attempts: 0, availableAt: now, lockedAt: null, lockedBy: null,
        lastErrorCode: null, completedAt: null, updatedAt: now
      }).where(and(
        eq(backgroundJobs.id, job.id), eq(backgroundJobs.status, "failed"),
        eq(backgroundJobs.workspaceId, workspaceId)
      ))
        .returning({ id: backgroundJobs.id });
      if (!queued) throw new Error("job_retry_race");
      if (job.jobType === "github_repository_content_sync" && typeof job.payload.repositoryId === "string") {
        await tx.update(repositories).set({ syncStatus: "pending", safeErrorCode: null, updatedAt: now })
          .where(and(
            eq(repositories.id, job.payload.repositoryId),
            eq(repositories.workspaceId, workspaceId)
          ));
      }
      await tx.insert(ownerAuditEvents).values({
        workspaceId,
        actorGithubUserId: BigInt(session.githubUserId),
        action: "background_job_retry_requested",
        targetType: "background_job",
        targetId: job.id,
        metadata: { jobType: job.jobType }
      });
    });
    after(async () => { await processQueuedGitHubJobsAndContinue(request.nextUrl.origin, workspaceId); });
    return NextResponse.json({ success: true, jobId: job.id, status: "queued" }, { status: 202 });
  } catch {
    return NextResponse.json({ error: "The job could not be queued for retry. It may already be running." }, { status: 409 });
  }
}
