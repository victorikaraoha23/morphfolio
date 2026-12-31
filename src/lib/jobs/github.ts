import "server-only";

import { randomUUID } from "node:crypto";
import { Client } from "@upstash/qstash";
import { and, asc, eq, inArray, isNotNull, isNull, lt, lte, ne, sql } from "drizzle-orm";
import { z } from "zod";

import { getDatabase } from "@/lib/db";
import {
  backgroundJobs,
  githubInstallations,
  ownerAuditEvents,
  projects,
  repositories,
  webhookDeliveries,
  workspaces
} from "@/lib/db/schema";
import { RepositoryInventorySyncError, syncGitHubRepositoryInventory } from "@/lib/github/inventory";
import { getExpiredLeaseRecoveryAction, getMaxAttemptsForError, getRepositoryFailureState } from "@/lib/jobs/policy.mjs";
import {
  enqueuePendingRepositoryContentJobs,
  syncRepositoryReadmeAndGenerateDraft
} from "@/lib/github/content";

const MAX_ATTEMPTS = 8;
const LEASE_MS = 5 * 60 * 1000;
const inventoryJobPayloadSchema = z.object({
  githubInstallationId: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  triggerType: z.enum(["manual", "webhook", "reconciliation"]).optional()
});
const contentJobPayloadSchema = z.object({ repositoryId: z.string().uuid(), ref: z.string().max(255).optional() });

type JobResult = { processed: number; succeeded: number; retried: number; failed: number };

