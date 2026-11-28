import { NextResponse } from "next/server";
import { clearOwnerSessionCookie } from "@/lib/auth/session";

export const runtime = "nodejs";

export async function POST() {
  const response = NextResponse.json({ signedOut: true });
  clearOwnerSessionCookie(response);
  return response;
}
