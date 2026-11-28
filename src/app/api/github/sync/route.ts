import { NextRequest, NextResponse } from "next/server";
import { getOwnerSession } from "@/lib/auth/session";
import {
  RepositoryInventorySyncError,
  syncGitHubRepositoryInventory
} from "@/lib/github/inventory";

export const runtime = "nodejs";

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
    const result = await syncGitHubRepositoryInventory(Number(session.githubUserId));
    return NextResponse.json({ success: true, ...result });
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
