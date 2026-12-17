import "server-only";

import { createHash } from "node:crypto";
import { and, eq, inArray, isNull, notInArray, or, sql } from "drizzle-orm";
import { getDatabase } from "@/lib/db";
import {
  githubInstallations,
  ownerAuditEvents,
  projects,
  repositories,
  syncRuns
} from "@/lib/db/schema";
import { getInstallationDetails, listInstallationRepositories } from "@/lib/github/app";

const UPSERT_BATCH_SIZE = 200;

export class RepositoryInventorySyncError extends Error {
  constructor(message: string, readonly status: number, readonly safeCode: string) {
    super(message);
    this.name = "RepositoryInventorySyncError";
  }
}

function getMetadataHash(repository: {
  owner: { login: string };
  name: string;
  full_name: string;
  html_url: string;
  default_branch: string | null;
  description: string | null;
  homepage?: string | null;
  visibility?: "public" | "private" | "internal";
  private: boolean;
  archived: boolean;
  fork: boolean;
  disabled?: boolean;
}): string {
  const canonical = JSON.stringify({
    ownerLogin: repository.owner.login,
    name: repository.name,
    fullName: repository.full_name,
    htmlUrl: repository.html_url,
    defaultBranch: repository.default_branch,
    description: repository.description,
    homepage: repository.homepage ?? null,
    visibility: repository.visibility ?? (repository.private ? "private" : "public"),
    archived: repository.archived,
    fork: repository.fork,
    disabled: repository.disabled ?? false
  });
  return createHash("sha256").update(canonical).digest("hex");
}

