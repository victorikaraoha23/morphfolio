import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("AI generation guardrails meter both AI generation paths", async () => {
  const [usage, repository, profile] = await Promise.all([
    read("../src/lib/ai/usage.ts"),
    read("../src/lib/github/content.ts"),
    read("../src/app/api/owner/portfolio/generate/route.ts")
  ]);
  assert.match(usage, /pg_advisory_xact_lock/);
  assert.match(usage, /Date\.UTC\(now\.getUTCFullYear\(\), now\.getUTCMonth\(\), 1\)/);
  assert.match(usage, /DEFAULT_MONTHLY_LIMIT = 50/);
  assert.match(usage, /Math\.min\(configured, 500\)/);
  assert.match(usage, /REPEAT_GENERATION_COOLDOWN_MS = 10 \* 60 \* 1000/);
  assert.match(usage, /STALE_RESERVATION_TTL_MS = 30 \* 60 \* 1000/);
  assert.match(usage, /eq\(aiUsageEvents\.status, "succeeded"\)/);
  assert.match(usage, /eq\(aiUsageEvents\.status, "reserved"\)/);
  assert.match(usage, /gte\(aiUsageEvents\.createdAt, activeReservationSince\)/);
  assert.match(usage, /eq\(aiUsageEvents\.status, "reserved"\)\)\);/);
  assert.match(repository, /feature: "repository_profile"/);
  assert.match(repository, /ai_monthly_limit_reached/);
  assert.match(repository, /completeAiGeneration\(reservation\.eventId/);
  assert.match(profile, /feature: "portfolio_profile"/);
  assert.match(profile, /ai_monthly_limit_reached/);
  assert.match(profile, /completeAiGeneration\(usageEventId/);
});

test("AI usage migration constrains event types and states", async () => {
  const migration = await read("../drizzle/0018_ai_generation_guardrails.sql");
  assert.match(migration, /CREATE TABLE ai_usage_events/);
  assert.match(migration, /feature IN \(\x27repository_profile\x27, \x27portfolio_profile\x27\)/);
  assert.match(migration, /status IN \(\x27reserved\x27, \x27succeeded\x27, \x27failed\x27\)/);
  assert.match(migration, /ai_usage_events_workspace_created_idx/);
});
