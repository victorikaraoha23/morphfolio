import { after, NextRequest, NextResponse } from "next/server";
import { isSameOriginRequest } from "@/lib/security/request-origin.mjs";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { getOwnerSession } from "@/lib/auth/session";
import { canBindWorkspace } from "@/lib/security/workspace-binding.mjs";
import { getDatabase } from "@/lib/db";
import { enqueueRepositoryContentSync } from "@/lib/github/content";
import { findOwnerInstallation } from "@/lib/github/app";
import { enqueueGitHubInventorySync, processQueuedGitHubJobsAndContinue } from "@/lib/jobs/github";
import { githubInstallations, ownerAuditEvents, projects, repositories, syncRuns } from "@/lib/db/schema";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET() {
  const session = await getOwnerSession();
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!session.workspaceId) return NextResponse.json({ error: "Workspace context required." }, { status: 403 });
  let stage = "database_initialization";
  try {
    const db = getDatabase();
    stage = "installation_lookup";
    const [installation] = await db.select({
      id: githubInstallations.id, accountLogin: githubInstallations.accountLogin,
      installedAt: githubInstallations.installedAt, suspendedAt: githubInstallations.suspendedAt
    }).from(githubInstallations).where(and(
      eq(githubInstallations.workspaceId, session.workspaceId),
      eq(githubInstallations.accountGithubId, BigInt(session.githubUserId)),
      isNull(githubInstallations.uninstalledAt)
    )).limit(1);

    if (installation?.suspendedAt) {
      return NextResponse.json({
        error: "The GitHub App installation is suspended. Resume it in GitHub App settings before syncing repositories.",
        code: "installation_suspended"
      }, { status: 409 });
    }

    if (!installation) return NextResponse.json({ connected: false, repositories: [], syncRuns: [] });
    stage = "inventory_database_read";
    const [repositoryRows, recentRuns] = await Promise.all([
      db.select({
        id: repositories.id, name: repositories.name, fullName: repositories.fullName,
        htmlUrl: repositories.htmlUrl, description: repositories.description,
        visibility: repositories.visibility, isArchived: repositories.isArchived,
        isFork: repositories.isFork, isDisabled: repositories.isDisabled,
        isDeleted: repositories.isDeleted, isAccessible: repositories.isAccessible,
        ownerExcluded: repositories.ownerExcluded, syncStatus: repositories.syncStatus,
        safeErrorCode: repositories.safeErrorCode, lastSyncedAt: repositories.lastSyncedAt,
        privateAnalysisOptIn: repositories.privateAnalysisOptIn,
        projectId: projects.id, projectPublicationStatus: projects.publicationStatus,
        automaticUpdatesEnabled: projects.automaticUpdatesEnabled,
        lastReadmePath: repositories.lastReadmePath,
        lastReadmeSha: repositories.lastReadmeSha,
        updatedAt: repositories.updatedAt
      }).from(repositories).leftJoin(projects, and(eq(projects.repositoryId, repositories.id), eq(projects.workspaceId, repositories.workspaceId)))
        .where(and(eq(repositories.workspaceId, session.workspaceId), eq(repositories.installationId, installation.id)))
        .orderBy(desc(repositories.updatedAt), desc(repositories.fullName)),
      db.select({
        id: syncRuns.id, status: syncRuns.status, triggerType: syncRuns.triggerType,
        safeErrorCode: syncRuns.safeErrorCode, startedAt: syncRuns.startedAt,
        completedAt: syncRuns.completedAt, createdAt: syncRuns.createdAt
      }).from(syncRuns).where(and(eq(syncRuns.workspaceId, session.workspaceId), eq(syncRuns.installationId, installation.id)))
        .orderBy(desc(syncRuns.createdAt)).limit(8)
    ]);
    return NextResponse.json({ connected: true, installation: {
      accountLogin: installation.accountLogin, installedAt: installation.installedAt
    }, repositories: repositoryRows, syncRuns: recentRuns });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "unknown_error";
    const isGitHubConfigurationError = /GITHUB_APP_|private key|private_key|PEM|signing/i.test(message);
    const githubStatus = message.match(/status (\d{3})/i)?.[1];
    const code = stage === "github_installation_discovery"
      ? (isGitHubConfigurationError ? "github_app_configuration" : githubStatus ? `github_installation_discovery_http_${githubStatus}` : "github_installation_discovery_failed")
      : stage === "installation_persistence" ? "installation_persistence_failed"
      : stage === "inventory_database_read" || stage === "installation_lookup" || stage === "database_initialization"
        ? "inventory_database_unavailable"
        : "repository_inventory_failed";
    // Log only a stage, stable code, and exception class. Never log tokens, keys, or raw API payloads.
    console.error("[github-repositories] inventory request failed", {
      stage, code, errorName: cause instanceof Error ? cause.name : "UnknownError"
    });
    return NextResponse.json({ error: "Could not load the repository inventory.", code }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const session = await getOwnerSession();
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!session.workspaceId) return NextResponse.json({ error: "Workspace context required." }, { status: 403 });
  const workspaceId = session.workspaceId;
  if (!isSameOriginRequest(request.headers.get("origin"), request.nextUrl.origin)) {
    return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  }

  const ownerId = Number(session.githubUserId);
  if (!Number.isSafeInteger(ownerId) || ownerId <= 0) {
    return NextResponse.json({ error: "Invalid owner identity." }, { status: 403 });
  }

  try {
    const discovered = await findOwnerInstallation(ownerId);
    if (!discovered) {
      return NextResponse.json({
        error: "No GitHub App installation was found for this owner account. Install the MorphFolio GitHub App first."
      }, { status: 404 });
    }
    if (discovered.account.id !== ownerId || discovered.account.type !== "User") {
      return NextResponse.json({ error: "The discovered installation does not belong to this owner account." }, { status: 403 });
    }
    if (discovered.permissions.metadata !== "read" || !(discovered.permissions.contents === "read" || discovered.permissions.contents === "write")) {
      return NextResponse.json({ error: "The GitHub App must have Metadata read and Contents read or write permissions." }, { status: 403 });
    }

    const now = new Date();
    const db = getDatabase();
    const saved = await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`morphfolio:installation:${discovered.id}`}))`);
      const [existingInstallation] = await tx.select({ workspaceId: githubInstallations.workspaceId })
        .from(githubInstallations)
        .where(eq(githubInstallations.githubInstallationId, BigInt(discovered.id)))
        .for("update")
        .limit(1);
      if (!canBindWorkspace(existingInstallation?.workspaceId, workspaceId)) {
        throw new Error("installation_workspace_conflict");
      }
      const [row] = await tx.insert(githubInstallations).values({
        workspaceId: workspaceId,
        githubInstallationId: BigInt(discovered.id),
        accountGithubId: BigInt(discovered.account.id),
        accountLogin: discovered.account.login,
        accountType: "user",
        permissions: discovered.permissions,
        suspendedAt: null,
        uninstalledAt: null,
        installedAt: now,
        updatedAt: now
      }).onConflictDoUpdate({
        target: githubInstallations.githubInstallationId,
        set: {
          accountGithubId: BigInt(discovered.account.id),
          accountLogin: discovered.account.login,
          accountType: "user",
          permissions: discovered.permissions,
          suspendedAt: null,
          uninstalledAt: null,
          installedAt: now,
          updatedAt: now
        }
      }).returning({ id: githubInstallations.id });
      return row;
    });

    if (!saved) throw new Error("installation_recovery_persistence_failed");
    const enqueued = await enqueueGitHubInventorySync(discovered.id, workspaceId, "reconciliation");
    after(async () => { await processQueuedGitHubJobsAndContinue(request.nextUrl.origin); });

    return NextResponse.json({
      success: true,
      connected: true,
      queued: true,
      coalesced: !enqueued,
      accountLogin: discovered.account.login
    }, { status: 202 });
  } catch {
    return NextResponse.json({ error: "The existing GitHub installation could not be recovered." }, { status: 503 });
  }
}

const updateSchema = z.object({
  repositoryId: z.string().uuid(),
  ownerExcluded: z.boolean().optional(),
  privateAnalysisOptIn: z.boolean().optional(),
  automaticUpdatesEnabled: z.boolean().optional()
}).strict().refine((value) =>
  value.ownerExcluded !== undefined || value.privateAnalysisOptIn !== undefined || value.automaticUpdatesEnabled !== undefined
);

export async function PATCH(request: NextRequest) {
  const session = await getOwnerSession();
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!session.workspaceId) return NextResponse.json({ error: "Workspace context required." }, { status: 403 });
  const workspaceId = session.workspaceId;
  if (!isSameOriginRequest(request.headers.get("origin"), request.nextUrl.origin)) {
    return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  }
  const parsed = updateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid repository preference." }, { status: 400 });
  try {
    const db = getDatabase();
    const [installation] = await db.select({ id: githubInstallations.id })
      .from(githubInstallations).where(and(
        eq(githubInstallations.workspaceId, workspaceId),
      eq(githubInstallations.accountGithubId, BigInt(session.githubUserId)),
        isNull(githubInstallations.uninstalledAt)
      )).limit(1);
    if (!installation) return NextResponse.json({ error: "GitHub is not connected." }, { status: 409 });
    const [repository] = await db.select({
      id: repositories.id, fullName: repositories.fullName, ownerExcluded: repositories.ownerExcluded,
      privateAnalysisOptIn: repositories.privateAnalysisOptIn, visibility: repositories.visibility
    }).from(repositories).where(and(
      eq(repositories.id, parsed.data.repositoryId),
      eq(repositories.workspaceId, workspaceId),
      eq(repositories.installationId, installation.id)
    )).limit(1);
    if (!repository) return NextResponse.json({ error: "Repository not found." }, { status: 404 });
    if (parsed.data.privateAnalysisOptIn !== undefined &&
        !["private", "internal"].includes(repository.visibility) && parsed.data.privateAnalysisOptIn) {
      return NextResponse.json({ error: "Private README analysis consent applies only to private or internal repositories." }, { status: 400 });
    }
    const excludedChanged = parsed.data.ownerExcluded !== undefined &&
      repository.ownerExcluded !== parsed.data.ownerExcluded;
    const automaticUpdatesChanged = parsed.data.automaticUpdatesEnabled !== undefined;
    const optInChanged = parsed.data.privateAnalysisOptIn !== undefined &&
      repository.privateAnalysisOptIn !== parsed.data.privateAnalysisOptIn;
    if (excludedChanged || optInChanged || automaticUpdatesChanged) {
      await db.transaction(async (tx) => {
        await tx.update(repositories).set({
          ...(parsed.data.ownerExcluded !== undefined ? { ownerExcluded: parsed.data.ownerExcluded } : {}),
          ...(parsed.data.privateAnalysisOptIn !== undefined ? { privateAnalysisOptIn: parsed.data.privateAnalysisOptIn } : {}),
          ...(parsed.data.ownerExcluded === false || parsed.data.privateAnalysisOptIn === true
            ? { syncStatus: "pending" as const, safeErrorCode: null }
            : {}),
          ...(parsed.data.privateAnalysisOptIn === false
            ? { safeErrorCode: "private_analysis_not_enabled" }
            : {}),
          updatedAt: new Date()
        }).where(and(eq(repositories.id, repository.id), eq(repositories.workspaceId, workspaceId)));
        if (automaticUpdatesChanged) {
          const [project] = await tx.select({ id: projects.id, publicationStatus: projects.publicationStatus })
            .from(projects).where(and(
              eq(projects.repositoryId, repository.id), eq(projects.workspaceId, workspaceId)
            )).for("update").limit(1);
          if (!project || project.publicationStatus !== "published") {
            throw new Error("published_project_required_for_update_preference");
          }
          await tx.update(projects).set({
            automaticUpdatesEnabled: parsed.data.automaticUpdatesEnabled!, updatedAt: new Date()
          }).where(and(eq(projects.id, project.id), eq(projects.workspaceId, workspaceId)));
          await tx.insert(ownerAuditEvents).values({
            workspaceId, actorGithubUserId: BigInt(session.githubUserId),
            action: parsed.data.automaticUpdatesEnabled ? "project.automatic_updates_enabled" : "project.automatic_updates_paused",
            targetType: "project", targetId: project.id,
            metadata: { repository: repository.fullName }
          });
        }
        if (excludedChanged) await tx.insert(ownerAuditEvents).values({
          workspaceId: workspaceId,
          actorGithubUserId: BigInt(session.githubUserId),
          action: parsed.data.ownerExcluded ? "repository_excluded_from_automation" : "repository_included_in_automation",
          targetType: "github_repository", targetId: String(repository.id),
          metadata: { fullName: repository.fullName }
        });
        if (optInChanged) await tx.insert(ownerAuditEvents).values({
          workspaceId: workspaceId,
          actorGithubUserId: BigInt(session.githubUserId),
          action: parsed.data.privateAnalysisOptIn ? "private_repository_ai_opt_in_enabled" : "private_repository_ai_opt_in_revoked",
          targetType: "github_repository", targetId: String(repository.id),
          metadata: { fullName: repository.fullName, externalAIProcessing: parsed.data.privateAnalysisOptIn }
        });
      });
    }
    if (parsed.data.ownerExcluded === false || parsed.data.privateAnalysisOptIn === true) {
      await enqueueRepositoryContentSync(repository.id, workspaceId);
      after(async () => { await processQueuedGitHubJobsAndContinue(request.nextUrl.origin); });
    }
    return NextResponse.json({
      success: true, repositoryId: repository.id,
      ownerExcluded: parsed.data.ownerExcluded ?? repository.ownerExcluded,
      privateAnalysisOptIn: parsed.data.privateAnalysisOptIn ?? repository.privateAnalysisOptIn,
      automaticUpdatesEnabled: parsed.data.automaticUpdatesEnabled
    });
  } catch (error) {
    if (error instanceof Error && error.message === "published_project_required_for_update_preference") {
      return NextResponse.json({ error: "Automatic updates can only be changed for a published project." }, { status: 409 });
    }
    return NextResponse.json({ error: "Could not save the repository preference." }, { status: 500 });
  }
}
