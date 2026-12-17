import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { getOwnerSession } from "@/lib/auth/session";
import { canBindWorkspace } from "@/lib/security/workspace-binding.mjs";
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

function safeGitHubFailureCode(error: unknown): string {
  const message = error instanceof Error ? error.message : "";
  if (message.includes("GITHUB_APP_ID")) return "github_app_id_missing_or_invalid";
  if (message.includes("GITHUB_APP_PRIVATE_KEY")) return "github_app_private_key_missing_or_invalid";

  const status = message.match(/status (\\d{3})/i)?.[1];
  if (status) return `github_api_http_${status}`;

  const code = (error as NodeJS.ErrnoException | undefined)?.code;
  if (code === "ERR_OSSL_UNSUPPORTED" || code === "ERR_OSSL_PEM_NO_START_LINE") {
    return "github_app_private_key_unreadable";
  }
  if (code === "ETIMEDOUT" || code === "UND_ERR_CONNECT_TIMEOUT" || error instanceof Error && error.name === "TimeoutError") {
    return "github_api_timeout";
  }
  if (error instanceof Error && error.message.toLowerCase().includes("fetch failed")) {
    return "github_api_network_error";
  }
  return "github_app_request_failed";
}

function safeDatabaseFailureCode(error: unknown): string {
  const code = (error as { code?: unknown } | undefined)?.code;
  if (code === "42P01" || code === "42703" || code === "3F000") return "staging_database_schema_mismatch";
  if (code === "23505") return "staging_database_unique_conflict";
  if (typeof code === "string" && code.startsWith("08")) return "staging_database_connection_failed";
  if (code === "ECONNREFUSED" || code === "ETIMEDOUT") return "staging_database_connection_failed";
  if (error instanceof Error && error.message.includes("DATABASE_URL")) return "staging_database_url_missing_or_invalid";
  return "staging_database_write_failed";
}

export async function GET(request: NextRequest) {
  const session = await getOwnerSession();
  if (!session) return NextResponse.redirect(new URL("/?auth=required", request.nextUrl.origin));
  if (!session.workspaceId) return NextResponse.redirect(new URL("/?github=connection_failed&reason=workspace_context_missing", request.nextUrl.origin));
  const workspaceId = session.workspaceId;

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

  const fail = (stage: "github_app_verification" | "database_persistence", reason: string) => {
    // Log only a fixed diagnostic code and stage. Never log credentials, JWTs, SQL, or raw provider errors.
    console.error("[github-install] callback_failed", { stage, reason });
    const destination = new URL("/?github=connection_failed", request.nextUrl.origin);
    destination.searchParams.set("reason", reason);
    return clearState(NextResponse.redirect(destination));
  };

  if (!["install", "update"].includes(setupAction ?? "") || !installationIdValue || !/^[0-9]+$/.test(installationIdValue)) {
    return clearState(NextResponse.redirect(new URL("/?github=installation_cancelled", request.nextUrl.origin)));
  }

  const installationId = Number(installationIdValue);
  if (!Number.isSafeInteger(installationId) || installationId <= 0) {
    return clearState(NextResponse.json({ error: "Invalid installation identifier." }, { status: 400 }));
  }

  let installation: Awaited<ReturnType<typeof getInstallationDetails>>;
  try {
    installation = await getInstallationDetails(installationId);
  } catch (error) {
    return fail("github_app_verification", safeGitHubFailureCode(error));
  }

  if (
    installation.account.id !== Number(session.githubUserId) ||
    installation.account.type !== "User" ||
    installation.suspended_at
  ) {
    return clearState(NextResponse.json({ error: "This installation does not belong to the authenticated owner." }, { status: 403 }));
  }

  if (installation.permissions.metadata !== "read" || !(installation.permissions.contents === "read" || installation.permissions.contents === "write")) {
    return clearState(NextResponse.json({ error: "The GitHub App must have Metadata read and Contents read or write permissions." }, { status: 403 }));
  }

  try {
    const db = getDatabase();
    await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`morphfolio:installation:${installation.id}`}))`);
      const [existingInstallation] = await tx.select({ workspaceId: githubInstallations.workspaceId })
        .from(githubInstallations)
        .where(eq(githubInstallations.githubInstallationId, BigInt(installation.id)))
        .for("update")
        .limit(1);
      if (!canBindWorkspace(existingInstallation?.workspaceId, workspaceId)) {
        throw new Error("installation_workspace_conflict");
      }

      const [saved] = await tx.insert(githubInstallations).values({
        workspaceId: workspaceId,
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
        workspaceId: workspaceId,
        actorGithubUserId: BigInt(session.githubUserId),
        action: "github_installation_connected",
        targetType: "github_installation",
        targetId: String(installation.id),
        metadata: { accountLogin: installation.account.login }
      });
      if (!saved) throw new Error("Installation persistence failed.");
    });
  } catch (error) {
    return fail("database_persistence", safeDatabaseFailureCode(error));
  }

  return clearState(NextResponse.redirect(new URL("/?github=connected", request.nextUrl.origin)));
}
