import { NextRequest, NextResponse } from "next/server";

import { processQueuedGitHubJobsAndContinue } from "@/lib/jobs/github";
import { verifyGitHubJobDispatch } from "@/lib/jobs/qstash";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: NextRequest) {
  const payload = await verifyGitHubJobDispatch(request);
  if (!payload) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  try {
    const result = await processQueuedGitHubJobsAndContinue(payload.workspaceId);
    return NextResponse.json({ accepted: true, ...result });
  } catch (error) {
    console.error("[github-jobs] durable worker delivery failed", {
      errorName: error instanceof Error ? error.name : "UnknownError"
    });
    return NextResponse.json({ error: "The background job could not be completed." }, { status: 503 });
  }
}
