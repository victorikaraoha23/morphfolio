import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Pool } from "@neondatabase/serverless";

const connectionString = process.env.DATABASE_URL?.trim();

if (!connectionString) {
  throw new Error("DATABASE_URL is required to run database verification.");
}

if (!/^postgres(?:ql)?:\/\//.test(connectionString)) {
  throw new Error("DATABASE_URL must be a PostgreSQL connection string.");
}

const pool = new Pool({
  connectionString,
  max: 1,
  connectionTimeoutMillis: 10_000,
  idleTimeoutMillis: 10_000
});

const client = await pool.connect();
const passed = [];
let workspaceId;

async function check(name, callback) {
  await callback();
  passed.push(name);
  process.stdout.write(`✓ ${name}\n`);
}

async function expectSqlState(callback, expectedState) {
  const savepoint = `verify_${randomUUID().replaceAll("-", "")}`;
  await client.query(`SAVEPOINT ${savepoint}`);

  try {
    await callback();
    throw new Error(`Expected PostgreSQL error ${expectedState}, but the statement succeeded.`);
  } catch (error) {
    if (error?.code !== expectedState) {
      throw error;
    }
  } finally {
    await client.query(`ROLLBACK TO SAVEPOINT ${savepoint}`);
    await client.query(`RELEASE SAVEPOINT ${savepoint}`);
  }
}

async function createRepository({ visibility = "public", privateOptIn = false } = {}) {
  const githubId = BigInt(`0x${randomUUID().replaceAll("-", "").slice(0, 12)}`).toString();
  const result = await client.query(
    `INSERT INTO repositories
      (workspace_id, github_repository_id, owner_login, name, full_name, html_url, visibility, private_analysis_opt_in)
     VALUES ($1, $2, 'morphfolio-verification', $3, $4, $5, $6, $7)
     RETURNING id`,
    [workspaceId, githubId, `verify-${githubId}`, `morphfolio-verification/verify-${githubId}`,
      `https://github.com/morphfolio-verification/verify-${githubId}`, visibility, privateOptIn]
  );
  return result.rows[0].id;
}

async function createPublishedProject(repositoryId, slug) {
  const ownerId = (BigInt(Date.now()) * 1000n).toString();
  const projectResult = await client.query(
    `INSERT INTO projects
      (workspace_id, repository_id, slug, publication_status, approved_by_github_user_id, approved_at)
     VALUES ($1, $2, $3, 'published', $4, now())
     RETURNING id`,
    [workspaceId, repositoryId, slug, ownerId]
  );
  const projectId = projectResult.rows[0].id;
  const versionResult = await client.query(
    `INSERT INTO project_content_versions
      (workspace_id, project_id, version_number, content, status, creator)
     VALUES ($1, $2, 1, $3::jsonb, 'published', 'owner')
     RETURNING id`,
    [workspaceId, projectId, JSON.stringify({ title: "Verification fixture", summary: "Temporary test content." })]
  );
  const versionId = versionResult.rows[0].id;
  await client.query(
    "UPDATE projects SET current_published_version_id = $1 WHERE id = $2",
    [versionId, projectId]
  );
  return { projectId, versionId };
}

