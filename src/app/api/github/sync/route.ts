import { after, NextRequest, NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { getOwnerSession } from "@/lib/auth/session";
import { getDatabase } from "@/lib/db";
import { githubInstallations } from "@/lib/db/schema";
import { enqueueGitHubInventorySync, processQueuedGitHubJobsAndContinue } from "@/lib/jobs/github";
import { isSameOriginRequest } from "@/lib/security/request-origin.mjs";
import { apiErrorResponse } from "@/lib/api/errors";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: NextRequest) {
  const session = await getOwnerSession();
  if (!session) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }
  if (!session.workspaceId) return NextResponse.json({ error: "Workspace context required." }, { status: 403 });
  if (!isSameOriginRequest(request.headers.get("origin"), request.nextUrl.origin)) {
    return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  }

  const ownerId = Number(session.githubUserId);
  if (!Number.isSafeInteger(ownerId) || ownerId <= 0) {
    return NextResponse.json({ error: "Invalid owner identity." }, { status: 403 });
  }

  try {
    const [installation] = await getDatabase().select({
      githubInstallationId: githubInstallations.githubInstallationId
    }).from(githubInstallations).where(and(
      eq(githubInstallations.workspaceId, session.workspaceId),
      eq(githubInstallations.accountGithubId, BigInt(ownerId)),
      isNull(githubInstallations.uninstalledAt),
      isNull(githubInstallations.suspendedAt)
    )).limit(1);

    if (!installation) {
      return NextResponse.json({
        error: "No active GitHub App installation is connected.",
        code: "installation_not_connected"
      }, { status: 409 });
    }

    const githubInstallationId = Number(installation.githubInstallationId);
    if (!Number.isSafeInteger(githubInstallationId) || githubInstallationId <= 0) {
      return NextResponse.json({ error: "The saved installation identifier is invalid." }, { status: 500 });
    }

    const enqueued = await enqueueGitHubInventorySync(githubInstallationId, session.workspaceId, "manual");
    after(async () => { await processQueuedGitHubJobsAndContinue(request.nextUrl.origin); });

    return NextResponse.json({
      success: true,
      queued: true,
      coalesced: !enqueued,
      message: "Repository inventory sync has been queued."
    }, { status: 202 });
  } catch (error) {
    return apiErrorResponse(error, { operation: "github.inventory_sync.queue" });
  }
}