async function claimNextJob(workerId: string, jobType?: typeof backgroundJobs.$inferSelect.jobType, workspaceId?: string) {
  const db = getDatabase();
  const now = new Date();
  const expiredBefore = new Date(now.getTime() - LEASE_MS);

  const terminalLeases = await db.select({
    id: backgroundJobs.id,
    workspaceId: backgroundJobs.workspaceId,
    webhookDeliveryId: backgroundJobs.webhookDeliveryId,
    jobType: backgroundJobs.jobType,
    payload: backgroundJobs.payload
  }).from(backgroundJobs).where(and(
    eq(backgroundJobs.status, "running"),
    lt(backgroundJobs.lockedAt, expiredBefore),
    workspaceId ? eq(backgroundJobs.workspaceId, workspaceId) : undefined,
    sql`${backgroundJobs.attempts} >= ${backgroundJobs.maxAttempts}`
  ));
  for (const job of terminalLeases) {
    // Compare-and-set the lease: a worker may have completed after the
    // expired-lease scan. Never overwrite a completed or renewed job.
    const [failedJob] = await db.update(backgroundJobs).set({
      status: "failed", lockedAt: null, lockedBy: null,
      lastErrorCode: "worker_lease_expired", completedAt: now, updatedAt: now
    }).where(and(
      eq(backgroundJobs.id, job.id),
      eq(backgroundJobs.status, "running"),
      lt(backgroundJobs.lockedAt, expiredBefore),
      sql`${backgroundJobs.attempts} >= ${backgroundJobs.maxAttempts}`
    )).returning({ id: backgroundJobs.id });

    if (!failedJob) continue;

    if (job.jobType === "github_repository_content_sync" && job.workspaceId) {
      const payload = contentJobPayloadSchema.safeParse(job.payload);
      if (payload.success) await db.update(repositories).set({
        syncStatus: "failed", safeErrorCode: "worker_lease_expired", updatedAt: now
      }).where(and(eq(repositories.id, payload.data.repositoryId), eq(repositories.workspaceId, job.workspaceId)));
    }
    if (!job.webhookDeliveryId || !job.workspaceId) continue;
    await db.update(webhookDeliveries).set({
      processingStatus: "failed", processedAt: now, safeErrorCode: "worker_lease_expired"
    }).where(and(
      eq(webhookDeliveries.id, job.webhookDeliveryId),
      eq(webhookDeliveries.workspaceId, job.workspaceId)
    ));
  }

  // Recover retryable leases without re-queuing a row into a dedupe key that
  // may already have a newer queued successor. The partial unique index permits
  // only one queued row per dedupe key; preserve the newer row and retire the
  // stale lease instead of allowing one collision to block the entire worker.
  const retryableLeases = await db.select({
    id: backgroundJobs.id, workspaceId: backgroundJobs.workspaceId,
    jobType: backgroundJobs.jobType, payload: backgroundJobs.payload,
    dedupeKey: backgroundJobs.dedupeKey, webhookDeliveryId: backgroundJobs.webhookDeliveryId
  }).from(backgroundJobs).where(and(
    eq(backgroundJobs.status, "running"),
    lt(backgroundJobs.lockedAt, expiredBefore),
    workspaceId ? eq(backgroundJobs.workspaceId, workspaceId) : undefined,
    sql`${backgroundJobs.attempts} < ${backgroundJobs.maxAttempts}`
  ));

  for (const job of retryableLeases) {
    const [successor] = await db.select({ id: backgroundJobs.id }).from(backgroundJobs).where(and(
      eq(backgroundJobs.dedupeKey, job.dedupeKey),
      eq(backgroundJobs.status, "queued"),
      ne(backgroundJobs.id, job.id)
    )).limit(1);

    const recoveryAction = getExpiredLeaseRecoveryAction(Boolean(successor));
    let recovered = false;
    if (recoveryAction === "supersede") {
      // Claim the stale lease before changing any related state. The worker may
      // have completed after the scan; a failed compare-and-set must be a no-op.
      const [superseded] = await db.update(backgroundJobs).set({
        status: "failed", lockedAt: null, lockedBy: null,
        lastErrorCode: "worker_lease_superseded", completedAt: now, updatedAt: now
      }).where(and(
        eq(backgroundJobs.id, job.id),
        eq(backgroundJobs.status, "running"),
        lt(backgroundJobs.lockedAt, expiredBefore),
        sql`${backgroundJobs.attempts} < ${backgroundJobs.maxAttempts}`
      )).returning({ id: backgroundJobs.id });
      recovered = Boolean(superseded);
    } else {
      // Re-check the queued successor predicate in the UPDATE to avoid the
      // common race with a newer webhook/reconciliation enqueue.
      const [requeued] = await db.update(backgroundJobs).set({
        status: "queued", lockedAt: null, lockedBy: null,
        availableAt: now, lastErrorCode: "worker_lease_expired", updatedAt: now
      }).where(and(
        eq(backgroundJobs.id, job.id),
        eq(backgroundJobs.status, "running"),
        lt(backgroundJobs.lockedAt, expiredBefore),
        sql`${backgroundJobs.attempts} < ${backgroundJobs.maxAttempts}`,
        sql`NOT EXISTS (
          SELECT 1 FROM background_jobs successor
          WHERE successor.dedupe_key = ${backgroundJobs.dedupeKey}
            AND successor.status = 'queued'
        )`
      )).returning({ id: backgroundJobs.id });
      recovered = Boolean(requeued);
    }

    // Do not touch projections unless this recovery actually won its CAS.
    if (!recovered) continue;

    const expectedJobStatus = recoveryAction === "supersede" ? "failed" : "queued";
    const expectedErrorCode = recoveryAction === "supersede"
      ? "worker_lease_superseded" : "worker_lease_expired";
    // A different worker may claim and finish the re-queued job immediately
    // after the CAS. Guard each projection UPDATE against that newer state so
    // recovery cannot overwrite a subsequent worker's syncing/success result.
    const stillRecovered = sql`EXISTS (
      SELECT 1 FROM background_jobs recovered_job
      WHERE recovered_job.id = ${job.id}
        AND recovered_job.status = ${expectedJobStatus}
        AND recovered_job.last_error_code = ${expectedErrorCode}
    )`;

    if (job.webhookDeliveryId && job.workspaceId) {
      await db.update(webhookDeliveries).set(
        recoveryAction === "supersede"
          ? { processingStatus: "failed", processedAt: now, safeErrorCode: "worker_lease_superseded" }
          : { processingStatus: "queued", processedAt: null, safeErrorCode: "worker_lease_expired" }
      ).where(and(
        eq(webhookDeliveries.id, job.webhookDeliveryId),
        eq(webhookDeliveries.workspaceId, job.workspaceId),
        stillRecovered
      ));
    }

    if (job.jobType === "github_repository_content_sync" && job.workspaceId) {
      const payload = contentJobPayloadSchema.safeParse(job.payload);
      if (payload.success) await db.update(repositories).set({
        syncStatus: "pending",
        safeErrorCode: expectedErrorCode,
        updatedAt: now
      }).where(and(
        eq(repositories.id, payload.data.repositoryId),
        eq(repositories.workspaceId, job.workspaceId),
        stillRecovered
      ));
    }
  }

  return db.transaction(async (tx) => {
    // Serialize claims per workspace. The workspace row lock plus a fresh
    // running-job check prevents concurrent owner requests or global workers
    // from starting multiple jobs in the same workspace.
    if (workspaceId) {
      await tx.select({ id: workspaces.id }).from(workspaces)
        .where(eq(workspaces.id, workspaceId))
        .limit(1)
        .for("update");
    }

    const [job] = await tx.select().from(backgroundJobs)
      .where(and(
        eq(backgroundJobs.status, "queued"),
        lte(backgroundJobs.availableAt, now),
        sql.raw("NOT EXISTS (SELECT 1 FROM background_jobs active_job WHERE active_job.dedupe_key = background_jobs.dedupe_key AND active_job.status = 'running')"),
        sql.raw("NOT EXISTS (SELECT 1 FROM background_jobs active_workspace_job WHERE active_workspace_job.workspace_id = background_jobs.workspace_id AND active_workspace_job.status = 'running')"),
        isNotNull(backgroundJobs.workspaceId),
        workspaceId ? eq(backgroundJobs.workspaceId, workspaceId) : undefined,
        jobType ? eq(backgroundJobs.jobType, jobType) : undefined
      ))
      .orderBy(sql`CASE WHEN ${backgroundJobs.jobType} = 'github_inventory_sync' THEN 0 ELSE 1 END`, asc(backgroundJobs.createdAt))
      .limit(1)
      .for("update", { skipLocked: true });

    if (!job) return null;

    if (!workspaceId) {
      await tx.select({ id: workspaces.id }).from(workspaces)
        .where(eq(workspaces.id, job.workspaceId))
        .limit(1)
        .for("update");
    }

    // Re-check after acquiring the workspace lock: another claimant may have
    // selected a different row for this workspace before the lock was granted.
    const [activeWorkspaceJob] = await tx.select({ id: backgroundJobs.id }).from(backgroundJobs)
      .where(and(
        eq(backgroundJobs.workspaceId, job.workspaceId),
        eq(backgroundJobs.status, "running")
      ))
      .limit(1);
    if (activeWorkspaceJob) return null;

    const [claimed] = await tx.update(backgroundJobs).set({
      status: "running",
      attempts: job.attempts + 1,
      lockedAt: now,
      lockedBy: workerId,
      updatedAt: now
    }).where(and(eq(backgroundJobs.id, job.id), eq(backgroundJobs.status, "queued")))
      .returning();
    return claimed ?? null;
  });
}

