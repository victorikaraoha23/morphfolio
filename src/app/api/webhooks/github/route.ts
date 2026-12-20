import { createHmac, timingSafeEqual } from "node:crypto";
import { after, NextRequest, NextResponse } from "next/server";
import { and, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";

import { getDatabase } from "@/lib/db";
import { backgroundJobs, githubInstallations, ownerAuditEvents, projects, repositories, webhookDeliveries } from "@/lib/db/schema";
import { processQueuedGitHubJobsAndContinue } from "@/lib/jobs/github";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_BODY_BYTES = 2 * 1024 * 1024;
const payloadSchema = z.object({
  action: z.string().max(100).optional(),
  installation: z.object({ id: z.number().int().positive().max(Number.MAX_SAFE_INTEGER) }).optional(),
  repository: z.object({ id: z.number().int().positive().max(Number.MAX_SAFE_INTEGER) }).optional(),
  ref: z.string().max(255).optional()
}).passthrough();

const supportedActions: Record<string, Set<string>> = {
  installation: new Set(["created", "deleted", "suspend", "unsuspend"]),
  installation_repositories: new Set(["added", "removed"]),
  repository: new Set(["created", "edited", "renamed", "archived", "unarchived", "deleted", "publicized", "privatized", "transferred"])
};

async function readBoundedBody(request: NextRequest): Promise<Buffer | null> {
  const reader = request.body?.getReader();
  if (!reader) return Buffer.alloc(0);
  const chunks: Buffer[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_BODY_BYTES) {
        await reader.cancel();
        return null;
      }
      chunks.push(Buffer.from(value));
    }
    return Buffer.concat(chunks, total);
  } finally {
    reader.releaseLock();
  }
}