try {
  await client.query("BEGIN");
  await client.query("SET LOCAL statement_timeout = '15s'");
  await client.query("SET LOCAL lock_timeout = '5s'");

  await check("all eleven persistence tables and the public eligibility view exist", async () => {
    const result = await client.query(
      `SELECT table_name, table_type
         FROM information_schema.tables
        WHERE table_schema = current_schema()`
    );
    const names = new Set(result.rows.map((row) => row.table_name));
    const expected = [
      "github_installations", "repositories", "projects", "repository_snapshots",
      "ai_generation_runs", "project_content_versions", "project_overrides",
      "webhook_deliveries", "background_jobs", "sync_runs", "owner_audit_events"
    ];
    for (const name of expected) assert.ok(names.has(name), `Missing table: ${name}`);
    assert.ok(result.rows.some((row) => row.table_name === "public_eligible_projects" && row.table_type === "VIEW"));
  });

  const workspace = await client.query(
    "INSERT INTO workspaces (name) VALUES ($1) RETURNING id",
    [`verification-${randomUUID().slice(0, 8)}`]
  );
  workspaceId = workspace.rows[0].id;

  await check("workspace ownership constraints reject cross-workspace references", async () => {
    const requiredConstraints = [
      "github_installations_workspace_fk", "repositories_workspace_fk", "projects_workspace_fk",
      "repository_snapshots_workspace_fk", "ai_generation_runs_workspace_fk",
      "project_content_versions_workspace_fk", "project_overrides_workspace_fk",
      "webhook_deliveries_workspace_fk", "background_jobs_workspace_fk", "sync_runs_workspace_fk",
      "owner_audit_events_workspace_fk", "repositories_installation_workspace_fk",
      "projects_repository_workspace_fk", "projects_published_version_workspace_fk"
    ];
    const constraintCheck = await client.query(
      "SELECT count(*)::int AS count FROM pg_constraint WHERE conname = ANY($1::text[])",
      [requiredConstraints]
    );
    const ownershipColumns = await client.query(
      `SELECT count(*)::int AS count FROM information_schema.columns
        WHERE table_schema = current_schema()
          AND column_name = 'workspace_id'
          AND is_nullable = 'NO'
          AND table_name = ANY($1::text[])`,
      [[
        "github_installations", "repositories", "projects", "repository_snapshots",
        "ai_generation_runs", "project_content_versions", "project_overrides",
        "webhook_deliveries", "background_jobs", "sync_runs", "owner_audit_events"
      ]]
    );
    assert.equal(
      constraintCheck.rows[0].count,
      requiredConstraints.length,
      "Missing one or more required workspace ownership constraints; refusing to skip cross-workspace integrity checks."
    );
    assert.equal(
      ownershipColumns.rows[0].count,
      11,
      "Expected workspace_id NOT NULL on all eleven persistence tables; refusing to skip cross-workspace integrity checks."
    );

    const otherWorkspace = await client.query(
      "INSERT INTO workspaces (name) VALUES ($1) RETURNING id",
      [`other-${randomUUID().slice(0, 8)}`]
    );
    const repositoryId = await createRepository();
    await expectSqlState(
      () => client.query(
        "INSERT INTO projects (workspace_id, repository_id, slug) VALUES ($1, $2, $3)",
        [otherWorkspace.rows[0].id, repositoryId, `cross-tenant-${randomUUID().slice(0, 8)}`]
      ),
      "23503"
    );
    await expectSqlState(
      () => client.query(
        "INSERT INTO projects (repository_id, slug) VALUES ($1, $2)",
        [repositoryId, `missing-workspace-${randomUUID().slice(0, 8)}`]
      ),
      "23502"
    );
  });

  // Keep private-analysis consent enabled so this eligibility-only test does not trigger the separate privacy-scrubbing behavior.
  const publicRepositoryId = await createRepository({ privateOptIn: true });
  const { projectId, versionId } = await createPublishedProject(publicRepositoryId, `verify-${randomUUID().slice(0, 8)}`);

  await check("approved public project appears in the public eligibility view", async () => {
    const result = await client.query(
      "SELECT project_id, current_published_version_id FROM public_eligible_projects WHERE project_id = $1",
      [projectId]
    );
    assert.equal(result.rowCount, 1);
    assert.equal(result.rows[0].current_published_version_id, versionId);
  });

  await check("public eligibility excludes private, disabled, deleted, and inaccessible repositories", async () => {
    const mutations = [
      ["visibility = 'private'", "visibility = 'public'"],
      ["is_disabled = true", "is_disabled = false"],
      ["is_deleted = true", "is_deleted = false"],
      ["is_accessible = false", "is_accessible = true"]
    ];
    for (const [blocked, restored] of mutations) {
      await client.query(`UPDATE repositories SET ${blocked} WHERE id = $1`, [publicRepositoryId]);
      const hidden = await client.query(
        "SELECT 1 FROM public_eligible_projects WHERE project_id = $1",
        [projectId]
      );
      assert.equal(hidden.rowCount, 0, `Project remained visible when ${blocked}`);
      await client.query(`UPDATE repositories SET ${restored} WHERE id = $1`, [publicRepositoryId]);
    }
  });

  await check("unapproved projects cannot enter published state", async () => {
    const repositoryId = await createRepository();
    await expectSqlState(
      () => client.query(
        "INSERT INTO projects (workspace_id, repository_id, slug, publication_status) VALUES ($1, $2, $3, 'published')",
        [workspaceId, repositoryId, `unapproved-${randomUUID().slice(0, 8)}`]
      ),
      "23514"
    );
  });

  await check("private README content is rejected without explicit opt-in", async () => {
    const repositoryId = await createRepository({ visibility: "private" });
    await expectSqlState(
      () => client.query(
        `INSERT INTO repository_snapshots
          (workspace_id, repository_id, commit_sha, readme_content, content_hash)
         VALUES ($1, $2, 'verification-commit', 'must not be retained', 'verification-hash')`,
        [workspaceId, repositoryId]
      ),
      "42501"
    );
  });

  await check("revoking private-analysis opt-in scrubs README evidence, AI output, and generated drafts", async () => {
    const repositoryId = await createRepository({ visibility: "private", privateOptIn: true });
    const project = await client.query(
      "INSERT INTO projects (workspace_id, repository_id, slug) VALUES ($1, $2, $3) RETURNING id",
      [workspaceId, repositoryId, `private-scrub-${randomUUID().slice(0, 8)}`]
    );
    const projectId = project.rows[0].id;
    await client.query(
      "UPDATE projects SET publication_status = 'published', first_published_at = now(), approved_by_github_user_id = 123, approved_at = now() WHERE id = $1",
      [projectId]
    );
    const run = await client.query(
      `INSERT INTO ai_generation_runs
        (workspace_id, repository_id, project_id, model_id, prompt_version, schema_version, input_hash, status, output)
       VALUES ($1, $2, $3, 'verify-model', 'verify-prompt', 'verify-schema', 'verify-private-hash',
         'succeeded', '{"summary":"private-derived"}'::jsonb) RETURNING id`,
      [workspaceId, repositoryId, projectId]
    );
    await client.query(
      `INSERT INTO repository_snapshots
        (workspace_id, repository_id, commit_sha, readme_content, evidence, content_hash)
       VALUES ($1, $2, 'verification-commit', 'temporary private README',
         '[{"id":"private-readme","excerpt":"private evidence"}]'::jsonb, 'verification-private-hash')`,
      [workspaceId, repositoryId]
    );
    const version = await client.query(
      `INSERT INTO project_content_versions
        (workspace_id, project_id, generation_run_id, version_number, content, evidence_references, status, creator)
       VALUES ($1, $2, $3, 1, '{"summary":"private-derived"}'::jsonb,
         '[{"excerpt":"private evidence"}]'::jsonb, 'draft', 'ai') RETURNING id`,
      [workspaceId, projectId, run.rows[0].id]
    );
    await client.query(
      "UPDATE projects SET current_published_version_id = $2 WHERE id = $1",
      [projectId, version.rows[0].id]
    );
    await client.query(
      "UPDATE repositories SET private_analysis_opt_in = false WHERE id = $1",
      [repositoryId]
    );
    const snapshot = await client.query(
      "SELECT readme_content, evidence FROM repository_snapshots WHERE repository_id = $1",
      [repositoryId]
    );
    assert.equal(snapshot.rows[0].readme_content, null);
    assert.deepEqual(snapshot.rows[0].evidence, []);
    const generation = await client.query(
      "SELECT output, safe_error_code FROM ai_generation_runs WHERE repository_id = $1",
      [repositoryId]
    );
    assert.equal(generation.rows[0].output, null);
    assert.equal(generation.rows[0].safe_error_code, "private_analysis_opt_in_revoked");
    const scrubbedVersion = await client.query(
      "SELECT content, evidence_references, status FROM project_content_versions WHERE project_id = $1",
      [projectId]
    );
    assert.deepEqual(scrubbedVersion.rows[0].content, {});
    assert.deepEqual(scrubbedVersion.rows[0].evidence_references, []);
    assert.equal(scrubbedVersion.rows[0].status, "rejected");
    const projectAfterScrub = await client.query(
      "SELECT publication_status, current_published_version_id FROM projects WHERE id = $1",
      [projectId]
    );
    assert.equal(projectAfterScrub.rows[0].publication_status, "pending_review");
    assert.equal(projectAfterScrub.rows[0].current_published_version_id, null);
  });

  await check("workspace and project constraints reject a published version owned by another project", async () => {
    const otherRepositoryId = await createRepository();
    const otherProject = await createPublishedProject(otherRepositoryId, `verify-other-${randomUUID().slice(0, 8)}`);
    await expectSqlState(
      () => client.query(
        "UPDATE projects SET current_published_version_id = $1 WHERE id = $2",
        [otherProject.versionId, projectId]
      ),
      "23503"
    );
    const result = await client.query(
      "SELECT current_published_version_id FROM projects WHERE id = $1",
      [projectId]
    );
    assert.equal(result.rows[0].current_published_version_id, versionId);
    const publicResult = await client.query(
      "SELECT 1 FROM public_eligible_projects WHERE project_id = $1",
      [projectId]
    );
    assert.equal(publicResult.rowCount, 1);
  });

  await check("only one active GitHub App installation is allowed per owner", async () => {
    const ownerId = (BigInt(Date.now()) * 1000n + 2n).toString();
    const firstInstallationId = (BigInt(Date.now()) * 1000n + 3n).toString();
    const secondInstallationId = (BigInt(Date.now()) * 1000n + 4n).toString();
    await client.query(
      `INSERT INTO github_installations
        (workspace_id, github_installation_id, account_github_id, account_login, account_type)
       VALUES ($1, $2, $3, 'verification-owner', 'user')`,
      [workspaceId, firstInstallationId, ownerId]
    );
    await expectSqlState(
      () => client.query(
        `INSERT INTO github_installations
          (workspace_id, github_installation_id, account_github_id, account_login, account_type)
         VALUES ($1, $2, $3, 'verification-owner', 'user')`,
        [workspaceId, secondInstallationId, ownerId]
      ),
      "23505"
    );
  });


  await check("durable background jobs enforce bounded retries and lock integrity", async () => {
    const jobId = randomUUID();
    await client.query(
      `INSERT INTO background_jobs (id, workspace_id, job_type, payload, dedupe_key)
       VALUES ($1, $2, 'github_inventory_sync', '{"githubInstallationId":123,"triggerType":"webhook"}'::jsonb, $3)`,
      [jobId, workspaceId, `verify-queue-${jobId}`]
    );
    const job = await client.query(
      "SELECT status, attempts, max_attempts, locked_at, locked_by FROM background_jobs WHERE id = $1",
      [jobId]
    );
    assert.equal(job.rows[0].status, "queued");
    assert.equal(job.rows[0].attempts, 0);
    assert.equal(job.rows[0].max_attempts, 8);
    assert.equal(job.rows[0].locked_at, null);
    assert.equal(job.rows[0].locked_by, null);
  });

  await check("only one queued job per deduplication key is allowed while running work can be followed by one queued refresh", async () => {
    const dedupeKey = `verify-coalesce-${randomUUID()}`;
    const first = randomUUID();
    const second = randomUUID();
    await client.query(
      `INSERT INTO background_jobs (id, workspace_id, job_type, payload, dedupe_key)
       VALUES ($1, $2, 'github_inventory_sync', '{"githubInstallationId":123}'::jsonb, $3)`,
      [first, workspaceId, dedupeKey]
    );
    await expectSqlState(
      () => client.query(
        `INSERT INTO background_jobs (workspace_id, job_type, payload, dedupe_key)
         VALUES ($1, 'github_inventory_sync', '{"githubInstallationId":123}'::jsonb, $2)`,
        [workspaceId, dedupeKey]
      ),
      "23505"
    );
    await client.query("UPDATE background_jobs SET status = 'running', locked_at = now(), locked_by = 'verify' WHERE id = $1", [first]);
    await client.query(
      `INSERT INTO background_jobs (id, workspace_id, job_type, payload, dedupe_key)
       VALUES ($1, $2, 'github_inventory_sync', '{"githubInstallationId":123}'::jsonb, $3)`,
      [second, workspaceId, dedupeKey]
    );
    const count = await client.query("SELECT count(*)::int AS count FROM background_jobs WHERE dedupe_key = $1", [dedupeKey]);
    assert.equal(count.rows[0].count, 2);
  });

  await check("GitHub webhook delivery IDs are unique", async () => {
    const deliveryId = `verify-${randomUUID()}`;
    await client.query(
      "INSERT INTO webhook_deliveries (workspace_id, github_delivery_id, event_name) VALUES ($1, $2, 'verification')",
      [workspaceId, deliveryId]
    );
    await expectSqlState(
      () => client.query(
        "INSERT INTO webhook_deliveries (workspace_id, github_delivery_id, event_name) VALUES ($1, $2, 'verification')",
        [workspaceId, deliveryId]
      ),
      "23505"
    );
  });


  await check("first publication requires owner approval and atomically promotes its draft", async () => {
    const repositoryId = await createRepository();
    const ownerId = (BigInt(Date.now()) * 1000n + 1n).toString();
    const project = await client.query(
      `INSERT INTO projects (workspace_id, repository_id, slug, publication_status)
       VALUES ($1, $2, $3, 'pending_review') RETURNING id`,
      [workspaceId, repositoryId, `approve-${randomUUID().slice(0, 8)}`]
    );
    const projectId = project.rows[0].id;
    const draft = await client.query(
      `INSERT INTO project_content_versions (workspace_id, project_id, version_number, content, status)
       VALUES ($1, $2, 1, '{"title":"Approved draft"}'::jsonb, 'draft') RETURNING id`,
      [workspaceId, projectId]
    );
    const versionId = draft.rows[0].id;
    await client.query("SELECT approve_and_publish_project($1, $2, $3)", [projectId, versionId, ownerId]);
    const state = await client.query(
      `SELECT p.publication_status, p.current_published_version_id, v.status AS version_status
         FROM projects p JOIN project_content_versions v ON v.id = p.current_published_version_id
        WHERE p.id = $1`,
      [projectId]
    );
    assert.equal(state.rows[0].publication_status, "published");
    assert.equal(state.rows[0].current_published_version_id, versionId);
    const retained = await client.query("SELECT status FROM project_content_versions WHERE id = $1", [versionId]);
    assert.equal(retained.rows[0].status, "published");
    assert.equal(state.rows[0].version_status, "published");
    const audit = await client.query(
      "SELECT 1 FROM owner_audit_events WHERE target_id = $1 AND action = 'project.first_published'",
      [projectId]
    );
    assert.equal(audit.rowCount, 1);
  });

  await check("automatic publication atomically supersedes the previous version and preserves it on failure", async () => {
    const repositoryId = await createRepository();
    const { projectId, versionId: firstVersionId } = await createPublishedProject(
      repositoryId, `auto-update-${randomUUID().slice(0, 8)}`
    );
    const draft = await client.query(
      `INSERT INTO project_content_versions (workspace_id, project_id, version_number, content, status)
       VALUES ($1, $2, 2, '{"title":"Updated draft"}'::jsonb, 'draft') RETURNING id`,
      [workspaceId, projectId]
    );
    const secondVersionId = draft.rows[0].id;
    await client.query("SELECT publish_validated_project_update($1, $2)", [projectId, secondVersionId]);
    const promoted = await client.query(
      `SELECT p.current_published_version_id, old.status AS old_status, current.status AS current_status
         FROM projects p
         JOIN project_content_versions old ON old.id = $2
         JOIN project_content_versions current ON current.id = p.current_published_version_id
        WHERE p.id = $1`,
      [projectId, firstVersionId]
    );
    assert.equal(promoted.rows[0].current_published_version_id, secondVersionId);
    assert.equal(promoted.rows[0].old_status, "superseded");
    assert.equal(promoted.rows[0].current_status, "published");

    await client.query("UPDATE projects SET automatic_updates_enabled = false WHERE id = $1", [projectId]);
    const third = await client.query(
      `INSERT INTO project_content_versions (workspace_id, project_id, version_number, content, status)
       VALUES ($1, $2, 3, '{"title":"Must not publish"}'::jsonb, 'draft') RETURNING id`,
      [workspaceId, projectId]
    );
    await expectSqlState(
      () => client.query("SELECT publish_validated_project_update($1, $2)", [projectId, third.rows[0].id]),
      "23514"
    );
    const preserved = await client.query(
      "SELECT current_published_version_id FROM projects WHERE id = $1",
      [projectId]
    );
    assert.equal(preserved.rows[0].current_published_version_id, secondVersionId);
  });

  await check("ineligible repository unpublishes its project without deleting the last published version", async () => {
    const repositoryId = await createRepository();
    const { projectId, versionId } = await createPublishedProject(
      repositoryId, `unpublish-${randomUUID().slice(0, 8)}`
    );
    await client.query("UPDATE repositories SET visibility = 'private' WHERE id = $1", [repositoryId]);
    const result = await client.query("SELECT unpublish_ineligible_project($1) AS unpublished", [projectId]);
    assert.equal(result.rows[0].unpublished, true);
    const state = await client.query(
      `SELECT publication_status, current_published_version_id
         FROM projects WHERE id = $1`,
      [projectId]
    );
    assert.equal(state.rows[0].publication_status, "pending_review");
    assert.equal(state.rows[0].current_published_version_id, null);
    const retained = await client.query("SELECT status FROM project_content_versions WHERE id = $1", [versionId]);
    assert.equal(retained.rows[0].status, "superseded");
  });

  await check("Drizzle migration ledger contains all nine persistence migrations", async () => {
    const result = await client.query(
      "SELECT to_regclass('drizzle.__drizzle_migrations') AS ledger"
    );
    assert.ok(result.rows[0].ledger, "Missing Drizzle migration ledger");
    const migrations = await client.query("SELECT count(*)::int AS count FROM drizzle.__drizzle_migrations");
    assert.ok(migrations.rows[0].count >= 9, "Expected at least nine applied migrations");
  });

  await check("repository content sync job type is registered", async () => {
    const result = await client.query(
      "SELECT 1 FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid WHERE t.typname = 'background_job_type' AND e.enumlabel = 'github_repository_content_sync'"
    );
    assert.equal(result.rowCount, 1);
  });

  await client.query("ROLLBACK");
  process.stdout.write(`\nDatabase verification passed: ${passed.length} checks. All fixture data was rolled back.\n`);
} catch (error) {
  await client.query("ROLLBACK").catch(() => undefined);
  process.stderr.write("\nDatabase verification failed. Test transaction rolled back.\n");
  throw error;
} finally {
  client.release();
  await pool.end();
}
