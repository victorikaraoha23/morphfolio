import "server-only";

import { Client } from "@upstash/qstash";
import { and, desc, eq, gte, lte, lt, or, sql } from "drizzle-orm";
import { getDatabase } from "@/lib/db";
import { aiUsageEvents, portfolioGenerationJobs } from "@/lib/db/schema";

const LEASE_MS = 4 * 60 * 1000;
const MAX_WORKER_EXECUTIONS = 20;

export type PortfolioGenerationConversationMessage = {
  role: "user" | "assistant";
  content: string;
};

export type CreatePortfolioGenerationJobInput = {
  portfolioId: string;
  workspaceId: string;
  idempotencyKey: string;
  inputSnapshot: Record<string, unknown>;
  conversation: PortfolioGenerationConversationMessage[];
};

export async function createPortfolioGenerationJob(input: CreatePortfolioGenerationJobInput) {
  const db = getDatabase();
  return db.transaction(async (tx) => {
    // Serialize creation per portfolio. The earlier route-level active-job
    // check remains a fast path, but this lock closes the check/insert race.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${input.workspaceId + ":" + input.portfolioId}, 0))`);

    const [idempotent] = await tx.select().from(portfolioGenerationJobs).where(and(
      eq(portfolioGenerationJobs.workspaceId, input.workspaceId),
      eq(portfolioGenerationJobs.idempotencyKey, input.idempotencyKey)
    )).limit(1);
    if (idempotent) {
      if (idempotent.portfolioId !== input.portfolioId) {
        throw new Error("portfolio_generation_idempotency_conflict");
      }
      return { job: idempotent, created: false };
    }

    const [active] = await tx.select({ id: portfolioGenerationJobs.id }).from(portfolioGenerationJobs).where(and(
      eq(portfolioGenerationJobs.workspaceId, input.workspaceId),
      eq(portfolioGenerationJobs.portfolioId, input.portfolioId),
      or(eq(portfolioGenerationJobs.status, "queued"), eq(portfolioGenerationJobs.status, "running"))
    )).limit(1);
    if (active) throw new Error("portfolio_generation_already_active");

    const [created] = await tx.insert(portfolioGenerationJobs).values({
      portfolioId: input.portfolioId,
      workspaceId: input.workspaceId,
      idempotencyKey: input.idempotencyKey,
      inputSnapshot: input.inputSnapshot,
      conversation: input.conversation,
      // Five total failed worker attempts are allowed for the generation job.
      // Successful stage checkpoints survive retries, and fallback selection
      // is tracked independently for the stage that actually failed.
      maxAttempts: 5
    }).onConflictDoNothing().returning();

    if (created) return { job: created, created: true };

    const [existing] = await tx.select().from(portfolioGenerationJobs).where(and(
      eq(portfolioGenerationJobs.workspaceId, input.workspaceId),
      eq(portfolioGenerationJobs.idempotencyKey, input.idempotencyKey)
    )).limit(1);
    if (!existing || existing.portfolioId !== input.portfolioId) {
      throw new Error("portfolio_generation_idempotency_conflict");
    }
    return { job: existing, created: false };
  });
}

/**
 * Compare-and-set lease claim. Duplicate QStash deliveries are safe: only one
 * worker can own the row, and expired workers cannot overwrite a newer lease.
 */

export async function attachPortfolioGenerationUsageEvent(jobId: string, workspaceId: string, eventId: string) {
  const [updated] = await getDatabase().update(portfolioGenerationJobs).set({
    inputSnapshot: sql`jsonb_set(${portfolioGenerationJobs.inputSnapshot}, '{usageEventId}', to_jsonb(${eventId}::text), true)`,
    updatedAt: new Date()
  }).where(and(
    eq(portfolioGenerationJobs.id, jobId),
    eq(portfolioGenerationJobs.workspaceId, workspaceId),
    eq(portfolioGenerationJobs.status, "queued")
  )).returning({ id: portfolioGenerationJobs.id });
  return Boolean(updated);
}

export async function failQueuedPortfolioGenerationJob(jobId: string, workspaceId: string, safeErrorCode: string) {
  const now = new Date();
  return getDatabase().transaction(async (tx) => {
    const [updated] = await tx.update(portfolioGenerationJobs).set({
      status: "failed", currentStage: "failed", safeErrorCode,
      lockedAt: null, lockedBy: null, completedAt: now, updatedAt: now
    }).where(and(
      eq(portfolioGenerationJobs.id, jobId),
      eq(portfolioGenerationJobs.workspaceId, workspaceId),
      eq(portfolioGenerationJobs.status, "queued")
    )).returning({ inputSnapshot: portfolioGenerationJobs.inputSnapshot });
    const usageEventId = updated?.inputSnapshot?.usageEventId;
    if (typeof usageEventId === "string") {
      await tx.update(aiUsageEvents).set({ status: "failed", safeErrorCode, completedAt: now })
        .where(and(eq(aiUsageEvents.id, usageEventId), eq(aiUsageEvents.workspaceId, workspaceId)));
    }
    return Boolean(updated);
  });
}

