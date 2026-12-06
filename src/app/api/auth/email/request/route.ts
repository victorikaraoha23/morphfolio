import { NextResponse } from "next/server";

export const runtime = "nodejs";

// Email-only sign-in was a temporary pilot shortcut. It must never mint an
// authenticated session because a submitted email address proves no identity.
export async function POST() {
  return NextResponse.json(
    { error: "Email-only sign-in is disabled. Continue with GitHub authentication." },
    { status: 410 }
  );
}