async function uninstallInstallation(githubInstallationId: number, workspaceId: string) {
  const db = getDatabase();
  const [installation] = await db.select().from(githubInstallations)
    .where(and(eq(githubInstallations.githubInstallationId, BigInt(githubInstallationId)), eq(githubInstallations.workspaceId, workspaceId)))
    .limit(1);
  if (!installation || installation.uninstalledAt) return;

  const now = new Date();
  await db.transaction(async (tx) => {
    await tx.update(githubInstallations).set({
      uninstalledAt: now, suspendedAt: null, updatedAt: now
    }).where(and(
      eq(githubInstallations.id, installation.id),
      eq(githubInstallations.workspaceId, workspaceId)
    ));

    const affectedRepositories = await tx.update(repositories).set({
      isAccessible: false,
      syncStatus: "inaccessible",
      safeErrorCode: "github_app_uninstalled",
      updatedAt: now
    }).where(and(eq(repositories.workspaceId, workspaceId), eq(repositories.installationId, installation.id)))
      .returning({ id: repositories.id });

    if (affectedRepositories.length) {
      const affectedProjects = await tx.select({ id: projects.id }).from(projects)
        .where(and(eq(projects.workspaceId, workspaceId), inArray(projects.repositoryId, affectedRepositories.map((row) => row.id))));
      for (const project of affectedProjects) {
        await tx.execute(sql`SELECT unpublish_ineligible_project(${project.id}::uuid)`);
      }
    }

    await tx.insert(ownerAuditEvents).values({
      workspaceId,
      actorGithubUserId: installation.accountGithubId,
      action: "github_installation_uninstalled",
      targetType: "github_installation",
      targetId: String(githubInstallationId),
      metadata: { repositoriesMadeInaccessible: affectedRepositories.length }
    });
  });
}

