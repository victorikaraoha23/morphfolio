import "server-only";

import { createHash } from "node:crypto";
import { and, count, desc, eq, gte, or, sql } from "drizzle-orm";
import { getDatabase } from "@/lib/db";
import { aiUsageEvents } from "@/lib/db/schema";

const DEFAULT_MONTHLY_LIMIT = 50;
const DEFAULT_PORTFOLIO_BURST_LIMIT = 5;
const PORTFOLIO_BURST_WINDOW_MS = 10 * 60 * 1000;
const REPEAT_GENERATION_COOLDOWN_MS = 10 * 60 * 1000;
// A request that disappears without completing must not reserve quota forever.
// Durable portfolio jobs refresh their job lease frequently and finish well inside this window.
const STALE_RESERVATION_TTL_MS = 30 * 60 * 1000;

export function createAiInputHash(value: unknown): string {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

function getMonthlyLimit(): number {
  const configured = Number.parseInt(process.env.AI_MONTHLY_RUN_LIMIT ?? "", 10);
  if (!Number.isFinite(configured)) return DEFAULT_MONTHLY_LIMIT;
  return Math.max(1, Math.min(configured, 500));
}

export async function reserveAiGeneration(input: { workspaceId: string; repositoryId?: string; feature: "repository_profile" | "portfolio_profile"; inputHash: string }): Promise<
  | { allowed: true; eventId: string; used: number; limit: number }
  | { allowed: false; reason: "monthly_limit" | "cooldown" | "rate_limit"; used: number; limit: number }
> {
  const db = getDatabase();
  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const activeReservationSince = new Date(now.getTime() - STALE_RESERVATION_TTL_MS);
  const limit = getMonthlyLimit();

  return db.transaction(async (tx) => {
    // Serialize reservations per workspace so concurrent requests cannot exceed the cap.
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${input.workspaceId}))`);

    // Only completed successes and live reservations consume quota. Failed attempts are
    // retained for diagnostics but never charged against the owner's monthly allowance.
    const [usage] = await tx.select({ used: count() }).from(aiUsageEvents).where(and(
      eq(aiUsageEvents.workspaceId, input.workspaceId),
      gte(aiUsageEvents.createdAt, monthStart),
      or(
        eq(aiUsageEvents.status, "succeeded"),
        and(eq(aiUsageEvents.status, "reserved"), gte(aiUsageEvents.createdAt, activeReservationSince))
      )
    ));
    const used = Number(usage?.used ?? 0);
    if (used >= limit) return { allowed: false as const, reason: "monthly_limit" as const, used, limit };

    // Failed generations do not consume the monthly success allowance, but
    // they do count toward a short burst limit to prevent runaway provider spend.
    if (input.feature === "portfolio_profile") {
      const configuredBurst = Number.parseInt(process.env.AI_PORTFOLIO_BURST_LIMIT ?? "", 10);
      const burstLimit = Number.isFinite(configuredBurst) ? Math.max(1, Math.min(configuredBurst, 20)) : DEFAULT_PORTFOLIO_BURST_LIMIT;
      const burstSince = new Date(now.getTime() - PORTFOLIO_BURST_WINDOW_MS);
      const [recentAttempts] = await tx.select({ used: count() }).from(aiUsageEvents).where(and(
        eq(aiUsageEvents.workspaceId, input.workspaceId),
        eq(aiUsageEvents.feature, "portfolio_profile"),
        gte(aiUsageEvents.createdAt, burstSince)
      ));
      if (Number(recentAttempts?.used ?? 0) >= burstLimit) {
        return { allowed: false as const, reason: "rate_limit" as const, used, limit };
      }
    }

    if (input.repositoryId) {
      const cooldownSince = new Date(now.getTime() - REPEAT_GENERATION_COOLDOWN_MS);
      const [recent] = await tx.select({ id: aiUsageEvents.id }).from(aiUsageEvents).where(and(
        eq(aiUsageEvents.workspaceId, input.workspaceId),
        eq(aiUsageEvents.repositoryId, input.repositoryId),
        eq(aiUsageEvents.inputHash, input.inputHash),
        gte(aiUsageEvents.createdAt, cooldownSince),
        or(eq(aiUsageEvents.status, "succeeded"), eq(aiUsageEvents.status, "reserved"))
      )).orderBy(desc(aiUsageEvents.createdAt)).limit(1);
      if (recent) return { allowed: false as const, reason: "cooldown" as const, used, limit };
    }

    const [event] = await tx.insert(aiUsageEvents).values({
      workspaceId: input.workspaceId,
      repositoryId: input.repositoryId ?? null,
      feature: input.feature,
      inputHash: input.inputHash,
      status: "reserved"
    }).returning({ id: aiUsageEvents.id });

    if (!event) throw new Error("ai_usage_reservation_failed");
    return { allowed: true as const, eventId: event.id, used: used + 1, limit };
  });
}

export async function completeAiGeneration(eventId: string, workspaceId: string, status: "succeeded" | "failed", safeErrorCode?: string) {
  // Make completion idempotent: only the owner of an outstanding reservation can settle it.
  await getDatabase().update(aiUsageEvents)
    .set({ status, safeErrorCode: safeErrorCode ?? null, completedAt: new Date() })
    .where(and(
      eq(aiUsageEvents.id, eventId),
      eq(aiUsageEvents.workspaceId, workspaceId),
      eq(aiUsageEvents.status, "reserved")
    ));
}
