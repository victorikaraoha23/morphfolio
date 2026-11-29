import { NextResponse } from "next/server";

export function GET(request: Request) {
  return NextResponse.redirect(new URL("/sign-in?error=legacy-oauth-disabled", request.url));
}
