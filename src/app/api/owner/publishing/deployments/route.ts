import { randomUUID } from "node:crypto";
import { and, desc, eq, inArray, lt } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { getOwnerSession } from "@/lib/auth/session";
import { getPortfolioForWorkspace } from "@/lib/cms/access";
import { portfolioSnapshotSchema } from "@/lib/cms/snapshot";
import { getDatabase } from "@/lib/db";
import { portfolioDeployments, portfolioPublicationTargets, portfolioRevisions } from "@/lib/db/cms-schema";
import { ownerAuditEvents } from "@/lib/db/schema";
import { isSameOriginRequest } from "@/lib/security/request-origin.mjs";
import { renderFolioEditorial } from "@/lib/templates/folio-editorial";
import { publishToGitHubPages } from "@/lib/github/publishing-git";
import { isSupportedPublishingBranch } from "@/lib/github/publishing-config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const publishRequestSchema = z.object({}).strict();

function safeFailure(error: unknown): { status: number; code: string; message: string } {
  const code = error instanceof Error ? error.message : "";
  const messages: Record<string, string> = {
    publishing_input_invalid: "The publishing request is invalid.",
    destination_repository_identity_changed: "The selected GitHub repository identity changed. Reconnect the destination.",
    destination_repository_unavailable: "The selected GitHub repository is archived or disabled and cannot receive deployments.",
    branch_not_owned: "The publishing branch belongs to a different portfolio. No files were changed.",
    branch_ownership_marker_missing_or_invalid: "The publishing branch has no valid MorphFolio ownership marker. No files were changed.",
    artifact_file_limit_exceeded: "The generated site contains too many files.",
    artifact_path_invalid: "The generated site contains an unsafe file path.",
    artifact_size_limit_exceeded: "The generated site exceeds the 10 MB publishing limit.",
    github_response_too_large: "GitHub returned an unexpectedly large response.",
    github_response_invalid: "GitHub returned an invalid response.",
    installation_not_owned_or_active: "The existing MorphFolio GitHub App installation is not owned by this GitHub account or is suspended.",
    publishing_permissions_insufficient: "Update the existing MorphFolio GitHub App installation to approve Metadata read and Contents write permissions.",
    github_ref_conflict: "The publishing branch changed while this version was being prepared. No branch update was applied. Refresh deployment history, wait until no other publish is running, then retry once. If it happens again, inspect recent commits on the publishing branch before retrying.",
    github_repository_empty: "This GitHub repository has no initial commit. Add a README or another initial file on GitHub, then retry. MorphFolio will still publish only to its assigned branch.",
    installation_token_expired: "GitHub returned an expired installation token.",
    invalid_installation: "The connected MorphFolio App installation ID is invalid."
  };
  if (messages[code]) return { status: code.startsWith("branch_") ? 409 : code === "installation_not_owned_or_active" || code === "publishing_permissions_insufficient" ? 403 : code === "github_ref_conflict" ? 409 : 422, code, message: messages[code] };
  if (code.startsWith("github_api_")) {
    const status = Number(code.slice("github_api_".length));
    if (status === 401 || status === 403) return { status: 403, code: "github_permission_denied", message: "GitHub denied the publishing operation. Check the App installation and repository permissions." };
    if (status === 404) return { status: 404, code: "github_destination_unavailable", message: "The selected repository or publishing branch is unavailable." };
    const operation = (error as Error & { operation?: string }).operation ?? "";
    if ((status === 409 || status === 422) && operation.includes("/git/refs/heads/")) {
      return { status: 409, code: "github_ref_conflict", message: "The publishing branch changed before GitHub could accept this update. No branch update was applied. Refresh deployment history, wait until no other publish is running, then retry once. If it happens again, inspect recent commits on the publishing branch before retrying." };
    }
    if (status === 409) return { status: 409, code: "github_operation_conflict", message: "GitHub rejected a repository operation because of a conflict. The publishing branch was not confirmed as updated. Refresh deployment history and inspect the destination before retrying." };
    if (status === 422) return { status: 422, code: "github_operation_rejected", message: "GitHub rejected the publishing operation. Check the repository state and try again; no branch update was completed." };
    return { status: 502, code: "github_api_unavailable", message: "GitHub could not complete the publishing operation. The current live site was not intentionally overwritten." };
  }
  return { status: 500, code: "publishing_failed", message: "The deployment could not be completed. Check deployment history before retrying." };
}

