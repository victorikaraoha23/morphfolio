import { NextRequest, NextResponse } from "next/server";
import { clearOwnerSessionCookie } from "@/lib/auth/session";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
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
  const response = NextResponse.redirect(new URL("/", request.nextUrl.origin), { status: 303 });
  clearOwnerSessionCookie(response);
  return response;
}