async function executeJob(job: typeof backgroundJobs.$inferSelect, workerDeadlineAtMs: number) {
  if (job.jobType === "github_repository_content_sync") {
    const payload = contentJobPayloadSchema.safeParse(job.payload);
    if (!payload.success) throw new Error("invalid_content_job_payload");
    await getDatabase().update(repositories).set({
      syncStatus: "syncing", safeErrorCode: null, updatedAt: new Date()
    }).where(and(eq(repositories.id, payload.data.repositoryId), eq(repositories.workspaceId, job.workspaceId!)));
    if (!job.workspaceId) throw new Error("job_workspace_missing");
    await syncRepositoryReadmeAndGenerateDraft(payload.data.repositoryId, job.workspaceId, payload.data.ref, { deadlineAtMs: workerDeadlineAtMs });
    return;
  }

  const payload = inventoryJobPayloadSchema.safeParse(job.payload);
  if (!payload.success) throw new Error("invalid_inventory_job_payload");

  if (job.jobType === "github_installation_deleted") {
    if (!job.workspaceId) throw new Error("job_workspace_missing");
    await uninstallInstallation(payload.data.githubInstallationId, job.workspaceId);
    return;
  }

  const db = getDatabase();
  const [installation] = await db.select({
    accountGithubId: githubInstallations.accountGithubId,
    workspaceId: githubInstallations.workspaceId
  }).from(githubInstallations).where(and(
    eq(githubInstallations.githubInstallationId, BigInt(payload.data.githubInstallationId)),
    eq(githubInstallations.workspaceId, job.workspaceId!),
    isNull(githubInstallations.uninstalledAt)
  )).limit(1);

  // Delayed events after an uninstall must never restore the installation.
  if (!installation) return;

  const ownerId = Number(installation.accountGithubId);
  if (!Number.isSafeInteger(ownerId) || ownerId <= 0) throw new Error("invalid_owner_identity");

  if (!job.workspaceId || installation.workspaceId !== job.workspaceId) throw new Error("job_workspace_mismatch");
  await syncGitHubRepositoryInventory(ownerId, job.workspaceId, payload.data.triggerType ?? "webhook");
  await enqueuePendingRepositoryContentJobs(ownerId, job.workspaceId!);
}

async function completeJob(job: typeof backgroundJobs.$inferSelect): Promise<boolean> {
  const db = getDatabase();
  const now = new Date();
  const condition = and(
    eq(backgroundJobs.id, job.id),
    eq(backgroundJobs.status, "running"),
    eq(backgroundJobs.lockedBy, job.lockedBy!)
  );
  const [completed] = await db.update(backgroundJobs).set({
    status: "succeeded",
    lockedAt: null,
    lockedBy: null,
    lastErrorCode: null,
    completedAt: now,
    updatedAt: now
  }).where(condition).returning({ id: backgroundJobs.id });
  if (completed && job.webhookDeliveryId) {
    await db.update(webhookDeliveries).set({
      processingStatus: "processed", processedAt: now, safeErrorCode: null
    }).where(and(eq(webhookDeliveries.id, job.webhookDeliveryId), eq(webhookDeliveries.workspaceId, job.workspaceId!)));
  }
  return Boolean(completed);
}

