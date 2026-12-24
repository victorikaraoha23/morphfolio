import { createHash, randomBytes, randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { Pool } from "pg";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL is required.");
if (process.env.NODE_ENV === "production") throw new Error("Refusing to seed an E2E fixture in production.");
const parsedUrl = new URL(databaseUrl);
if (!["localhost", "127.0.0.1", "::1"].includes(parsedUrl.hostname) || parsedUrl.pathname !== "/morphfolio_test") {
  throw new Error("E2E fixture seeding is restricted to local morphfolio_test PostgreSQL.");
}

const owner = {
  githubUserId: "900000001",
  login: "e2e-owner",
  email: "e2e-owner@example.test"
};
const token = randomBytes(32).toString("base64url");
const tokenHash = createHash("sha256").update(token, "utf8").digest("hex");
const revokedToken = randomBytes(32).toString("base64url");
const revokedTokenHash = createHash("sha256").update(revokedToken, "utf8").digest("hex");
const expiredToken = randomBytes(32).toString("base64url");
const expiredTokenHash = createHash("sha256").update(expiredToken, "utf8").digest("hex");
const workspaceId = randomUUID();
const userId = randomUUID();
const installationId = randomUUID();
const repositoryId = randomUUID();
const foreignWorkspaceId = randomUUID();
const foreignUserId = randomUUID();
const foreignInstallationId = randomUUID();
const foreignRepositoryId = randomUUID();
const now = new Date();
const pool = new Pool({ connectionString: databaseUrl, max: 1 });

try {
  await pool.query("BEGIN");
  await pool.query(
    `INSERT INTO users (id, display_name, status) VALUES ($1, $2, 'active')`,
    [userId, owner.login]
  );
  await pool.query(
    `INSERT INTO auth_accounts (user_id, provider, provider_account_id, provider_username, provider_email)
     VALUES ($1, 'github', $2, $3, $4)`,
    [userId, owner.githubUserId, owner.login, owner.email]
  );
  await pool.query(`INSERT INTO workspaces (id, name, type) VALUES ($1, 'E2E personal workspace', 'personal')`, [workspaceId]);
  await pool.query(
    `INSERT INTO workspace_memberships (workspace_id, user_id, role) VALUES ($1, $2, 'owner')`,
    [workspaceId, userId]
  );
  await pool.query(`INSERT INTO portfolios (workspace_id, name, status) VALUES ($1, 'E2E Portfolio', 'draft')`, [workspaceId]);
  await pool.query(
    `INSERT INTO sessions (user_id, token_hash, expires_at, last_seen_at)
     VALUES ($1, $2, $3, $4)`,
    [userId, tokenHash, new Date(now.getTime() + 60 * 60 * 1000), now]
  );
  await pool.query(
    `INSERT INTO sessions (user_id, token_hash, expires_at, last_seen_at, revoked_at, created_at)
     VALUES ($1, $2, $3, $4, $4, $4)`,
    [userId, revokedTokenHash, new Date(now.getTime() + 60 * 60 * 1000), now]
  );
  await pool.query(
    `INSERT INTO sessions (user_id, token_hash, expires_at, last_seen_at, created_at)
     VALUES ($1, $2, $3, $4, $5)`,
    [userId, expiredTokenHash, new Date(now.getTime() - 60 * 60 * 1000), now, new Date(now.getTime() - 2 * 60 * 60 * 1000)]
  );
  await pool.query(
    `INSERT INTO github_installations
       (id, workspace_id, github_installation_id, account_github_id, account_login, account_type, permissions)
     VALUES ($1, $2, 990000001, $3, $4, 'user', $5::jsonb)`,
    [installationId, workspaceId, owner.githubUserId, owner.login, JSON.stringify({ metadata: "read", contents: "read" })]
  );
  await pool.query(
    `INSERT INTO repositories
       (id, workspace_id, github_repository_id, installation_id, owner_login, name, full_name, html_url,
        default_branch, description, visibility, sync_status)
     VALUES ($1, $2, 990000002, $3, $4, 'sample-project', $5, $6, 'main', 'Isolated E2E repository', 'public', 'succeeded')`,
    [repositoryId, workspaceId, installationId, owner.login, `${owner.login}/sample-project`, `https://github.com/${owner.login}/sample-project`]
  );

  // A second tenant proves owner inventory queries do not leak other workspaces' repositories.
  await pool.query(`INSERT INTO users (id, display_name, status) VALUES ($1, 'foreign-owner', 'active')`, [foreignUserId]);
  await pool.query(`INSERT INTO auth_accounts (user_id, provider, provider_account_id, provider_username, provider_email)
    VALUES ($1, 'github', '900000003', 'foreign-owner', 'foreign-owner@example.test')`, [foreignUserId]);
  await pool.query(`INSERT INTO workspaces (id, name, type) VALUES ($1, 'Foreign workspace', 'personal')`, [foreignWorkspaceId]);
  await pool.query(`INSERT INTO workspace_memberships (workspace_id, user_id, role) VALUES ($1, $2, 'owner')`, [foreignWorkspaceId, foreignUserId]);
  await pool.query(
    `INSERT INTO github_installations
       (id, workspace_id, github_installation_id, account_github_id, account_login, account_type, permissions)
     VALUES ($1, $2, 990000003, 900000003, 'foreign-owner', 'user', '{"metadata":"read","contents":"read"}'::jsonb)`,
    [foreignInstallationId, foreignWorkspaceId]
  );
  await pool.query(
    `INSERT INTO repositories
       (id, workspace_id, github_repository_id, installation_id, owner_login, name, full_name, html_url,
        default_branch, visibility, sync_status)
     VALUES ($1, $2, 990000004, $3, 'foreign-owner', 'private-fixture', 'foreign-owner/private-fixture',
        'https://github.com/foreign-owner/private-fixture', 'main', 'private', 'succeeded')`,
    [foreignRepositoryId, foreignWorkspaceId, foreignInstallationId]
  );
  await pool.query("COMMIT");

  const sessionPath = resolve(process.env.MORPHFOLIO_E2E_SESSION_FILE ?? ".e2e/session.json");
  await mkdir(dirname(sessionPath), { recursive: true });
  await writeFile(sessionPath, JSON.stringify({ cookieName: "morphfolio_owner_session", token, revokedToken, expiredToken, owner, workspaceId }, null, 2), { mode: 0o600 });
  process.stdout.write("Seeded isolated owner, session, portfolio, GitHub installation, and tenant-isolation fixtures.\n");
} catch (error) {
  await pool.query("ROLLBACK").catch(() => undefined);
  throw error;
} finally {
  await pool.end();
}
