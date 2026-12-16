import { timingSafeEqual } from "node:crypto";
import { after, NextRequest, NextResponse } from "next/server";
import { and, isNull, sql } from "drizzle-orm";

import { getDatabase } from "@/lib/db";
import { githubInstallations } from "@/lib/db/schema";
import { enqueueGitHubInventorySync, processQueuedGitHubJobsAndContinue } from "@/lib/jobs/github";

export const runtime = "nodejs";
export const maxDuration = 60;

function authorized(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  const authorization = request.headers.get("authorization");
  if (!secret || !authorization?.startsWith("Bearer ")) return false;
  const supplied = Buffer.from(authorization.slice(7));
  const expected = Buffer.from(secret);
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

export async function GET(request: NextRequest) {
  if (!authorized(request)) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  try {
    const db = getDatabase();
    const installations = await db.select({
      githubInstallationId: githubInstallations.githubInstallationId,
      workspaceId: githubInstallations.workspaceId
    }).from(githubInstallations).where(and(isNull(githubInstallations.uninstalledAt), isNull(githubInstallations.suspendedAt), sql`${githubInstallations.workspaceId} IS NOT NULL`));

    let enqueued = 0;
    for (const installation of installations) {
      const id = Number(installation.githubInstallationId);
      if (Number.isSafeInteger(id) && id > 0 && await enqueueGitHubInventorySync(id, installation.workspaceId!, "reconciliation")) {
        enqueued += 1;
      }
    }

    after(async () => { await processQueuedGitHubJobsAndContinue(request.nextUrl.origin); });
    return NextResponse.json({ success: true, installationsChecked: installations.length, enqueued, queued: true }, { status: 202 });
  } catch {
    return NextResponse.json({ error: "Scheduled GitHub reconciliation failed." }, { status: 503 });
  }
}