async function failJob(job: typeof backgroundJobs.$inferSelect, error: unknown): Promise<"retried" | "failed" | "lease_lost"> {
  const db = getDatabase();
  const now = new Date();
  const safeErrorCode = error instanceof RepositoryInventorySyncError
    ? error.safeCode
    : error instanceof Error && /^[a-z0-9_]{3,80}$/i.test(error.message)
      ? error.message
      : "github_sync_job_failed";
  const permanentErrors = new Set([
    "installation_suspended",
    "installation_permissions_invalid",
    "installation_owner_mismatch",
    "repository_owner_mismatch",
    "invalid_saved_installation",
    "invalid_owner_identity",
    "installation_not_connected",
    "repository_not_found",
    "repository_ineligible",
    "readme_too_large",
    "readme_empty",
    "github_readme_response_invalid",
    "readme_response_too_large",
    "readme_not_found",
    "repository_owner_mismatch",
    "github_repository_response_invalid",
    "github_repository_response_too_large",
    "github_head_response_invalid",
    "github_head_fetch_404",
    "repository_analysis_input_invalid",
    "repository_evidence_invalid",
    "ai_provider_auth_failed",
    "ai_model_not_found"
  ]);
  const maxAttempts = getMaxAttemptsForError(safeErrorCode, job.maxAttempts, MAX_ATTEMPTS);
  const terminal = permanentErrors.has(safeErrorCode) || job.attempts >= maxAttempts;
  const delaySeconds = Math.min(3600, 2 ** Math.max(0, job.attempts - 1));
  const availableAt = new Date(now.getTime() + delaySeconds * 1000);

  const [updated] = await db.update(backgroundJobs).set({
    status: terminal ? "failed" : "queued",
    lockedAt: null,
    lockedBy: null,
    lastErrorCode: safeErrorCode,
    availableAt,
    completedAt: terminal ? now : null,
    updatedAt: now
  }).where(and(
    eq(backgroundJobs.id, job.id),
    eq(backgroundJobs.status, "running"),
    eq(backgroundJobs.lockedBy, job.lockedBy!)
  )).returning({ id: backgroundJobs.id });

  if (!updated) return "lease_lost";

  // A retry can be claimed immediately after the job CAS above. Only project
  // this failure while the same attempt is still queued/failed; the attempts
  // predicate prevents an older failure from overwriting a later retry.
  const stillFailedAttempt = sql`EXISTS (
    SELECT 1 FROM background_jobs failed_job
    WHERE failed_job.id = ${job.id}
      AND failed_job.status = ${terminal ? "failed" : "queued"}
      AND failed_job.attempts = ${job.attempts}
      AND failed_job.last_error_code = ${safeErrorCode}
  )`;

  if (job.jobType === "github_repository_content_sync" && job.workspaceId) {
    const payload = contentJobPayloadSchema.safeParse(job.payload);
    if (payload.success) {
      const repositoryState = getRepositoryFailureState(terminal, safeErrorCode);
      await db.update(repositories).set({
        syncStatus: repositoryState.syncStatus, safeErrorCode: repositoryState.safeErrorCode, updatedAt: now
      }).where(and(
        eq(repositories.id, payload.data.repositoryId),
        eq(repositories.workspaceId, job.workspaceId),
        stillFailedAttempt
      ));
    }
  }
  if (job.webhookDeliveryId && job.workspaceId) {
    await db.update(webhookDeliveries).set({
      processingStatus: terminal ? "failed" : "queued",
      processedAt: terminal ? now : null,
      safeErrorCode
    }).where(and(
      eq(webhookDeliveries.id, job.webhookDeliveryId),
      eq(webhookDeliveries.workspaceId, job.workspaceId),
      stillFailedAttempt
    ));
  }
  return terminal ? "failed" : "retried";
}

