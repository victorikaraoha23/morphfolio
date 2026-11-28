import { NextResponse } from "next/server";
import { getOwnerSession } from "@/lib/auth/session";

export const runtime = "nodejs";

export async function GET() {
  const session = await getOwnerSession();
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const slug = process.env.GITHUB_APP_SLUG?.trim();
  if (!slug || !/^[a-zA-Z0-9-]+$/.test(slug)) {
    return NextResponse.json({ error: "GitHub App slug is not configured." }, { status: 503 });
  }

  const installUrl = new URL(`https://github.com/apps/${slug}/installations/new`);
  installUrl.searchParams.set("state", "morphfolio-install");
  return NextResponse.redirect(installUrl);
}
