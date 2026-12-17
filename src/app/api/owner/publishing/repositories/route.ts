import { and, eq, isNull } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { getOwnerSession } from "@/lib/auth/session";
import { getPortfolioForWorkspace } from "@/lib/cms/access";
import { getDatabase } from "@/lib/db";
import { githubInstallations } from "@/lib/db/schema";
import { portfolioPublicationTargets } from "@/lib/db/cms-schema";
import { isSameOriginRequest } from "@/lib/security/request-origin.mjs";
import { listInstallationRepositories, verifyPublishingInstallation } from "@/lib/github/app";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const selectionSchema = z.object({ repositoryId: z.number().int().positive().max(Number.MAX_SAFE_INTEGER) }).strict();

async function getConnectedInstallation(workspaceId: string, ownerId: number) {
  const [installation] = await getDatabase().select({
    githubInstallationId: githubInstallations.githubInstallationId
  }).from(githubInstallations).where(and(
    eq(githubInstallations.workspaceId, workspaceId),
    eq(githubInstallations.accountGithubId, BigInt(ownerId)),
    isNull(githubInstallations.uninstalledAt),
    isNull(githubInstallations.suspendedAt)
  )).limit(1);
  if (!installation) throw new Error("installation_not_connected");
  const id = Number(installation.githubInstallationId);
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error("invalid_installation");
  return id;
}

function safeError(error: unknown): { status: number; code: string; message: string } {
  const message = error instanceof Error ? error.message : "";
  const databaseCode = typeof error === "object" && error !== null && "code" in error
    ? String((error as { code?: unknown }).code ?? "")
    : "";

  if (message === "installation_not_connected") return { status: 409, code: message, message: "Connect your MorphFolio GitHub App from the dashboard before selecting a publishing repository." };
  if (message === "installation_not_owned_or_active") return { status: 403, code: message, message: "The connected GitHub App installation does not belong to this account or is suspended." };
  if (message === "publishing_permissions_insufficient") return { status: 403, code: message, message: "Update the existing MorphFolio GitHub App installation to approve Metadata read and Contents write permissions." };
  if (message.startsWith("github_api_") || message.includes("GitHub API request failed")) return { status: 502, code: "github_api_unavailable", message: "GitHub could not complete the request. Check the existing App installation and try again." };
  if (message.includes("DATABASE_URL") || databaseCode.startsWith("08") || databaseCode.startsWith("23") || databaseCode.startsWith("42") || databaseCode.startsWith("P")) {
    return { status: 503, code: "publishing_database_error", message: "MorphFolio could not save the publishing destination because of a database error. Retry shortly and share the diagnostic reference with support if it persists." };
  }
  if (message.includes("GITHUB_APP_") || message.includes("PRIVATE KEY")) {
    return { status: 503, code: "github_app_configuration_error", message: "The MorphFolio GitHub App server configuration is incomplete. No repository changes were made." };
  }
  return { status: 500, code: "publishing_destination_save_failed", message: "MorphFolio could not save this publishing destination. No repository files were changed. Retry and share the diagnostic reference if the problem persists." };
}

function logSaveFailure(input: { requestId: string; phase: string; error: unknown }) {
  const error = input.error;
  const databaseCode = typeof error === "object" && error !== null && "code" in error
    ? String((error as { code?: unknown }).code ?? "")
    : undefined;
  console.error("[publishing-destination] save failed", {
    requestId: input.requestId,
    phase: input.phase,
    errorName: error instanceof Error ? error.name : "UnknownError",
    errorCode: databaseCode,
    errorMessage: error instanceof Error ? error.message.slice(0, 300) : "Non-error rejection"
  });
}

