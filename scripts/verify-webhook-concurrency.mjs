import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import pg from "pg";

const connectionString = process.env.DATABASE_TEST_URL?.trim();
if (!connectionString) throw new Error("DATABASE_TEST_URL is required.");
const databaseName = new URL(connectionString).pathname.replace(/^\//, "");
if (databaseName !== "morphfolio_test") {
  throw new Error("Webhook concurrency checks are restricted to the isolated morphfolio_test database.");
}
if (process.env.NODE_ENV === "production") {
  throw new Error("Refusing to run concurrency fixtures in production.");
}

const pool = new pg.Pool({ connectionString, max: 4, connectionTimeoutMillis: 10_000 });
const fixture = { workspaceId: null, installationId: null, repositoryId: null };
const passed = [];
const check = (name) => { passed.push(name); process.stdout.write(`✓ ${name}\n`); };

const a = await pool.connect();
const b = await pool.connect();

try {
  const workspace = await a.query(
    "INSERT INTO workspaces (name) VALUES ($1) RETURNING id",
    [`webhook-concurrency-${randomUUID().slice(0, 8)}`]
  );
  fixture.workspaceId = workspace.rows[0].id;

  const installation = await a.query(
    `INSERT INTO github_installations
      (workspace_id, github_installation_id, account_github_id, account_login, account_type)
     VALUES ($1, $2, $3, 'verification-owner', 'user') RETURNING id`,
    [fixture.workspaceId, (BigInt(Date.now()) * 1000n + BigInt(Math.floor(Math.random() * 900))).toString(),
      (BigInt(Date.now()) * 1000n + 77n).toString()]
  );
  fixture.installationId = installation.rows[0].id;

  const repository = await a.query(
    `INSERT INTO repositories
      (workspace_id, github_repository_id, installation_id, owner_login, name, full_name, html_url, visibility, private_analysis_opt_in)
     VALUES ($1, $2, $3, 'verification-owner', 'fixture', 'verification-owner/fixture',
       'https://github.com/verification-owner/fixture', 'public', true)
     RETURNING id`,
    [fixture.workspaceId, (BigInt(Date.now()) * 1000n + 88n).toString(), fixture.installationId]
  );
  fixture.repositoryId = repository.rows[0].id;

  const deliveryId = randomUUID();
  const insertDelivery = () => pool.query(
    `INSERT INTO webhook_deliveries (workspace_id, github_delivery_id, event_name, action)
     VALUES ($1, $2, 'repository', 'privatized')
     ON CONFLICT DO NOTHING RETURNING id`,
    [fixture.workspaceId, deliveryId]
  );
  const duplicateDeliveries = await Promise.all([insertDelivery(), insertDelivery()]);
  assert.equal(duplicateDeliveries.reduce((n, result) => n + result.rowCount, 0), 1);
  check("concurrent duplicate GitHub deliveries produce exactly one persisted delivery");

  const dedupeKey = `verify-concurrent-${randomUUID()}`;
  const insertJob = () => pool.query(
    `INSERT INTO background_jobs (workspace_id, job_type, status, payload, dedupe_key)
     VALUES ($1, 'github_repository_content_sync', 'queued', '{"repositoryId":"${fixture.repositoryId}"}'::jsonb, $2)
     ON CONFLICT DO NOTHING RETURNING id`,
    [fixture.workspaceId, dedupeKey]
  );
  const duplicateJobs = await Promise.all([insertJob(), insertJob()]);
  assert.equal(duplicateJobs.reduce((n, result) => n + result.rowCount, 0), 1);
  check("concurrent webhook job enqueue attempts coalesce to one queued job");

  const project = await a.query(
    `INSERT INTO projects
      (workspace_id, repository_id, slug, publication_status, approved_by_github_user_id, approved_at, first_published_at)
     VALUES ($1, $2, $3, 'published', 123456, now(), now()) RETURNING id`,
    [fixture.workspaceId, fixture.repositoryId, `webhook-rollback-${randomUUID().slice(0, 8)}`]
  );
  const projectId = project.rows[0].id;
  const version = await a.query(
    `INSERT INTO project_content_versions
      (workspace_id, project_id, version_number, content, status, creator)
     VALUES ($1, $2, 1, '{"title":"Rollback fixture"}'::jsonb, 'published', 'owner')
     RETURNING id`,
    [fixture.workspaceId, projectId]
  );
  const versionId = version.rows[0].id;
  await a.query("UPDATE projects SET current_published_version_id = $1 WHERE id = $2", [versionId, projectId]);

  const failedDeliveryId = randomUUID();
  await a.query("BEGIN");
  try {
    await a.query(
      `INSERT INTO webhook_deliveries (workspace_id, github_delivery_id, event_name, action)
       VALUES ($1, $2, 'repository', 'privatized')`,
      [fixture.workspaceId, failedDeliveryId]
    );
    await a.query("UPDATE repositories SET visibility = 'private' WHERE id = $1", [fixture.repositoryId]);
    await a.query("SELECT unpublish_ineligible_project($1)", [projectId]);
    await a.query(
      `INSERT INTO background_jobs (workspace_id, job_type, payload, dedupe_key)
       VALUES ($1, 'not_a_real_job_type', '{}'::jsonb, $2)`,
      [fixture.workspaceId, `invalid-${randomUUID()}`]
    );
    throw new Error("Expected enqueue failure did not occur.");
  } catch (error) {
    await a.query("ROLLBACK");
    if (error.message === "Expected enqueue failure did not occur." || error.code !== "22P02") {
      throw error;
    }
  }

  const rollbackState = await b.query(
    `SELECT r.visibility, p.publication_status, p.current_published_version_id,
            (SELECT count(*)::int FROM webhook_deliveries WHERE github_delivery_id = $3) AS delivery_count
       FROM repositories r JOIN projects p ON p.repository_id = r.id
      WHERE r.id = $1 AND p.id = $2`,
    [fixture.repositoryId, projectId, failedDeliveryId]
  );
  assert.equal(rollbackState.rowCount, 1);
  assert.equal(rollbackState.rows[0].visibility, "public");
  assert.equal(rollbackState.rows[0].publication_status, "published");
  assert.equal(rollbackState.rows[0].current_published_version_id, versionId);
  assert.equal(rollbackState.rows[0].delivery_count, 0);
  check("a failed enqueue rolls back delivery persistence and privacy/publication mutations atomically");

  process.stdout.write(`\nWebhook database concurrency checks passed: ${passed.length}.\n`);
} finally {
  await a.query("ROLLBACK").catch(() => undefined);
  if (fixture.workspaceId) {
    await a.query("DELETE FROM background_jobs WHERE workspace_id = $1", [fixture.workspaceId]).catch(() => undefined);
    await a.query("DELETE FROM webhook_deliveries WHERE workspace_id = $1", [fixture.workspaceId]).catch(() => undefined);
    await a.query("UPDATE projects SET current_published_version_id = NULL WHERE workspace_id = $1", [fixture.workspaceId]).catch(() => undefined);
    await a.query("DELETE FROM project_content_versions WHERE workspace_id = $1", [fixture.workspaceId]).catch(() => undefined);
    await a.query("DELETE FROM projects WHERE workspace_id = $1", [fixture.workspaceId]).catch(() => undefined);
    await a.query("DELETE FROM repositories WHERE workspace_id = $1", [fixture.workspaceId]).catch(() => undefined);
    await a.query("DELETE FROM github_installations WHERE workspace_id = $1", [fixture.workspaceId]).catch(() => undefined);
    await a.query("DELETE FROM workspaces WHERE id = $1", [fixture.workspaceId]).catch(() => undefined);
  }
  a.release();
  b.release();
  await pool.end();
}
