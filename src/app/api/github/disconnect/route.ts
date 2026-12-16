import { and, eq, isNull, inArray, sql } from "drizzle-orm";
import { isSameOriginRequest } from "@/lib/security/request-origin.mjs";
import { NextRequest, NextResponse } from "next/server";
import { getOwnerSession } from "@/lib/auth/session";
import { getDatabase } from "@/lib/db";
import { githubInstallations, ownerAuditEvents, projects, repositories } from "@/lib/db/schema";
import { uninstallGitHubAppInstallation } from "@/lib/github/app";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const session = await getOwnerSession();
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  if (!isSameOriginRequest(request.headers.get("origin"), request.nextUrl.origin)) {
    return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  }

  try {
    const db = getDatabase();
    const [installation] = await db.select({
      id: githubInstallations.id,
      githubInstallationId: githubInstallations.githubInstallationId
    }).from(githubInstallations).where(and(
      eq(githubInstallations.accountGithubId, BigInt(session.githubUserId)),
      isNull(githubInstallations.uninstalledAt),
      ...(session.workspaceId ? [eq(githubInstallations.workspaceId, session.workspaceId)] : [])
    )).limit(1);

    if (!installation) return NextResponse.json({ error: "There is no active GitHub installation to disconnect." }, { status: 404 });

    await uninstallGitHubAppInstallation(Number(installation.githubInstallationId));
    const now = new Date();

    await db.transaction(async (tx) => {
      await tx.update(githubInstallations).set({
        uninstalledAt: now, suspendedAt: null, updatedAt: now
      }).where(and(
        eq(githubInstallations.id, installation.id),
        ...(session.workspaceId ? [eq(githubInstallations.workspaceId, session.workspaceId)] : [])
      ));

      const affected = await tx.update(repositories).set({
        isAccessible: false, syncStatus: "inaccessible",
        safeErrorCode: "github_app_uninstalled", updatedAt: now
      }).where(and(
        eq(repositories.installationId, installation.id),
        ...(session.workspaceId ? [eq(repositories.workspaceId, session.workspaceId)] : [])
      ))
        .returning({ id: repositories.id });

      if (affected.length) {
        const linkedProjects = await tx.select({ id: projects.id }).from(projects)
          .where(and(
            inArray(projects.repositoryId, affected.map((row) => row.id)),
            ...(session.workspaceId ? [eq(projects.workspaceId, session.workspaceId)] : [])
          ));
        for (const project of linkedProjects) {
          await tx.execute(sql`SELECT unpublish_ineligible_project(${project.id}::uuid)`);
        }
      }

      await tx.insert(ownerAuditEvents).values({
        ...(session.workspaceId ? { workspaceId: session.workspaceId } : {}),
        actorGithubUserId: BigInt(session.githubUserId),
        action: "github_installation_disconnected",
        targetType: "github_installation",
        targetId: String(installation.githubInstallationId),
        metadata: { repositoriesMadeInaccessible: affected.length }
      });
    });

    return NextResponse.json({ success: true, disconnected: true });
  } catch {
    return NextResponse.json({ error: "GitHub could not be disconnected. Check the integration status and try again." }, { status: 502 });
  }
}