export async function GET() {
  const session = await getOwnerSession();
  if (!session?.workspaceId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const ownerId = Number(session.githubUserId);
  if (!Number.isSafeInteger(ownerId) || ownerId <= 0) return NextResponse.json({ error: "Invalid owner identity." }, { status: 403 });
  try {
    const installationId = await getConnectedInstallation(session.workspaceId, ownerId);
    const installation = await verifyPublishingInstallation(installationId, ownerId);
    const repositories = await listInstallationRepositories(installationId);
    return NextResponse.json({
      installation: { id: installation.id, accountLogin: installation.account.login },
      repositories: repositories.filter((repository) => !repository.archived && !repository.disabled && repository.owner.id === ownerId)
        .map((repository) => ({
          id: repository.id, name: repository.name, fullName: repository.full_name,
          owner: repository.owner.login, private: repository.private,
          visibility: repository.visibility ?? (repository.private ? "private" : "public"), htmlUrl: repository.html_url
        }))
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    const failure = safeError(error);
    return NextResponse.json({ error: failure.message, code: failure.code }, { status: failure.status });
  }
}

export async function POST(request: NextRequest) {
  const session = await getOwnerSession();
  if (!session?.workspaceId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!isSameOriginRequest(request.headers.get("origin"), request.nextUrl.origin)) {
    return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  }
  let body: unknown;
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: "A valid JSON body is required." }, { status: 400 });
  }
  const parsed = selectionSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Select a valid destination repository." }, { status: 400 });
  const ownerId = Number(session.githubUserId);
  if (!Number.isSafeInteger(ownerId) || ownerId <= 0) return NextResponse.json({ error: "Invalid owner identity." }, { status: 403 });

  const requestId = crypto.randomUUID();
  let phase = "installation_lookup";
  try {
    const installationId = await getConnectedInstallation(session.workspaceId, ownerId);
    phase = "installation_verification";
    const installation = await verifyPublishingInstallation(installationId, ownerId);
    phase = "repository_access_check";
    const repositories = await listInstallationRepositories(installationId);
    const repository = repositories.find((item) => item.id === parsed.data.repositoryId);
    if (!repository || repository.archived || repository.disabled) {
      return NextResponse.json({ error: "The selected repository is not accessible through your existing MorphFolio installation." }, { status: 404 });
    }
    if (repository.owner.id !== ownerId) return NextResponse.json({ error: "Select a repository owned by your connected GitHub account." }, { status: 403 });
    phase = "portfolio_lookup";
    const portfolio = await getPortfolioForWorkspace(session.workspaceId);
    if (!portfolio) return NextResponse.json({ error: "Portfolio is not configured." }, { status: 404 });

    phase = "destination_database_write";
    const db = getDatabase();
    const [target] = await db.insert(portfolioPublicationTargets).values({
      portfolioId: portfolio.id, workspaceId: session.workspaceId, provider: "github_pages",
      githubInstallationId: BigInt(installation.id), githubRepositoryId: BigInt(repository.id),
      repositoryOwner: repository.owner.login, repositoryName: repository.name,
      repositoryHtmlUrl: repository.html_url, branchName: "morphfolio-site",
      connectionStatus: "active", pagesSetupStatus: "needs_setup"
    }).onConflictDoUpdate({
      target: [portfolioPublicationTargets.portfolioId, portfolioPublicationTargets.workspaceId],
      set: {
        githubInstallationId: BigInt(installation.id), githubRepositoryId: BigInt(repository.id),
        repositoryOwner: repository.owner.login, repositoryName: repository.name,
        repositoryHtmlUrl: repository.html_url, connectionStatus: "active",
        pagesSetupStatus: "needs_setup", updatedAt: new Date()
      }
    }).returning({
      id: portfolioPublicationTargets.id, repositoryOwner: portfolioPublicationTargets.repositoryOwner,
      repositoryName: portfolioPublicationTargets.repositoryName, repositoryHtmlUrl: portfolioPublicationTargets.repositoryHtmlUrl,
      branchName: portfolioPublicationTargets.branchName, pagesSetupStatus: portfolioPublicationTargets.pagesSetupStatus
    });
    return NextResponse.json({ target }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    const failure = safeError(error);
    logSaveFailure({ requestId, phase, error });
    return NextResponse.json({
      error: failure.message,
      code: failure.code,
      diagnosticId: requestId
    }, { status: failure.status, headers: { "Cache-Control": "private, no-store" } });
  }
}
