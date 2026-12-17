import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";

import { getOwnerSession } from "@/lib/auth/session";
import { getPortfolioForWorkspace } from "@/lib/cms/access";
import { getDatabase } from "@/lib/db";
import { portfolioPublicationTargets } from "@/lib/db/cms-schema";
import { isSameOriginRequest } from "@/lib/security/request-origin.mjs";
import {
  isPublishingAppConfigured,
  listPublishingRepositories,
  verifyPublishingInstallation
} from "@/lib/github/publishing-app";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const installationIdSchema = z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER);
const selectionSchema = z.object({
  installationId: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  repositoryId: z.number().int().positive().max(Number.MAX_SAFE_INTEGER)
});

function safeError(error: unknown): { status: number; code: string; message: string } {
  const code = error instanceof Error ? error.message : "";
  if (code === "publishing_app_not_configured") return { status: 503, code, message: "The MorphFolio Publishing App is not configured yet." };
  if (code === "publishing_app_key_invalid") return { status: 503, code, message: "The Publishing App credentials are invalid." };
  if (code === "installation_not_owned_or_active") return { status: 403, code, message: "This installation does not belong to your connected GitHub account or is suspended." };
  if (code === "publishing_permissions_insufficient") return { status: 403, code, message: "The Publishing App needs Metadata read and Contents write permissions." };
  if (code === "repository_selection_limit_exceeded") return { status: 422, code, message: "This installation exposes too many repositories for this setup flow. Restrict the App installation to the destination repository." };
  if (code.startsWith("github_api_")) return { status: 502, code: "github_api_unavailable", message: "GitHub could not complete the request. Check the App installation and try again." };
  return { status: 400, code: "publishing_preflight_failed", message: "The publishing installation could not be verified." };
}

export async function GET(request: NextRequest) {
  const session = await getOwnerSession();
  if (!session?.workspaceId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!isPublishingAppConfigured()) {
    return NextResponse.json({ configured: false, error: "The MorphFolio Publishing App has not been configured." }, { status: 503 });
  }
  const parsedId = installationIdSchema.safeParse(request.nextUrl.searchParams.get("installation_id"));
  if (!parsedId.success) return NextResponse.json({ error: "A valid installation_id is required." }, { status: 400 });

  try {
    const installation = await verifyPublishingInstallation(parsedId.data, Number(session.githubUserId));
    const repositories = await listPublishingRepositories(parsedId.data);
    return NextResponse.json({
      installation: { id: installation.id, accountLogin: installation.account.login },
      repositories: repositories
        .filter((repository) => !repository.archived && !repository.disabled)
        .map((repository) => ({
          id: repository.id,
          name: repository.name,
          fullName: repository.full_name,
          owner: repository.owner.login,
          private: repository.private,
          visibility: repository.visibility ?? (repository.private ? "private" : "public"),
          htmlUrl: repository.html_url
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

  try {
    const installation = await verifyPublishingInstallation(parsed.data.installationId, Number(session.githubUserId));
    const repositories = await listPublishingRepositories(parsed.data.installationId);
    const repository = repositories.find((item) => item.id === parsed.data.repositoryId);
    if (!repository || repository.archived || repository.disabled) {
      return NextResponse.json({ error: "The selected repository is not accessible through this installation." }, { status: 404 });
    }
    if (repository.owner.id !== Number(session.githubUserId)) {
      return NextResponse.json({ error: "For this owner-only release, select a repository owned by your connected GitHub account." }, { status: 403 });
    }

    const portfolio = await getPortfolioForWorkspace(session.workspaceId);
    if (!portfolio) return NextResponse.json({ error: "Portfolio is not configured." }, { status: 404 });

    const db = getDatabase();
    const [target] = await db.insert(portfolioPublicationTargets).values({
      portfolioId: portfolio.id,
      workspaceId: session.workspaceId,
      provider: "github_pages",
      githubInstallationId: BigInt(installation.id),
      githubRepositoryId: BigInt(repository.id),
      repositoryOwner: repository.owner.login,
      repositoryName: repository.name,
      repositoryHtmlUrl: repository.html_url,
      branchName: "morphfolio-site",
      connectionStatus: "active",
      pagesSetupStatus: "needs_setup"
    }).onConflictDoUpdate({
      target: [portfolioPublicationTargets.portfolioId, portfolioPublicationTargets.workspaceId],
      set: {
        githubInstallationId: BigInt(installation.id),
        githubRepositoryId: BigInt(repository.id),
        repositoryOwner: repository.owner.login,
        repositoryName: repository.name,
        repositoryHtmlUrl: repository.html_url,
        connectionStatus: "active",
        pagesSetupStatus: "needs_setup",
        updatedAt: new Date()
      }
    }).returning({
      id: portfolioPublicationTargets.id,
      repositoryOwner: portfolioPublicationTargets.repositoryOwner,
      repositoryName: portfolioPublicationTargets.repositoryName,
      repositoryHtmlUrl: portfolioPublicationTargets.repositoryHtmlUrl,
      branchName: portfolioPublicationTargets.branchName,
      pagesSetupStatus: portfolioPublicationTargets.pagesSetupStatus
    });

    return NextResponse.json({ target }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    const failure = safeError(error);
    if (failure.code === "publishing_app_not_configured" || failure.code === "publishing_app_key_invalid") {
      return NextResponse.json({ error: failure.message, code: failure.code }, { status: failure.status });
    }
    if (failure.code.startsWith("github_api_")) {
      return NextResponse.json({ error: failure.message, code: failure.code }, { status: failure.status });
    }
    return NextResponse.json({ error: failure.message, code: failure.code }, { status: failure.status });
  }
}