export async function claimPortfolioGenerationJob(jobId: string, workerId: string) {
  const now = new Date();
  const expiredBefore = new Date(now.getTime() - LEASE_MS);
  return getDatabase().transaction(async (tx) => {
    const [exhausted] = await tx.update(portfolioGenerationJobs).set({
      status: "failed", currentStage: "failed", safeErrorCode: "worker_lease_expired",
      lockedAt: null, lockedBy: null, completedAt: now, updatedAt: now
    }).where(and(
      eq(portfolioGenerationJobs.id, jobId),
      gte(portfolioGenerationJobs.workerExecutions, MAX_WORKER_EXECUTIONS),
      or(
        and(eq(portfolioGenerationJobs.status, "running"), lt(portfolioGenerationJobs.lockedAt, expiredBefore)),
        and(eq(portfolioGenerationJobs.status, "queued"), lte(portfolioGenerationJobs.availableAt, now))
      )
    )).returning({ workspaceId: portfolioGenerationJobs.workspaceId, inputSnapshot: portfolioGenerationJobs.inputSnapshot });
    const expiredUsageEventId = exhausted?.inputSnapshot?.usageEventId;
    if (typeof expiredUsageEventId === "string") {
      await tx.update(aiUsageEvents).set({ status: "failed", safeErrorCode: "worker_lease_expired", completedAt: now })
        .where(and(eq(aiUsageEvents.id, expiredUsageEventId), eq(aiUsageEvents.workspaceId, exhausted.workspaceId)));
    }

    const [job] = await tx.update(portfolioGenerationJobs).set({
      status: "running", workerExecutions: sql`${portfolioGenerationJobs.workerExecutions} + 1`,
      lockedAt: now, lockedBy: workerId, heartbeatAt: now,
      startedAt: sql`coalesce(${portfolioGenerationJobs.startedAt}, ${now})`, updatedAt: now
    }).where(and(
      eq(portfolioGenerationJobs.id, jobId),
      lt(portfolioGenerationJobs.workerExecutions, MAX_WORKER_EXECUTIONS),
      or(
        and(eq(portfolioGenerationJobs.status, "queued"), lte(portfolioGenerationJobs.availableAt, now)),
        and(eq(portfolioGenerationJobs.status, "running"), lt(portfolioGenerationJobs.lockedAt, expiredBefore))
      )
    )).returning();
    return job ?? null;
  });
}

export async function renewPortfolioGenerationJobLease(input: {
  jobId: string;
  workspaceId: string;
  workerId: string;
}) {
  const now = new Date();
  const activeAfter = new Date(now.getTime() - LEASE_MS);
  const [updated] = await getDatabase().update(portfolioGenerationJobs).set({
    lockedAt: now,
    heartbeatAt: now,
    updatedAt: now
  }).where(and(
    eq(portfolioGenerationJobs.id, input.jobId),
    eq(portfolioGenerationJobs.workspaceId, input.workspaceId),
    eq(portfolioGenerationJobs.status, "running"),
    eq(portfolioGenerationJobs.lockedBy, input.workerId),
    gte(portfolioGenerationJobs.lockedAt, activeAfter)
  )).returning({ id: portfolioGenerationJobs.id });
  return Boolean(updated);
}

export async function checkpointPortfolioGenerationJob(input: {
  jobId: string;
  workspaceId: string;
  workerId: string;
  stage: string;
  checkpoint: Record<string, unknown>;
}) {
  const now = new Date();
  // Preserve the attempt count across checkpoints so a failed stage retries with the fallback model.
  const [updated] = await getDatabase().update(portfolioGenerationJobs).set({
    currentStage: input.stage,
    checkpoint: input.checkpoint,
    heartbeatAt: now,
    updatedAt: now
  }).where(and(
    eq(portfolioGenerationJobs.id, input.jobId),
    eq(portfolioGenerationJobs.workspaceId, input.workspaceId),
    eq(portfolioGenerationJobs.status, "running"),
    eq(portfolioGenerationJobs.lockedBy, input.workerId),
    gte(portfolioGenerationJobs.lockedAt, new Date(now.getTime() - LEASE_MS))
  )).returning({ id: portfolioGenerationJobs.id });
  return Boolean(updated);
}

