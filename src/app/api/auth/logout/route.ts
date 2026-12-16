import { NextRequest, NextResponse } from "next/server";
import { isSameOriginRequest } from "@/lib/security/request-origin.mjs";
import { SESSION_COOKIE, clearOwnerSessionCookie } from "@/lib/auth/session";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request.headers.get("origin"), request.nextUrl.origin)) {
    return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  }
  const response = NextResponse.redirect(new URL("/", request.nextUrl.origin), { status: 303 });
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  await clearOwnerSessionCookie(response, token);
  return response;
}