export async function syncGitHubRepositoryInventory(
  ownerGithubUserId: number,
  workspaceId: string,
  triggerType: "manual" | "webhook" | "reconciliation" = "manual"
) {
  if (!Number.isSafeInteger(ownerGithubUserId) || ownerGithubUserId <= 0) {
    throw new RepositoryInventorySyncError("Invalid owner identity.", 400, "invalid_owner_identity");
  }

  const db = getDatabase();
  const [installation] = await db
    .select()
    .from(githubInstallations)
    .where(and(
      eq(githubInstallations.workspaceId, workspaceId),
      eq(githubInstallations.accountGithubId, BigInt(ownerGithubUserId)),
      isNull(githubInstallations.uninstalledAt)
    ))
    .limit(1);

  if (!installation) {
    throw new RepositoryInventorySyncError(
      "No active GitHub App installation is connected.",
      409,
      "installation_not_connected"
    );
  }

  const installationId = Number(installation.githubInstallationId);
  if (!Number.isSafeInteger(installationId) || installationId <= 0) {
    throw new RepositoryInventorySyncError(
      "The saved installation identifier is invalid.",
      500,
      "invalid_saved_installation"
    );
  }

  const [syncRun] = await db.insert(syncRuns).values({
    workspaceId,
    installationId: installation.id,
    triggerType,
    status: "running",
    startedAt: new Date()
  }).returning({ id: syncRuns.id });

  if (!syncRun) {
    throw new RepositoryInventorySyncError(
      "Could not start the repository inventory sync.",
      500,
      "sync_run_creation_failed"
    );
  }

  try {
    const details = await getInstallationDetails(installationId);
    if (
      details.id !== installationId ||
      details.account.id !== ownerGithubUserId ||
      details.account.type !== "User"
    ) {
      throw new RepositoryInventorySyncError(
        "The connected installation no longer matches the authenticated owner.",
        403,
        "installation_owner_mismatch"
      );
    }

    if (details.suspended_at) {
      const now = new Date();
      await db.transaction(async (tx) => {
        await tx.update(githubInstallations)
          .set({ suspendedAt: new Date(details.suspended_at!), updatedAt: now })
          .where(and(eq(githubInstallations.id, installation.id), eq(githubInstallations.workspaceId, workspaceId)));

        const revoked = await tx.update(repositories)
          .set({
            isAccessible: false,
            syncStatus: "inaccessible",
            safeErrorCode: "installation_suspended",
            updatedAt: now
          })
          .where(and(eq(repositories.workspaceId, workspaceId), eq(repositories.installationId, installation.id)))
          .returning({ id: repositories.id });

        if (revoked.length) {
          const affected = await tx.select({ id: projects.id })
            .from(projects)
            .where(and(eq(projects.workspaceId, workspaceId), inArray(projects.repositoryId, revoked.map((row) => row.id))));
          for (const project of affected) {
            await tx.execute(sql`SELECT unpublish_ineligible_project(${project.id}::uuid)`);
          }
        }

        await tx.update(syncRuns).set({
          status: "failed",
          safeErrorCode: "installation_suspended",
          completedAt: now
        }).where(and(eq(syncRuns.id, syncRun.id), eq(syncRuns.workspaceId, workspaceId)));

        await tx.insert(ownerAuditEvents).values({
          workspaceId,
          actorGithubUserId: BigInt(ownerGithubUserId),
          action: "github_installation_suspended",
          targetType: "github_installation",
          targetId: String(installationId),
          metadata: { repositoriesMadeInaccessible: revoked.length }
        });
      });

      throw new RepositoryInventorySyncError(
        "The GitHub App installation is suspended.",
        409,
        "installation_suspended"
      );
    }

    if (details.permissions.metadata !== "read" || !(details.permissions.contents === "read" || details.permissions.contents === "write")) {
      throw new RepositoryInventorySyncError(
        "The GitHub App must retain Metadata read and Contents read or write permissions.",
        409,
        "installation_permissions_invalid"
      );
    }

    const discovered = await listInstallationRepositories(installationId);
    const seenIds = new Set<number>();
    for (const repository of discovered) {
      if (repository.owner.id !== ownerGithubUserId) {
        throw new RepositoryInventorySyncError(
          "The installation returned a repository outside the configured owner account.",
          403,
          "repository_owner_mismatch"
        );
      }
      if (seenIds.has(repository.id)) {
        throw new RepositoryInventorySyncError(
          "GitHub returned a duplicate repository identity.",
          502,
          "duplicate_repository_identity"
        );
      }
      seenIds.add(repository.id);
    }

    const now = new Date();
    let accessRevoked = 0;

    await db.transaction(async (tx) => {
      if (discovered.length) {
        const foreignRepositories = await tx.select({ id: repositories.id })
          .from(repositories)
          .where(and(
            inArray(repositories.githubRepositoryId, discovered.map((repository) => BigInt(repository.id))),
            sql`${repositories.workspaceId} IS DISTINCT FROM ${workspaceId}`
          ))
          .limit(1);
        if (foreignRepositories.length) {
          throw new RepositoryInventorySyncError(
            "A GitHub repository identity is already bound to another workspace.",
            409,
            "repository_workspace_conflict"
          );
        }
      }

      for (let offset = 0; offset < discovered.length; offset += UPSERT_BATCH_SIZE) {
        const batch = discovered.slice(offset, offset + UPSERT_BATCH_SIZE);
        const values = batch.map((repository) => {
          const disabled = repository.disabled ?? false;
          return {
            workspaceId,
            githubRepositoryId: BigInt(repository.id),
            installationId: installation.id,
            ownerLogin: repository.owner.login,
            name: repository.name,
            fullName: repository.full_name,
            htmlUrl: repository.html_url,
            defaultBranch: repository.default_branch,
            description: repository.description,
            homepage: repository.homepage ?? null,
            visibility: repository.visibility ?? (repository.private ? "private" : "public"),
            isArchived: repository.archived,
            isFork: repository.fork,
            isDisabled: disabled,
            isDeleted: false,
            isAccessible: !disabled,
            metadataHash: getMetadataHash(repository),
            syncStatus: disabled ? ("inaccessible" as const) : ("pending" as const),
            safeErrorCode: disabled ? "repository_disabled" : null,
            updatedAt: now
          };
        });

        const upserted = await tx.insert(repositories).values(values).onConflictDoUpdate({
          target: repositories.githubRepositoryId,
          setWhere: eq(repositories.workspaceId, workspaceId),
          set: {
            installationId: installation.id,
            ownerLogin: sql`excluded.owner_login`,
            name: sql`excluded.name`,
            fullName: sql`excluded.full_name`,
            htmlUrl: sql`excluded.html_url`,
            defaultBranch: sql`excluded.default_branch`,
            description: sql`excluded.description`,
            homepage: sql`excluded.homepage`,
            visibility: sql`excluded.visibility`,
            isArchived: sql`excluded.is_archived`,
            isFork: sql`excluded.is_fork`,
            isDisabled: sql`excluded.is_disabled`,
            isDeleted: false,
            isAccessible: sql`excluded.is_accessible`,
            metadataHash: sql`excluded.metadata_hash`,
            syncStatus: sql`CASE
              WHEN excluded.is_disabled = true
                THEN 'inaccessible'::repository_sync_status
              WHEN ${repositories.isAccessible} = false
                OR ${repositories.isDeleted} = true
                OR ${repositories.isDisabled} = true
                OR excluded.visibility IS DISTINCT FROM ${repositories.visibility}
                OR excluded.default_branch IS DISTINCT FROM ${repositories.defaultBranch}
                OR excluded.metadata_hash IS DISTINCT FROM ${repositories.metadataHash}
                THEN 'pending'::repository_sync_status
              ELSE ${repositories.syncStatus}
            END`,
            safeErrorCode: sql`CASE
              WHEN excluded.is_disabled = true THEN 'repository_disabled'
              WHEN ${repositories.isAccessible} = false
                OR ${repositories.isDeleted} = true
                OR ${repositories.isDisabled} = true
                OR excluded.visibility IS DISTINCT FROM ${repositories.visibility}
                OR excluded.default_branch IS DISTINCT FROM ${repositories.defaultBranch}
                OR excluded.metadata_hash IS DISTINCT FROM ${repositories.metadataHash}
                THEN NULL
              ELSE ${repositories.safeErrorCode}
            END`,
            updatedAt: now
          }
        }).returning({ id: repositories.id });
        if (upserted.length !== batch.length) {
          throw new RepositoryInventorySyncError(
            "A GitHub repository identity is already bound to another workspace.",
            409,
            "repository_workspace_conflict"
          );
        }
      }

      // Visibility and access transitions must withdraw existing public pages in
      // the same transaction as the authoritative metadata refresh.
      const ineligibleRows = await tx.select({ id: repositories.id })
        .from(repositories)
        .where(and(
          eq(repositories.workspaceId, workspaceId),
          eq(repositories.installationId, installation.id),
          or(
            eq(repositories.visibility, "private"),
            eq(repositories.visibility, "internal"),
            eq(repositories.isDisabled, true),
            eq(repositories.isAccessible, false)
          )
        ));
      if (ineligibleRows.length) {
        const affected = await tx.select({ id: projects.id })
          .from(projects)
          .where(and(eq(projects.workspaceId, workspaceId), inArray(projects.repositoryId, ineligibleRows.map((row) => row.id))));
        for (const project of affected) {
          await tx.execute(sql`SELECT unpublish_ineligible_project(${project.id}::uuid)`);
        }
      }

      const missing = discovered.length
        ? await tx.update(repositories)
          .set({
            isAccessible: false,
            syncStatus: "inaccessible",
            safeErrorCode: "installation_access_removed",
            updatedAt: now
          })
          .where(and(
            eq(repositories.workspaceId, workspaceId),
            eq(repositories.installationId, installation.id),
            notInArray(repositories.githubRepositoryId, [...seenIds].map(BigInt))
          ))
          .returning({ id: repositories.id })
        : await tx.update(repositories)
          .set({
            isAccessible: false,
            syncStatus: "inaccessible",
            safeErrorCode: "installation_access_removed",
            updatedAt: now
          })
          .where(and(eq(repositories.workspaceId, workspaceId), eq(repositories.installationId, installation.id)))
          .returning({ id: repositories.id });

      accessRevoked = missing.length;
      if (missing.length) {
        const affected = await tx.select({ id: projects.id })
          .from(projects)
          .where(and(eq(projects.workspaceId, workspaceId), inArray(projects.repositoryId, missing.map((row) => row.id))));
        for (const project of affected) {
          await tx.execute(sql`SELECT unpublish_ineligible_project(${project.id}::uuid)`);
        }
      }

      await tx.update(githubInstallations).set({
        accountLogin: details.account.login,
        permissions: details.permissions,
        suspendedAt: null,
        updatedAt: now
      }).where(and(eq(githubInstallations.id, installation.id), eq(githubInstallations.workspaceId, workspaceId)));

      await tx.update(syncRuns).set({
        status: "succeeded",
        completedAt: now,
        safeErrorCode: null
      }).where(and(eq(syncRuns.id, syncRun.id), eq(syncRuns.workspaceId, workspaceId)));

      await tx.insert(ownerAuditEvents).values({
        workspaceId,
        actorGithubUserId: BigInt(ownerGithubUserId),
        action: "github_repository_inventory_synced",
        targetType: "github_installation",
        targetId: String(installationId),
        metadata: {
          repositoriesObserved: discovered.length,
          repositoriesMadeInaccessible: accessRevoked
        }
      });
    });

    return {
      repositoriesObserved: discovered.length,
      repositoriesMadeInaccessible: accessRevoked,
      completedAt: now.toISOString()
    };
  } catch (error) {
    if (error instanceof RepositoryInventorySyncError && error.safeCode === "installation_suspended") {
      throw error;
    }

    const safeErrorCode = error instanceof RepositoryInventorySyncError
      ? error.safeCode
      : "repository_inventory_sync_failed";

    await db.update(syncRuns).set({
      status: "failed",
      safeErrorCode,
      completedAt: new Date()
    }).where(and(eq(syncRuns.id, syncRun.id), eq(syncRuns.workspaceId, workspaceId))).catch(() => undefined);

    if (error instanceof RepositoryInventorySyncError) throw error;

    throw new RepositoryInventorySyncError(
      "Repository inventory synchronization failed. No repository content was processed.",
      502,
      safeErrorCode
    );
  }
}