/** Release the current worker lease before publishing a checkpoint continuation. */
export async function releasePortfolioGenerationJobForContinuation(input: {
  jobId: string;
  workspaceId: string;
  workerId: string;
}) {
  const now = new Date();
  const activeAfter = new Date(now.getTime() - LEASE_MS);
  const [updated] = await getDatabase().update(portfolioGenerationJobs).set({
    status: "queued",
    lockedAt: null,
    lockedBy: null,
    availableAt: now,
    heartbeatAt: now,
    updatedAt: now
  }).where(and(
    eq(portfolioGenerationJobs.id, input.jobId),
    eq(portfolioGenerationJobs.workspaceId, input.workspaceId),
    eq(portfolioGenerationJobs.status, "running"),
    eq(portfolioGenerationJobs.lockedBy, input.workerId),
    gte(portfolioGenerationJobs.lockedAt, activeAfter)
  )).returning({ id: portfolioGenerationJobs.id });
  return Boolean(updated);
}

export async function completePortfolioGenerationJob(input: {
  jobId: string; workspaceId: string; workerId: string; revisionNumber: number; usageEventId?: string;
}) {
  const now = new Date();
  return getDatabase().transaction(async (tx) => {
    const [updated] = await tx.update(portfolioGenerationJobs).set({
      status: "succeeded", currentStage: "completed", resultRevisionNumber: input.revisionNumber,
      safeErrorCode: null, lockedAt: null, lockedBy: null, heartbeatAt: now, completedAt: now, updatedAt: now
    }).where(and(
      eq(portfolioGenerationJobs.id, input.jobId), eq(portfolioGenerationJobs.workspaceId, input.workspaceId),
      eq(portfolioGenerationJobs.status, "running"), eq(portfolioGenerationJobs.lockedBy, input.workerId),
      gte(portfolioGenerationJobs.lockedAt, new Date(now.getTime() - LEASE_MS))
    )).returning({ id: portfolioGenerationJobs.id });
    if (updated && input.usageEventId) {
      await tx.update(aiUsageEvents).set({ status: "succeeded", safeErrorCode: null, completedAt: now })
        .where(and(eq(aiUsageEvents.id, input.usageEventId), eq(aiUsageEvents.workspaceId, input.workspaceId)));
    }
    return Boolean(updated);
  });
}

export async function failPortfolioGenerationJob(input: {
  jobId: string; workspaceId: string; workerId: string; safeErrorCode: string;
  retryable: boolean; retryDelaySeconds?: number;
}) {
  const now = new Date();
  return getDatabase().transaction(async (tx) => {
    const [current] = await tx.select({
      attempts: portfolioGenerationJobs.attempts,
      maxAttempts: portfolioGenerationJobs.maxAttempts,
      inputSnapshot: portfolioGenerationJobs.inputSnapshot
    }).from(portfolioGenerationJobs).where(and(
      eq(portfolioGenerationJobs.id, input.jobId), eq(portfolioGenerationJobs.workspaceId, input.workspaceId),
      eq(portfolioGenerationJobs.status, "running"), eq(portfolioGenerationJobs.lockedBy, input.workerId)
    )).limit(1);
    if (!current) return null;

    const retry = input.retryable && current.attempts + 1 < current.maxAttempts;
    const availableAt = new Date(now.getTime() + Math.max(0, input.retryDelaySeconds ?? 15) * 1000);
    const [updated] = await tx.update(portfolioGenerationJobs).set({
      status: retry ? "queued" : "failed", currentStage: retry ? "retry_wait" : "failed",
      attempts: retry ? current.attempts + 1 : current.attempts,
      safeErrorCode: input.safeErrorCode, availableAt: retry ? availableAt : now,
      lockedAt: null, lockedBy: null, heartbeatAt: now, completedAt: retry ? null : now, updatedAt: now
    }).where(and(
      eq(portfolioGenerationJobs.id, input.jobId), eq(portfolioGenerationJobs.workspaceId, input.workspaceId),
      eq(portfolioGenerationJobs.status, "running"), eq(portfolioGenerationJobs.lockedBy, input.workerId),
      eq(portfolioGenerationJobs.attempts, current.attempts),
      gte(portfolioGenerationJobs.lockedAt, new Date(now.getTime() - LEASE_MS))
    )).returning();

    if (updated && !retry) {
      const usageEventId = current.inputSnapshot?.usageEventId;
      if (typeof usageEventId === "string") {
        await tx.update(aiUsageEvents).set({ status: "failed", safeErrorCode: input.safeErrorCode, completedAt: now })
          .where(and(eq(aiUsageEvents.id, usageEventId), eq(aiUsageEvents.workspaceId, input.workspaceId)));
      }
    }
    return updated ?? null;
  });
}

