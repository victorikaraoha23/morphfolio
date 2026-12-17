import { randomUUID } from "node:crypto";
import { and, eq, inArray, lt } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { getOwnerSession } from "@/lib/auth/session";
import { getPortfolioForWorkspace } from "@/lib/cms/access";
import { getDatabase } from "@/lib/db";
import { portfolioDeployments, portfolioPublicationTargets } from "@/lib/db/cms-schema";
import { ownerAuditEvents } from "@/lib/db/schema";
import { isSameOriginRequest } from "@/lib/security/request-origin.mjs";
import { rollbackGitHubPages } from "@/lib/github/publishing-rollback";
import { isSupportedPublishingBranch } from "@/lib/github/publishing-config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const paramsSchema = z.object({ deploymentId: z.string().uuid() });

function failure(error: unknown) {
  const code = error instanceof Error ? error.message : "";
  const messages: Record<string, string> = {
    rollback_input_invalid: "The rollback request is invalid.",
    destination_repository_identity_changed: "The selected GitHub repository identity changed. Reconnect the destination.",
    destination_repository_unavailable: "The selected GitHub repository is archived or disabled.",
    branch_not_owned: "The publishing branch no longer belongs to this portfolio. No files were changed.",
    branch_ownership_marker_missing_or_invalid: "The publishing branch ownership marker is missing or invalid. No files were changed.",
    github_ref_conflict: "The publishing branch changed during rollback. Refresh history before trying again.",
    installation_not_owned_or_active: "The MorphFolio GitHub App installation is not owned by this account or is suspended.",
    publishing_permissions_insufficient: "The MorphFolio GitHub App needs Metadata read and Contents write permissions.",
    rollback_target_unavailable: "That deployment is not an eligible successful deployment for this portfolio.",
    rollback_already_current: "That deployment is already the live version."
  };
  if (messages[code]) {
    const status = code === "github_ref_conflict" ? 409
      : code === "installation_not_owned_or_active" || code === "publishing_permissions_insufficient" ? 403
      : code.startsWith("branch_") ? 409 : 422;
    return { status, code, message: messages[code] };
  }
  if (code.startsWith("github_api_")) {
    const apiStatus = Number(code.slice("github_api_".length));
    return { status: apiStatus === 401 || apiStatus === 403 ? 403 : apiStatus === 404 ? 404 : 502,
      code: "github_rollback_failed", message: "GitHub could not complete the rollback. Refresh deployment history before retrying." };
  }
  return { status: 500, code: "rollback_failed", message: "Rollback failed. Check deployment history before trying again." };
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ deploymentId: string }> }
) {
  const session = await getOwnerSession();
  if (!session?.workspaceId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!isSameOriginRequest(request.headers.get("origin"), request.nextUrl.origin)) {
    return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  }
  const parsedParams = paramsSchema.safeParse(await context.params);
  if (!parsedParams.success) return NextResponse.json({ error: "Invalid deployment ID." }, { status: 400 });

  let body: unknown;
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: "A valid JSON body is required." }, { status: 400 });
  }
  if (!z.object({ confirm: z.literal(true) }).strict().safeParse(body).success) {
    return NextResponse.json({ error: "Explicitly confirm this rollback." }, { status: 400 });
  }

  const workspaceId = session.workspaceId;
  const portfolio = await getPortfolioForWorkspace(workspaceId);
  if (!portfolio) return NextResponse.json({ error: "Portfolio was not found." }, { status: 404 });
  const db = getDatabase();
  const deploymentId = parsedParams.data.deploymentId;

  let rollbackId = "";
  let target: {
    id: string;
    githubInstallationId: bigint;
    githubRepositoryId: bigint;
    repositoryOwner: string;
    repositoryName: string;
    branchName: string;
    connectionStatus: "active" | "revoked" | "inaccessible";
    lastKnownGoodCommitSha: string | null;
  };
  let restore: { id: string; sourceRevisionNumber: number; templateId: string; resultingCommitSha: string };

  try {
    const reservation = await db.transaction(async (tx) => {
      const [savedTarget] = await tx.select({
        id: portfolioPublicationTargets.id,
        githubInstallationId: portfolioPublicationTargets.githubInstallationId,
        githubRepositoryId: portfolioPublicationTargets.githubRepositoryId,
        repositoryOwner: portfolioPublicationTargets.repositoryOwner,
        repositoryName: portfolioPublicationTargets.repositoryName,
        branchName: portfolioPublicationTargets.branchName,
        connectionStatus: portfolioPublicationTargets.connectionStatus,
        lastKnownGoodCommitSha: portfolioPublicationTargets.lastKnownGoodCommitSha
      }).from(portfolioPublicationTargets).where(and(
        eq(portfolioPublicationTargets.portfolioId, portfolio.id),
        eq(portfolioPublicationTargets.workspaceId, workspaceId)
      )).for("update").limit(1);
      if (!savedTarget || savedTarget.connectionStatus !== "active" || !savedTarget.lastKnownGoodCommitSha ||
          !isSupportedPublishingBranch(savedTarget.branchName)) {
        throw new Error("rollback_target_unavailable");
      }

      const [selected] = await tx.select({
        id: portfolioDeployments.id,
        status: portfolioDeployments.status,
        sourceRevisionNumber: portfolioDeployments.sourceRevisionNumber,
        templateId: portfolioDeployments.templateId,
        resultingCommitSha: portfolioDeployments.resultingCommitSha
      }).from(portfolioDeployments).where(and(
        eq(portfolioDeployments.id, deploymentId),
        eq(portfolioDeployments.targetId, savedTarget.id),
        eq(portfolioDeployments.portfolioId, portfolio.id),
        eq(portfolioDeployments.workspaceId, workspaceId),
        inArray(portfolioDeployments.status, ["succeeded", "rolled_back"])
      )).limit(1);
      if (!selected?.resultingCommitSha) throw new Error("rollback_target_unavailable");
      if (selected.resultingCommitSha === savedTarget.lastKnownGoodCommitSha) throw new Error("rollback_already_current");

      const [alreadyRestored] = await tx.select({ id: portfolioDeployments.id }).from(portfolioDeployments).where(and(
        eq(portfolioDeployments.targetId, savedTarget.id),
        eq(portfolioDeployments.rollbackOfDeploymentId, selected.id),
        eq(portfolioDeployments.resultingCommitSha, savedTarget.lastKnownGoodCommitSha),
        eq(portfolioDeployments.status, "rolled_back")
      )).limit(1);
      if (alreadyRestored) throw new Error("rollback_already_current");

      const staleBefore = new Date(Date.now() - 10 * 60 * 1000);
      await tx.update(portfolioDeployments).set({
        status: "failed", safeErrorCode: "deployment_lease_expired", completedAt: new Date()
      }).where(and(
        eq(portfolioDeployments.targetId, savedTarget.id),
        inArray(portfolioDeployments.status, ["queued", "running"]),
        lt(portfolioDeployments.startedAt, staleBefore)
      ));

      const [inFlight] = await tx.select({ id: portfolioDeployments.id }).from(portfolioDeployments).where(and(
        eq(portfolioDeployments.targetId, savedTarget.id),
        inArray(portfolioDeployments.status, ["queued", "running"])
      )).limit(1);
      if (inFlight) throw new Error("deployment_already_running");

      const [created] = await tx.insert(portfolioDeployments).values({
        portfolioId: portfolio.id,
        workspaceId,
        targetId: savedTarget.id,
        status: "running",
        sourceRevisionNumber: selected.sourceRevisionNumber,
        templateId: selected.templateId,
        targetBranch: savedTarget.branchName,
        previousCommitSha: savedTarget.lastKnownGoodCommitSha,
        rollbackOfDeploymentId: selected.id,
        idempotencyKey: randomUUID(),
        startedAt: new Date()
      }).returning({ id: portfolioDeployments.id });

      return { target: savedTarget, selected: { ...selected, resultingCommitSha: selected.resultingCommitSha! }, rollbackId: created.id };
    });
    target = reservation.target;
    restore = reservation.selected;
    rollbackId = reservation.rollbackId;
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    const status = code === "deployment_already_running" ? 409 : code === "rollback_already_current" ? 409
      : code === "rollback_target_unavailable" ? 404 : 400;
    const message = code === "deployment_already_running" ? "A deployment or rollback is already running."
      : code === "rollback_already_current" ? "That deployment is already live."
      : code === "rollback_target_unavailable" ? "Choose a successful deployment from this portfolio's history."
      : "The publishing destination is not active or eligible for rollback.";
    return NextResponse.json({ error: message, code: code || "rollback_reservation_failed" }, { status });
  }

  let remoteResult: Awaited<ReturnType<typeof rollbackGitHubPages>> | null = null;
  try {
    const result = await rollbackGitHubPages({
      installationId: Number(target.githubInstallationId),
      repositoryId: Number(target.githubRepositoryId),
      expectedOwnerId: Number(session.githubUserId),
      repositoryOwner: target.repositoryOwner,
      repositoryName: target.repositoryName,
      portfolioId: portfolio.id,
      branchName: target.branchName,
      expectedCurrentCommitSha: target.lastKnownGoodCommitSha!,
      restoreCommitSha: restore.resultingCommitSha
    });
    remoteResult = result;

    await db.transaction(async (tx) => {
      await tx.update(portfolioDeployments).set({
        status: "rolled_back",
        resultingCommitSha: result.resultingCommitSha,
        completedAt: new Date(),
        safeErrorCode: null
      }).where(and(eq(portfolioDeployments.id, rollbackId), eq(portfolioDeployments.workspaceId, workspaceId)));
      await tx.update(portfolioPublicationTargets).set({
        lastKnownGoodCommitSha: result.resultingCommitSha,
        lastPublishedRevisionNumber: restore.sourceRevisionNumber,
        updatedAt: new Date()
      }).where(and(eq(portfolioPublicationTargets.id, target.id), eq(portfolioPublicationTargets.workspaceId, workspaceId)));
      await tx.insert(ownerAuditEvents).values({
        workspaceId,
        actorGithubUserId: BigInt(session.githubUserId),
        action: "portfolio.rollback",
        targetType: "portfolio_deployment",
        targetId: rollbackId,
        metadata: {
          provider: "github_pages",
          repositoryId: target.githubRepositoryId.toString(),
          branch: result.branch,
          restoredDeploymentId: restore.id,
          restoredCommitSha: restore.resultingCommitSha,
          resultingCommitSha: result.resultingCommitSha
        }
      });
    });

    return NextResponse.json({
      deploymentId: rollbackId,
      status: "rolled_back",
      restoredDeploymentId: restore.id,
      commitSha: result.resultingCommitSha,
      revision: restore.sourceRevisionNumber
    }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (remoteResult) {
      return NextResponse.json({
        deploymentId: rollbackId,
        status: "rollback_reconciliation_required",
        commitSha: remoteResult.resultingCommitSha,
        error: "GitHub accepted the rollback commit, but MorphFolio could not persist its deployment record. Reconcile history before retrying."
      }, { status: 202, headers: { "Cache-Control": "private, no-store" } });
    }
    const result = failure(error);
    try {
      await db.update(portfolioDeployments).set({
        status: "failed",
        safeErrorCode: result.code,
        completedAt: new Date()
      }).where(and(eq(portfolioDeployments.id, rollbackId), eq(portfolioDeployments.workspaceId, workspaceId)));
    } catch {
      // The original GitHub/API failure is more useful than a secondary persistence failure.
    }
    return NextResponse.json({ error: result.message, code: result.code, deploymentId: rollbackId }, { status: result.status });
  }
}
