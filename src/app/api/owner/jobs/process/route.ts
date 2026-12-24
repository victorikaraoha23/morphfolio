import { NextRequest, NextResponse } from "next/server";
import { count, and, eq } from "drizzle-orm";

import { getOwnerSession } from "@/lib/auth/session";
import { getDatabase } from "@/lib/db";
import { backgroundJobs, ownerAuditEvents } from "@/lib/db/schema";
import { isSameOriginRequest } from "@/lib/security/request-origin.mjs";
import { enqueueGitHubJobProcessing, processQueuedGitHubJobs } from "@/lib/jobs/github";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: NextRequest) {
  const session = await getOwnerSession();
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!session.workspaceId) return NextResponse.json({ error: "Workspace context required." }, { status: 403 });
  if (!isSameOriginRequest(request.headers.get("origin"), request.nextUrl.origin)) {
    return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  }

  const workspaceId = session.workspaceId;
  const db = getDatabase();

  try {
    // Always invoke the bounded worker: it must be allowed to recover expired
    // leases even when the queue has zero queued rows and only running rows.
    const result = await processQueuedGitHubJobs(workspaceId);
    if (result.processed > 0) await enqueueGitHubJobProcessing(workspaceId);
    const [after] = await db.select({ total: count() }).from(backgroundJobs).where(and(
      eq(backgroundJobs.workspaceId, workspaceId),
      eq(backgroundJobs.status, "queued")
    ));

    if (result.processed > 0) {
      await db.insert(ownerAuditEvents).values({
        workspaceId,
        actorGithubUserId: BigInt(session.githubUserId),
        action: "background_jobs_batch_processed",
        targetType: "background_job_queue",
        targetId: workspaceId,
        metadata: { ...result, queuedRemaining: after?.total ?? 0 }
      });
    }

    return NextResponse.json({ ...result, queuedRemaining: after?.total ?? 0 });
  } catch {
    return NextResponse.json({ error: "The queue could not be processed. Try again shortly." }, { status: 500 });
  }
}