export async function cancelPortfolioGenerationJob(jobId: string, workspaceId: string) {
  const now = new Date();
  return getDatabase().transaction(async (tx) => {
    const [updated] = await tx.update(portfolioGenerationJobs).set({
      status: "cancelled", currentStage: "cancelled", lockedAt: null, lockedBy: null,
      completedAt: now, updatedAt: now
    }).where(and(
      eq(portfolioGenerationJobs.id, jobId), eq(portfolioGenerationJobs.workspaceId, workspaceId),
      or(eq(portfolioGenerationJobs.status, "queued"), and(
        eq(portfolioGenerationJobs.status, "running"), sql`${portfolioGenerationJobs.currentStage} <> 'finalizing'`
      ))
    )).returning({ inputSnapshot: portfolioGenerationJobs.inputSnapshot });
    const usageEventId = updated?.inputSnapshot?.usageEventId;
    if (typeof usageEventId === "string") {
      await tx.update(aiUsageEvents).set({ status: "failed", safeErrorCode: "portfolio_generation_cancelled", completedAt: now })
        .where(and(eq(aiUsageEvents.id, usageEventId), eq(aiUsageEvents.workspaceId, workspaceId)));
    }
    return Boolean(updated);
  });
}

export async function getLatestActivePortfolioGenerationJob(workspaceId: string, portfolioId?: string) {
  const [job] = await getDatabase().select({ id: portfolioGenerationJobs.id, status: portfolioGenerationJobs.status })
    .from(portfolioGenerationJobs).where(and(
      eq(portfolioGenerationJobs.workspaceId, workspaceId),
      or(eq(portfolioGenerationJobs.status, "queued"), eq(portfolioGenerationJobs.status, "running")),
      ...(portfolioId ? [eq(portfolioGenerationJobs.portfolioId, portfolioId)] : [])
    ))
    .orderBy(desc(portfolioGenerationJobs.createdAt)).limit(1);
  return job ?? null;
}

export async function getPortfolioGenerationJobByIdempotencyKey(idempotencyKey: string, workspaceId: string) {
  const [job] = await getDatabase().select().from(portfolioGenerationJobs).where(and(
    eq(portfolioGenerationJobs.workspaceId, workspaceId),
    eq(portfolioGenerationJobs.idempotencyKey, idempotencyKey)
  )).limit(1);
  return job ?? null;
}

export async function getPortfolioGenerationJobForWorker(jobId: string) {
  const [job] = await getDatabase().select().from(portfolioGenerationJobs).where(
    eq(portfolioGenerationJobs.id, jobId)
  ).limit(1);
  return job ?? null;
}

export async function getPortfolioGenerationJob(jobId: string, workspaceId: string) {
  const [job] = await getDatabase().select({
    id: portfolioGenerationJobs.id,
    status: portfolioGenerationJobs.status,
    currentStage: portfolioGenerationJobs.currentStage,
    safeErrorCode: portfolioGenerationJobs.safeErrorCode,
    resultRevisionNumber: portfolioGenerationJobs.resultRevisionNumber,
    attempts: portfolioGenerationJobs.attempts,
    maxAttempts: portfolioGenerationJobs.maxAttempts,
    createdAt: portfolioGenerationJobs.createdAt,
    updatedAt: portfolioGenerationJobs.updatedAt,
    completedAt: portfolioGenerationJobs.completedAt,
    checkpoint: portfolioGenerationJobs.checkpoint
  }).from(portfolioGenerationJobs).where(and(
    eq(portfolioGenerationJobs.id, jobId),
    eq(portfolioGenerationJobs.workspaceId, workspaceId)
  )).limit(1);
  return job ?? null;
}

/** QStash is only a wake-up signal; PostgreSQL job state and leases are authoritative. */
export async function enqueuePortfolioGenerationJob(jobId: string, delaySeconds = 0) {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (!appUrl) throw new Error("portfolio_generation_dispatch_url_missing");
  const destination = new URL("/api/internal/portfolio-generation/worker", appUrl);
  if (process.env.VERCEL_ENV === "production" && destination.protocol !== "https:") {
    throw new Error("portfolio_generation_dispatch_https_required");
  }
  const client = Client.fromEnv({ enableTelemetry: false });
  await client.publishJSON({
    url: destination.toString(),
    body: { jobId },
    retries: 3,
    ...(delaySeconds > 0 ? { delay: Math.min(300, Math.max(1, Math.floor(delaySeconds))) } : {})
  });
}