export async function GET() {
  const session = await getOwnerSession();
  if (!session?.workspaceId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const portfolio = await getPortfolioForWorkspace(session.workspaceId);
  if (!portfolio) return NextResponse.json({ error: "Portfolio was not found." }, { status: 404 });

  const db = getDatabase();
  const [target] = await db.select({
    id: portfolioPublicationTargets.id,
    repositoryOwner: portfolioPublicationTargets.repositoryOwner,
    repositoryName: portfolioPublicationTargets.repositoryName,
    repositoryHtmlUrl: portfolioPublicationTargets.repositoryHtmlUrl,
    branchName: portfolioPublicationTargets.branchName,
    pagesSetupStatus: portfolioPublicationTargets.pagesSetupStatus,
    connectionStatus: portfolioPublicationTargets.connectionStatus,
    lastKnownGoodCommitSha: portfolioPublicationTargets.lastKnownGoodCommitSha,
    lastPublishedRevisionNumber: portfolioPublicationTargets.lastPublishedRevisionNumber
  }).from(portfolioPublicationTargets).where(and(
    eq(portfolioPublicationTargets.portfolioId, portfolio.id),
    eq(portfolioPublicationTargets.workspaceId, session.workspaceId)
  )).limit(1);

  if (!target) return NextResponse.json({ error: "Connect a publishing destination first." }, { status: 409 });
  const deployments = await db.select({
    id: portfolioDeployments.id,
    status: portfolioDeployments.status,
    sourceRevisionNumber: portfolioDeployments.sourceRevisionNumber,
    artifactHash: portfolioDeployments.artifactHash,
    resultingCommitSha: portfolioDeployments.resultingCommitSha,
    safeErrorCode: portfolioDeployments.safeErrorCode,
    startedAt: portfolioDeployments.startedAt,
    completedAt: portfolioDeployments.completedAt,
    createdAt: portfolioDeployments.createdAt
  }).from(portfolioDeployments).where(and(
    eq(portfolioDeployments.targetId, target.id),
    eq(portfolioDeployments.workspaceId, session.workspaceId)
  )).orderBy(desc(portfolioDeployments.createdAt)).limit(20);

  const ownerHost = target.repositoryOwner.toLowerCase();
  const websiteUrl = target.repositoryName.toLowerCase() === `${ownerHost}.github.io`
    ? `https://${ownerHost}.github.io/`
    : `https://${ownerHost}.github.io/${encodeURIComponent(target.repositoryName)}/`;

  return NextResponse.json({ target: { ...target, websiteUrl }, deployments }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: NextRequest) {
  const session = await getOwnerSession();
  if (!session?.workspaceId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const workspaceId = session.workspaceId;
  if (!isSameOriginRequest(request.headers.get("origin"), request.nextUrl.origin)) {
    return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  }

  let body: unknown;
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: "A valid JSON body is required." }, { status: 400 });
  }
  if (!publishRequestSchema.safeParse(body).success) {
    return NextResponse.json({ error: "The publishing request is invalid." }, { status: 400 });
  }

  const idempotencyKey = request.headers.get("idempotency-key") ?? randomUUID();
  if (!z.string().uuid().safeParse(idempotencyKey).success) {
    return NextResponse.json({ error: "A valid idempotency key is required." }, { status: 400 });
  }

  const portfolio = await getPortfolioForWorkspace(workspaceId);
  if (!portfolio) return NextResponse.json({ error: "Portfolio was not found." }, { status: 404 });
  const db = getDatabase();

  let deploymentId: string;
  let target: {
    id: string;
    githubInstallationId: bigint;
    githubRepositoryId: bigint;
    repositoryOwner: string;
    repositoryName: string;
    branchName: string;
    connectionStatus: "active" | "revoked" | "inaccessible";
    lastPublishedRevisionNumber: number | null;
    lastKnownGoodCommitSha: string | null;
  };
  let revision: { revisionNumber: number; snapshot: unknown } | undefined;

  try {
    const reserved = await db.transaction(async (tx) => {
      const [savedTarget] = await tx.select({
        id: portfolioPublicationTargets.id,
        githubInstallationId: portfolioPublicationTargets.githubInstallationId,
        githubRepositoryId: portfolioPublicationTargets.githubRepositoryId,
        repositoryOwner: portfolioPublicationTargets.repositoryOwner,
        repositoryName: portfolioPublicationTargets.repositoryName,
        branchName: portfolioPublicationTargets.branchName,
        connectionStatus: portfolioPublicationTargets.connectionStatus,
        lastPublishedRevisionNumber: portfolioPublicationTargets.lastPublishedRevisionNumber,
        lastKnownGoodCommitSha: portfolioPublicationTargets.lastKnownGoodCommitSha
      }).from(portfolioPublicationTargets).where(and(
        eq(portfolioPublicationTargets.portfolioId, portfolio.id),
        eq(portfolioPublicationTargets.workspaceId, workspaceId)
      )).for("update").limit(1);
      if (!savedTarget) throw new Error("publishing_target_missing");
      if (savedTarget.connectionStatus !== "active") throw new Error("publishing_target_inactive");
      if (!isSupportedPublishingBranch(savedTarget.branchName)) throw new Error("publishing_branch_invalid");
      const [existing] = await tx.select({ id: portfolioDeployments.id, status: portfolioDeployments.status })
        .from(portfolioDeployments).where(and(
          eq(portfolioDeployments.workspaceId, workspaceId),
          eq(portfolioDeployments.idempotencyKey, idempotencyKey)
        )).limit(1);
      if (existing) return { existingId: existing.id, target: savedTarget };

      const staleBefore = new Date(Date.now() - 10 * 60 * 1000);
      await tx.update(portfolioDeployments).set({
        status: "failed",
        safeErrorCode: "deployment_lease_expired",
        completedAt: new Date()
      }).where(and(
        eq(portfolioDeployments.targetId, savedTarget.id),
        inArray(portfolioDeployments.status, ["queued", "running"]),
        lt(portfolioDeployments.startedAt, staleBefore)
      ));

      const [inFlight] = await tx.select({ id: portfolioDeployments.id })
        .from(portfolioDeployments).where(and(
          eq(portfolioDeployments.targetId, savedTarget.id),
          inArray(portfolioDeployments.status, ["queued", "running"])
        )).limit(1);
      if (inFlight) throw new Error("deployment_already_running");

      const [latest] = await tx.select({
        revisionNumber: portfolioRevisions.revisionNumber,
        snapshot: portfolioRevisions.snapshot
      }).from(portfolioRevisions).where(and(
        eq(portfolioRevisions.portfolioId, portfolio.id),
        eq(portfolioRevisions.workspaceId, workspaceId)
      )).orderBy(desc(portfolioRevisions.revisionNumber)).limit(1);
      if (!latest) throw new Error("portfolio_revision_missing");
      const parsedSnapshot = portfolioSnapshotSchema.safeParse(latest.snapshot);
      if (!parsedSnapshot.success) throw new Error("portfolio_revision_invalid");
      const hasAiDesign = Boolean(parsedSnapshot.data.design && "pages" in parsedSnapshot.data.design);
      const isCurrentPublishedLegacyRevision = Boolean(
        savedTarget.lastKnownGoodCommitSha && savedTarget.lastPublishedRevisionNumber === latest.revisionNumber
      );
      if (!hasAiDesign && !isCurrentPublishedLegacyRevision) throw new Error("portfolio_ai_design_missing");

      const [created] = await tx.insert(portfolioDeployments).values({
        portfolioId: portfolio.id,
        workspaceId: workspaceId,
        targetId: savedTarget.id,
        status: "running",
        sourceRevisionNumber: latest.revisionNumber,
        templateId: hasAiDesign ? "ai-authored" : "folio-editorial",
        targetBranch: savedTarget.branchName,
        idempotencyKey,
        startedAt: new Date()
      }).returning({ id: portfolioDeployments.id });

      return { createdId: created.id, target: savedTarget, revision: latest };
    });

    target = reserved.target;
    if ("existingId" in reserved) {
      return NextResponse.json({ deploymentId: reserved.existingId, status: "already_recorded" }, { status: 200 });
    }
    deploymentId = reserved.createdId;
    revision = reserved.revision;
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    const status = ["deployment_already_running", "portfolio_revision_missing", "portfolio_revision_invalid", "portfolio_ai_design_missing", "publishing_target_missing"].includes(code) ? 409 : 400;
    const message = code === "deployment_already_running" ? "A deployment is already running for this destination."
      : code === "portfolio_revision_missing" ? "Create your website in Studio before publishing."
      : code === "portfolio_revision_invalid" ? "The saved website revision is invalid. Create a new revision in Studio."
      : code === "portfolio_ai_design_missing" ? "Create your original AI-designed website in Studio before publishing."
      : code === "publishing_target_missing" ? "Connect a publishing destination first."
      : "The publishing destination is not active or is invalid.";
    return NextResponse.json({ error: message, code: code || "publishing_reservation_failed" }, { status });
  }

  let remoteResult: Awaited<ReturnType<typeof publishToGitHubPages>> | null = null;
  try {
    const parsed = portfolioSnapshotSchema.safeParse(revision?.snapshot);
    if (!parsed.success) throw new Error("portfolio_revision_invalid");
    const selectedLocale = portfolio.settings && typeof portfolio.settings === "object" ? (portfolio.settings as Record<string, unknown>).siteLocale : null;
    parsed.data.locale = selectedLocale === "fr" || selectedLocale === "es" ? selectedLocale : "en";
    const ownerHost = target.repositoryOwner.toLowerCase();
    const repositoryName = target.repositoryName.toLowerCase();
    const siteUrl = repositoryName === `${ownerHost}.github.io`
      ? `https://${ownerHost}.github.io/`
      : `https://${ownerHost}.github.io/${encodeURIComponent(target.repositoryName)}/`;
    const rendered = renderFolioEditorial(parsed.data, { siteUrl });
    const result = await publishToGitHubPages({
      installationId: Number(target.githubInstallationId),
      repositoryId: Number(target.githubRepositoryId),
      repositoryOwner: target.repositoryOwner,
      repositoryName: target.repositoryName,
      expectedOwnerId: Number(session.githubUserId),
      portfolioId: portfolio.id,
      branchName: target.branchName,
      sourceRevisionNumber: revision!.revisionNumber,
      templateId: rendered.templateId,
      files: rendered.files
    });
    remoteResult = result;

    await db.transaction(async (tx) => {
      await tx.update(portfolioDeployments).set({
        status: "succeeded",
        artifactHash: result.artifactHash,
        previousCommitSha: result.previousCommitSha,
        resultingCommitSha: result.resultingCommitSha,
        completedAt: new Date(),
        safeErrorCode: null
      }).where(and(
        eq(portfolioDeployments.id, deploymentId),
        eq(portfolioDeployments.workspaceId, workspaceId)
      ));
      await tx.update(portfolioPublicationTargets).set({
        lastKnownGoodCommitSha: result.resultingCommitSha,
        lastPublishedRevisionNumber: revision!.revisionNumber,
        updatedAt: new Date()
      }).where(and(
        eq(portfolioPublicationTargets.id, target.id),
        eq(portfolioPublicationTargets.workspaceId, workspaceId)
      ));
      await tx.insert(ownerAuditEvents).values({
        workspaceId: workspaceId,
        actorGithubUserId: BigInt(session.githubUserId),
        action: "portfolio.publish",
        targetType: "portfolio_deployment",
        targetId: deploymentId,
        metadata: {
          provider: "github_pages",
          repositoryId: target.githubRepositoryId.toString(),
          branch: result.branch,
          revision: revision!.revisionNumber,
          commitSha: result.resultingCommitSha
        }
      });
    });

    return NextResponse.json({
      deploymentId,
      status: "succeeded",
      branch: result.branch,
      websiteUrl: siteUrl,
      commitSha: result.resultingCommitSha,
      revision: revision!.revisionNumber,
      fileCount: result.fileCount
    }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (remoteResult) {
      return NextResponse.json({
        deploymentId,
        status: "published_reconciliation_required",
        commitSha: remoteResult.resultingCommitSha,
        revision: revision!.revisionNumber,
        error: "GitHub accepted the commit, but MorphFolio could not persist the deployment result. Reconcile history before retrying."
      }, { status: 202, headers: { "Cache-Control": "private, no-store" } });
    }
    const failure = safeFailure(error);
    try {
      await db.update(portfolioDeployments).set({
        status: "failed",
        safeErrorCode: failure.code,
        completedAt: new Date()
      }).where(and(
        eq(portfolioDeployments.id, deploymentId),
        eq(portfolioDeployments.workspaceId, workspaceId)
      ));
    } catch {
      // Preserve the original safe failure; a later reconciliation can inspect the GitHub branch manifest.
    }
    return NextResponse.json({
      error: failure.message,
      code: failure.code,
      deploymentId
    }, { status: failure.status });
  }
}