function validSignature(rawBody: Buffer, signature: string | null, secret: string): boolean {
  if (!signature || !/^sha256=[a-f0-9]{64}$/i.test(signature)) return false;
  const supplied = Buffer.from(signature.slice(7), "hex");
  const expected = createHmac("sha256", secret).update(rawBody).digest();
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

export async function POST(request: NextRequest) {
  const secret = process.env.GITHUB_APP_WEBHOOK_SECRET;
  if (!secret) return NextResponse.json({ error: "Webhook endpoint is not configured." }, { status: 503 });

  const rawBody = await readBoundedBody(request);
  if (!rawBody) return NextResponse.json({ error: "Webhook payload is too large." }, { status: 413 });
  if (!validSignature(rawBody, request.headers.get("x-hub-signature-256"), secret)) {
    return NextResponse.json({ error: "Invalid webhook signature." }, { status: 401 });
  }

  const deliveryId = request.headers.get("x-github-delivery");
  const eventName = request.headers.get("x-github-event");
  if (!deliveryId || !/^[0-9a-f-]{36}$/i.test(deliveryId) || !eventName || eventName.length > 100) {
    return NextResponse.json({ error: "Missing or invalid webhook headers." }, { status: 400 });
  }

  let rawPayload: unknown;
  try {
    rawPayload = JSON.parse(rawBody.toString("utf8"));
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }
  const parsed = payloadSchema.safeParse(rawPayload);
  if (!parsed.success) return NextResponse.json({ error: "Invalid webhook payload." }, { status: 400 });

  const action = parsed.data.action ?? null;
  const supported = eventName === "push" ||
    Boolean(action && supportedActions[eventName]?.has(action));
  if (!supported) {
    return NextResponse.json({ accepted: true, ignored: true, reason: "unsupported_event" }, { status: 202 });
  }

  const githubInstallationId = parsed.data.installation?.id;
  if (!githubInstallationId) {
    return NextResponse.json({ error: "Webhook payload has no installation identity." }, { status: 400 });
  }

  const installationDeleted = eventName === "installation" && action === "deleted";
  const githubRepositoryId = parsed.data.repository?.id;
  if (eventName === "push" && (!githubRepositoryId || !parsed.data.ref)) {
    return NextResponse.json({ error: "Push payload is missing repository or ref identity." }, { status: 400 });
  }

  try {
    const db = getDatabase();
    const outcome = await db.transaction(async (tx) => {
      const [installation] = await tx.select({ id: githubInstallations.id, workspaceId: githubInstallations.workspaceId, accountGithubId: githubInstallations.accountGithubId })
        .from(githubInstallations).where(and(
          eq(githubInstallations.githubInstallationId, BigInt(githubInstallationId)),
          isNull(githubInstallations.uninstalledAt)
        )).limit(1);

      if (!installation?.workspaceId) return "installation_not_connected" as const;

      const [delivery] = await tx.insert(webhookDeliveries).values({
        workspaceId: installation.workspaceId,
        githubDeliveryId: deliveryId, eventName, action,
        githubRepositoryId: githubRepositoryId ? BigInt(githubRepositoryId) : null,
        processingStatus: "queued"
      }).onConflictDoNothing().returning({ id: webhookDeliveries.id });
      if (!delivery) return "duplicate" as const;

      // Repository lifecycle webhooks carry authoritative identity and state.
      // Apply destructive visibility changes immediately so a public page cannot
      // remain live while the follow-up inventory sync is queued.
      if (eventName === "repository" && githubRepositoryId && (action === "deleted" || action === "privatized")) {
        const now = new Date();
        const [affectedRepository] = await tx.update(repositories).set(action === "deleted" ? {
          isDeleted: true,
          isAccessible: false,
          syncStatus: "inaccessible",
          safeErrorCode: "repository_deleted",
          updatedAt: now
        } : {
          visibility: "private",
          isAccessible: true,
          syncStatus: "pending",
          safeErrorCode: "repository_became_private",
          updatedAt: now
        }).where(and(
          eq(repositories.workspaceId, installation.workspaceId),
          eq(repositories.installationId, installation.id),
          eq(repositories.githubRepositoryId, BigInt(githubRepositoryId))
        )).returning({ id: repositories.id, fullName: repositories.fullName });

        if (affectedRepository) {
          const affectedProjects = await tx.select({ id: projects.id }).from(projects).where(and(
            eq(projects.workspaceId, installation.workspaceId),
            eq(projects.repositoryId, affectedRepository.id)
          ));
          for (const project of affectedProjects) {
            await tx.execute(sql`SELECT unpublish_ineligible_project(${project.id}::uuid)`);
          }
          await tx.insert(ownerAuditEvents).values({
            workspaceId: installation.workspaceId,
            actorGithubUserId: installation.accountGithubId,
            action: action === "deleted" ? "github_repository_deleted" : "github_repository_made_private",
            targetType: "github_repository",
            targetId: affectedRepository.id,
            metadata: { fullName: affectedRepository.fullName, githubRepositoryId, source: "webhook" }
          });
        }
      }

      let jobType: "github_installation_deleted" | "github_inventory_sync" | "github_repository_content_sync";
      let dedupeKey: string;
      let payload: Record<string, unknown>;

      if (installationDeleted) {
        jobType = "github_installation_deleted";
        dedupeKey = `installation-deleted:${githubInstallationId}`;
        payload = { githubInstallationId, triggerType: "webhook" };
      } else if (eventName === "push" && installation && githubRepositoryId && parsed.data.ref) {
        const [repository] = await tx.select({
          id: repositories.id, workspaceId: repositories.workspaceId, defaultBranch: repositories.defaultBranch,
          ownerExcluded: repositories.ownerExcluded, analysisEnabled: repositories.analysisEnabled
        }).from(repositories).where(and(
          eq(repositories.workspaceId, installation.workspaceId!),
          eq(repositories.githubRepositoryId, BigInt(githubRepositoryId)),
          eq(repositories.installationId, installation.id)
        )).limit(1);

        if (repository && repository.defaultBranch) {
          if (parsed.data.ref === `refs/heads/${repository.defaultBranch}` &&
              !repository.ownerExcluded && repository.analysisEnabled) {
            jobType = "github_repository_content_sync";
            dedupeKey = `repository-content:${repository.id}`;
            payload = { repositoryId: repository.id, ref: parsed.data.ref, triggerType: "webhook" };
          } else {
            await tx.update(webhookDeliveries).set({
              processingStatus: "ignored", processedAt: new Date(),
              safeErrorCode: "non_default_branch_or_excluded"
            }).where(and(eq(webhookDeliveries.id, delivery.id), eq(webhookDeliveries.workspaceId, installation.workspaceId)));
            return "ignored" as const;
          }
        } else {
          jobType = "github_inventory_sync";
          dedupeKey = `installation-inventory:${githubInstallationId}`;
          payload = { githubInstallationId, triggerType: "webhook" };
        }
      } else {
        jobType = "github_inventory_sync";
        dedupeKey = `installation-inventory:${githubInstallationId}`;
        payload = { githubInstallationId, triggerType: "webhook" };
      }

      const [job] = await tx.insert(backgroundJobs).values({
        workspaceId: installation.workspaceId,
        jobType, status: "queued", payload, dedupeKey, webhookDeliveryId: delivery.id
      }).onConflictDoNothing().returning({ id: backgroundJobs.id });

      if (!job) {
        await tx.update(webhookDeliveries).set({
          processingStatus: "ignored", processedAt: new Date(),
          safeErrorCode: "coalesced_into_pending_sync"
        }).where(and(eq(webhookDeliveries.id, delivery.id), eq(webhookDeliveries.workspaceId, installation.workspaceId)));
        return "coalesced" as const;
      }
      return "queued" as const;
    });

    if (outcome === "installation_not_connected") {
      return NextResponse.json({ accepted: true, ignored: true, reason: outcome }, { status: 202 });
    }
    if (outcome === "ignored") return NextResponse.json({ accepted: true, ignored: true }, { status: 202 });
    if (outcome === "duplicate") {
      return NextResponse.json({ accepted: true, duplicate: true }, { status: 202 });
    }
    if (outcome === "coalesced") {
      return NextResponse.json({ accepted: true, coalesced: true }, { status: 202 });
    }

    after(async () => { await processQueuedGitHubJobsAndContinue(request.nextUrl.origin); });
    return NextResponse.json({ accepted: true, queued: true }, { status: 202 });
  } catch {
    return NextResponse.json({ error: "Could not persist the webhook delivery." }, { status: 503 });
  }
}