export async function enqueueGitHubInventorySync(
  githubInstallationId: number,
  workspaceId: string,
  triggerType: "manual" | "webhook" | "reconciliation"
) {
  const db = getDatabase();
  const [job] = await db.insert(backgroundJobs).values({
    workspaceId,
    jobType: "github_inventory_sync",
    status: "queued",
    payload: { githubInstallationId, triggerType },
    dedupeKey: `installation-inventory:${githubInstallationId}`
  }).onConflictDoNothing().returning({ id: backgroundJobs.id });
  return Boolean(job);
}

export async function processQueuedGitHubJobs(workspaceId?: string): Promise<JobResult> {
  // Start the budget before claiming the job so database and queue work count.
  // Keep 10 seconds for failure persistence and continuation scheduling.
  const workerDeadlineAtMs = Date.now() + 50_000;
  const result: JobResult = { processed: 0, succeeded: 0, retried: 0, failed: 0 };

  async function process(job: typeof backgroundJobs.$inferSelect) {
    result.processed += 1;
    try {
      await executeJob(job, workerDeadlineAtMs);
      if (await completeJob(job)) result.succeeded += 1;
    } catch (error) {
      const outcome = await failJob(job, error);
      if (outcome === "failed") result.failed += 1;
      if (outcome === "retried") result.retried += 1;
    }
  }

  // Process exactly one job per invocation. Repository analysis can approach
  // its provider timeout; claiming parallel follow-up jobs in a 60-second
  // serverless request risks termination after partial progress. The caller
  // can explicitly request another bounded invocation for remaining work.
  const job = await claimNextJob(randomUUID(), undefined, workspaceId);
  if (job) await process(job);
  return result;
}

async function publishGitHubJobContinuation(workspaceId?: string, delaySeconds = 0): Promise<void> {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (!appUrl) throw new Error("github_job_dispatch_url_missing");
  const destination = new URL("/api/internal/github/worker", appUrl);
  if (process.env.VERCEL_ENV === "production" && destination.protocol !== "https:") {
    throw new Error("github_job_dispatch_https_required");
  }

  const client = Client.fromEnv({ enableTelemetry: false });
  await client.publishJSON({
    url: destination.toString(),
    body: workspaceId ? { workspaceId } : {},
    retries: 3,
    ...(delaySeconds > 0 ? { delay: delaySeconds } : {})
  });
}

async function getNextQueuedJobDelaySeconds(workspaceId?: string): Promise<number | null> {
  const [nextJob] = await getDatabase().select({ availableAt: backgroundJobs.availableAt })
    .from(backgroundJobs)
    .where(and(
      eq(backgroundJobs.status, "queued"),
      isNotNull(backgroundJobs.workspaceId),
      workspaceId ? eq(backgroundJobs.workspaceId, workspaceId) : undefined,
      sql`NOT EXISTS (
        SELECT 1 FROM background_jobs active_job
        WHERE active_job.workspace_id = background_jobs.workspace_id
          AND active_job.status = 'running'
      )`
    ))
    .orderBy(asc(backgroundJobs.availableAt), asc(backgroundJobs.createdAt))
    .limit(1);

  if (!nextJob) return null;
  return Math.max(0, Math.ceil((nextJob.availableAt.getTime() - Date.now()) / 1000));
}

/**
 * Enqueue the first durable worker delivery after a job is inserted.
 * Preview/local environments retain their bounded in-process behavior and
 * never send production work to the shared QStash account.
 */
export async function enqueueGitHubJobProcessing(workspaceId?: string): Promise<void> {
  if (process.env.VERCEL_ENV !== "production") {
    await processQueuedGitHubJobs(workspaceId);
    return;
  }
  await publishGitHubJobContinuation(workspaceId);
}

/** Process one bounded job, then durably schedule the next eligible job. */
export async function processQueuedGitHubJobsAndContinue(workspaceId?: string): Promise<JobResult> {
  const result = await processQueuedGitHubJobs(workspaceId);

  if (process.env.VERCEL_ENV === "production") {
    const delaySeconds = await getNextQueuedJobDelaySeconds(workspaceId);
    if (delaySeconds !== null) await publishGitHubJobContinuation(workspaceId, delaySeconds);
  }

  return result;
}
