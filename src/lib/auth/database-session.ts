import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { getDatabase } from "@/lib/db";
import {
  authAccounts,
  portfolios,
  sessions,
  users,
  workspaceMemberships,
  workspaces
} from "@/lib/db/schema";

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const LAST_SEEN_WRITE_INTERVAL_MS = 5 * 60 * 1000;

function hashSessionToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export async function createDatabaseOwnerSession(input: {
  githubUserId: string;
  login: string;
  email: string;
  avatarUrl?: string;
}): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  const tokenHash = hashSessionToken(token);
  const db = getDatabase();
  const now = new Date();

  await db.transaction(async (tx) => {
    // Serialize first-login provisioning for this immutable GitHub account ID.
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`morphfolio:github:${input.githubUserId}`}))`);

    const [existing] = await tx
      .select({ userId: authAccounts.userId, status: users.status })
      .from(authAccounts)
      .innerJoin(users, eq(users.id, authAccounts.userId))
      .where(and(
        eq(authAccounts.provider, "github"),
        eq(authAccounts.providerAccountId, input.githubUserId)
      ))
      .limit(1);

    let userId = existing?.userId;

    if (existing && existing.status !== "active") {
      throw new Error("This account is not active.");
    }

    if (!userId) {
      const [user] = await tx.insert(users).values({
        displayName: input.login,
        avatarUrl: input.avatarUrl ?? null
      }).returning({ id: users.id });

      if (!user) throw new Error("Account provisioning failed.");
      userId = user.id;

      await tx.insert(authAccounts).values({
        userId,
        provider: "github",
        providerAccountId: input.githubUserId,
        providerUsername: input.login,
        providerEmail: input.email
      });
    } else {
      await tx.update(authAccounts).set({
        providerUsername: input.login,
        providerEmail: input.email,
        updatedAt: now
      }).where(and(
        eq(authAccounts.provider, "github"),
        eq(authAccounts.providerAccountId, input.githubUserId)
      ));

      await tx.update(users).set({
        displayName: input.login,
        avatarUrl: input.avatarUrl ?? null,
        updatedAt: now
      }).where(eq(users.id, userId));
    }

    const [membership] = await tx
      .select({ workspaceId: workspaceMemberships.workspaceId })
      .from(workspaceMemberships)
      .where(eq(workspaceMemberships.userId, userId))
      .limit(1);

    let workspaceId = membership?.workspaceId;
    if (!workspaceId) {
      const [workspace] = await tx.insert(workspaces).values({
        name: "Personal workspace",
        type: "personal"
      }).returning({ id: workspaces.id });
      if (!workspace) throw new Error("Workspace provisioning failed.");
      workspaceId = workspace.id;
      await tx.insert(workspaceMemberships).values({
        workspaceId,
        userId,
        role: "owner"
      });
    }

    const [portfolio] = await tx
      .select({ id: portfolios.id })
      .from(portfolios)
      .where(eq(portfolios.workspaceId, workspaceId))
      .limit(1);

    if (!portfolio) {
      await tx.insert(portfolios).values({
        workspaceId,
        name: "My Portfolio",
        status: "draft"
      });
    }

    await tx.insert(sessions).values({
      userId,
      tokenHash,
      expiresAt: new Date(now.getTime() + SESSION_TTL_MS),
      lastSeenAt: now
    });
  });

  return token;
}

export async function getDatabaseOwnerSession(token: string): Promise<{
  githubUserId: string;
  login: string;
  email: string;
  avatarUrl?: string;
  workspaceId: string;
  expiresAt: number;
} | null> {
  if (!token || token.length > 256) return null;

  const db = getDatabase();
  const now = new Date();
  const [record] = await db
    .select({
      githubUserId: authAccounts.providerAccountId,
      login: authAccounts.providerUsername,
      email: authAccounts.providerEmail,
      avatarUrl: users.avatarUrl,
      workspaceId: workspaceMemberships.workspaceId,
      expiresAt: sessions.expiresAt,
      lastSeenAt: sessions.lastSeenAt
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .innerJoin(workspaceMemberships, eq(workspaceMemberships.userId, users.id))
    .innerJoin(authAccounts, and(
      eq(authAccounts.userId, users.id),
      eq(authAccounts.provider, "github")
    ))
    .where(and(
      eq(sessions.tokenHash, hashSessionToken(token)),
      isNull(sessions.revokedAt),
      gt(sessions.expiresAt, now),
      eq(users.status, "active")
    ))
    .limit(1);

  if (!record || !record.login || !record.email) return null;

  if (!record.lastSeenAt || now.getTime() - record.lastSeenAt.getTime() >= LAST_SEEN_WRITE_INTERVAL_MS) {
    await db.update(sessions).set({ lastSeenAt: now }).where(and(
      eq(sessions.tokenHash, hashSessionToken(token)),
      isNull(sessions.revokedAt)
    ));
  }

  return {
    githubUserId: record.githubUserId,
    login: record.login,
    email: record.email,
    ...(record.avatarUrl ? { avatarUrl: record.avatarUrl } : {}),
    workspaceId: record.workspaceId,
    expiresAt: Math.floor(record.expiresAt.getTime() / 1000)
  };
}

export async function revokeDatabaseOwnerSession(token: string): Promise<void> {
  if (!token || token.length > 256) return;
  const db = getDatabase();
  await db.update(sessions).set({ revokedAt: new Date() }).where(and(
    eq(sessions.tokenHash, hashSessionToken(token)),
    isNull(sessions.revokedAt)
  ));
}
