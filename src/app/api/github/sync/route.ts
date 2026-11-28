import { after, NextRequest, NextResponse } from "next/server";
import { getOwnerSession } from "@/lib/auth/session";
import { enqueuePendingRepositoryContentJobs } from "@/lib/github/content";
import { processQueuedGitHubJobs } from "@/lib/jobs/github";
import { enqueuePendingRepositoryContentJobs } from "@/lib/github/content";
import { processQueuedGitHubJobs } from "@/lib/jobs/github";
import {
  RepositoryInventorySyncError,
  syncGitHubRepositoryInventory
} from "@/lib/github/inventory";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: NextRequest) {
  const session = await getOwnerSession();
  if (!session) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const origin = request.headers.get("origin");
  if (origin) {
    try {
      if (new URL(origin).origin !== request.nextUrl.origin) {
        return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
      }
    } catch {
      return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
    }
  }

  try {
    const ownerId = Number(session.githubUserId);
    const result = await syncGitHubRepositoryInventory(ownerId);
    const contentJobsQueued = await enqueuePendingRepositoryContentJobs(ownerId);
    after(async () => { await processQueuedGitHubJobs(); });
    return NextResponse.json({ success: true, contentJobsQueued, ...result });
  } catch (error) {
    if (error instanceof RepositoryInventorySyncError) {
      return NextResponse.json(
        { error: error.message, code: error.safeCode },
        { status: error.status }
      );
    }
    return NextResponse.json(
      { error: "Repository inventory synchronization failed." },
      { status: 502 }
    );
  }
}
