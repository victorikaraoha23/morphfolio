import { randomBytes } from "node:crypto";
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

  const state = randomBytes(32).toString("base64url");
  const installUrl = new URL(`https://github.com/apps/${slug}/installations/new`);
  installUrl.searchParams.set("state", state);
  const response = NextResponse.redirect(installUrl);
  response.cookies.set("morphfolio_install_state", state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/github/install/callback",
    maxAge: 600
  });
  return response;
}
