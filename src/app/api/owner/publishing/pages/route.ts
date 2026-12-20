import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { getOwnerSession } from "@/lib/auth/session";
import { getPortfolioForWorkspace } from "@/lib/cms/access";
import { getDatabase } from "@/lib/db";
import { portfolioPublicationTargets } from "@/lib/db/cms-schema";
import { checkPublishingBranchExists, inspectGitHubPages } from "@/lib/github/pages";
import { getInstallationDetails } from "@/lib/github/app";
import { apiErrorResponse } from "@/lib/api/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Refreshes Pages configuration using repository-scoped, read-only GitHub permissions. */
export async function GET() {
  let settingsUrl = "";
  let expectedBranch = "";
  const session = await getOwnerSession();
  if (!session?.workspaceId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const ownerId = Number(session.githubUserId);
  if (!Number.isSafeInteger(ownerId) || ownerId <= 0) return NextResponse.json({ error: "Invalid owner identity." }, { status: 403 });

  try {
    const portfolio = await getPortfolioForWorkspace(session.workspaceId);
    if (!portfolio) return NextResponse.json({ error: "Portfolio was not found." }, { status: 404 });
    const db = getDatabase();
    const [target] = await db.select({
      id: portfolioPublicationTargets.id,
      githubInstallationId: portfolioPublicationTargets.githubInstallationId,
      githubRepositoryId: portfolioPublicationTargets.githubRepositoryId,
      repositoryOwner: portfolioPublicationTargets.repositoryOwner,
      repositoryName: portfolioPublicationTargets.repositoryName,
      branchName: portfolioPublicationTargets.branchName
    }).from(portfolioPublicationTargets).where(and(
      eq(portfolioPublicationTargets.portfolioId, portfolio.id),
      eq(portfolioPublicationTargets.workspaceId, session.workspaceId)
    )).limit(1);
    if (!target) return NextResponse.json({ error: "Connect a publishing destination first." }, { status: 409 });
    expectedBranch = target.branchName;
    settingsUrl = "https://github.com/" + encodeURIComponent(target.repositoryOwner) + "/" + encodeURIComponent(target.repositoryName) + "/settings/pages";

    const installationId = Number(target.githubInstallationId);
    const installation = await getInstallationDetails(installationId);
    if (installation.account.id !== ownerId || installation.account.type !== "User" || installation.suspended_at) {
      return NextResponse.json({ error: "The connected GitHub installation could not be verified." }, { status: 403 });
    }
    if (installation.permissions.pages !== "read" && installation.permissions.pages !== "write") {
      const branchExists = await checkPublishingBranchExists(
        installationId,
        Number(target.githubRepositoryId),
        target.repositoryOwner,
        target.repositoryName,
        target.branchName
      );
      await db.update(portfolioPublicationTargets).set({
        pagesSetupStatus: "unknown",
        updatedAt: new Date()
      }).where(and(
        eq(portfolioPublicationTargets.id, target.id),
        eq(portfolioPublicationTargets.workspaceId, session.workspaceId)
      ));
      return NextResponse.json({
        status: "permission_required",
        branchExists,
        liveUrl: null,
        sourceBranch: null,
        sourcePath: null,
        branch: target.branchName,
        settingsUrl: `https://github.com/${encodeURIComponent(target.repositoryOwner)}/${encodeURIComponent(target.repositoryName)}/settings/pages`
      }, { headers: { "Cache-Control": "private, no-store" } });
    }

    const status = await inspectGitHubPages(
      installationId,
      Number(target.githubRepositoryId),
      target.repositoryOwner,
      target.repositoryName,
      target.branchName
    );
    const databaseStatus = status.status === "configured" ? "configured"
      : status.status === "needs_setup" ? "needs_setup"
      : status.status === "permission_required" ? "unknown" : "blocked";
    await db.update(portfolioPublicationTargets).set({
      pagesSetupStatus: databaseStatus,
      updatedAt: new Date()
    }).where(and(
      eq(portfolioPublicationTargets.id, target.id),
      eq(portfolioPublicationTargets.workspaceId, session.workspaceId)
    ));

    return NextResponse.json({
      ...status,
      settingsUrl: `https://github.com/${encodeURIComponent(target.repositoryOwner)}/${encodeURIComponent(target.repositoryName)}/settings/pages`,
      branch: target.branchName
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "publishing_permissions_insufficient") {
      return NextResponse.json({
        status: "permission_required",
        branchExists: false,
        liveUrl: null,
        sourceBranch: null,
        sourcePath: null,
        branch: expectedBranch,
        settingsUrl,
        error: "Approve Pages read or write access for the existing MorphFolio GitHub App."
      }, { headers: { "Cache-Control": "private, no-store" } });
    }
    return apiErrorResponse(error, { operation: "publishing.pages.inspect" });
  }
}
