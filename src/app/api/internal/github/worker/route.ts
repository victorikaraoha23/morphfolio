import { timingSafeEqual } from "node:crypto";
import { after, NextRequest, NextResponse } from "next/server";

import { processQueuedGitHubJobsAndContinue } from "@/lib/jobs/github";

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

export async function POST(request: NextRequest) {
  if (!authorized(request)) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  after(async () => {
    await processQueuedGitHubJobsAndContinue(request.nextUrl.origin);
  });

  return NextResponse.json({ accepted: true, queued: true }, { status: 202 });
}
