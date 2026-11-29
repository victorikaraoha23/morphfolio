import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { getOwnerSession } from "@/lib/auth/session";
import { getInstallationDetails } from "@/lib/github/app";
import { getDatabase } from "@/lib/db";
import { githubInstallations, ownerAuditEvents } from "@/lib/db/schema";

export const runtime = "nodejs";

function stateMatches(expected: string | undefined, actual: string | null): boolean {
  if (!expected || !actual) return false;
  const left = Buffer.from(expected);
  const right = Buffer.from(actual);
  return left.length === right.length && timingSafeEqual(left, right);
}

export async function GET(request: NextRequest) {
  const session = await getOwnerSession();
  if (!session) return NextResponse.redirect(new URL("/?auth=required", request.nextUrl.origin));

  const stateCookie = request.cookies.get("morphfolio_install_state")?.value;
  const state = request.nextUrl.searchParams.get("state");
  const installationIdValue = request.nextUrl.searchParams.get("installation_id");
  const setupAction = request.nextUrl.searchParams.get("setup_action");
  if (!stateMatches(stateCookie, state)) {
    const response = NextResponse.json({ error: "Invalid installation state." }, { status: 400 });
    response.cookies.set("morphfolio_install_state", "", { path: "/api/github/install/callback", maxAge: 0 });
    return response;
  }

  const clearState = (response: NextResponse) => {
    response.cookies.set("morphfolio_install_state", "", { path: "/api/github/install/callback", maxAge: 0 });
    return response;
  };

  if (!["install", "update"].includes(setupAction ?? "") || !installationIdValue || !/^[0-9]+$/.test(installationIdValue)) {
    return clearState(NextResponse.redirect(new URL("/?github=installation_cancelled", request.nextUrl.origin)));
  }

  const installationId = Number(installationIdValue);
  if (!Number.isSafeInteger(installationId) || installationId <= 0) {
    return clearState(NextResponse.json({ error: "Invalid installation identifier." }, { status: 400 }));
  }

  try {
    const installation = await getInstallationDetails(installationId);
    if (
      installation.account.id !== Number(session.githubUserId) ||
      installation.account.type !== "User" ||
      installation.suspended_at
    ) {
      return clearState(NextResponse.json({ error: "This installation does not belong to the authenticated owner." }, { status: 403 }));
    }

    if (installation.permissions.metadata !== "read" || installation.permissions.contents !== "read") {
      return clearState(NextResponse.json({ error: "The GitHub App must have Metadata and Contents read-only permissions." }, { status: 403 }));
    }

    const db = getDatabase();
    await db.transaction(async (tx) => {
      const [saved] = await tx.insert(githubInstallations).values({
        githubInstallationId: BigInt(installation.id),
        accountGithubId: BigInt(installation.account.id),
        accountLogin: installation.account.login,
        accountType: "user",
        permissions: installation.permissions,
        suspendedAt: null,
        uninstalledAt: null,
        installedAt: new Date(),
        updatedAt: new Date()
      }).onConflictDoUpdate({
        target: githubInstallations.githubInstallationId,
        set: {
          accountGithubId: BigInt(installation.account.id),
          accountLogin: installation.account.login,
          accountType: "user",
          permissions: installation.permissions,
          suspendedAt: null,
          uninstalledAt: null,
          installedAt: new Date(),
          updatedAt: new Date()
        }
      }).returning({ id: githubInstallations.id });

      await tx.insert(ownerAuditEvents).values({
        actorGithubUserId: BigInt(session.githubUserId),
        action: "github_installation_connected",
        targetType: "github_installation",
        targetId: String(installation.id),
        metadata: { accountLogin: installation.account.login }
      });
      if (!saved) throw new Error("Installation persistence failed.");
    });

    return clearState(NextResponse.redirect(new URL("/?github=connected", request.nextUrl.origin)));
  } catch {
    return clearState(NextResponse.redirect(new URL("/?github=connection_failed", request.nextUrl.origin)));
  }
}
