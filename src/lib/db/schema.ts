import {
  bigint,
  boolean,
  check,
  index,
  foreignKey,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  pgView,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { portfolios, workspaces } from "./saas-schema";

export const githubAccountType = pgEnum("github_account_type", ["user", "organization"]);
export const repositoryVisibility = pgEnum("repository_visibility", ["public", "private", "internal", "unknown"]);
export const repositorySyncStatus = pgEnum("repository_sync_status", ["pending", "syncing", "succeeded", "failed", "inaccessible"]);
export const projectPublicationStatus = pgEnum("project_publication_status", ["pending_review", "published", "excluded", "unpublished"]);
export const aiRunStatus = pgEnum("ai_run_status", ["queued", "running", "succeeded", "failed", "cancelled"]);
export const contentVersionStatus = pgEnum("content_version_status", ["draft", "published", "superseded", "rejected"]);
export const contentVersionCreator = pgEnum("content_version_creator", ["ai", "owner", "system"]);
export const webhookProcessingStatus = pgEnum("webhook_processing_status", ["received", "queued", "processed", "ignored", "failed"]);
export const syncTriggerType = pgEnum("sync_trigger_type", ["initial", "manual", "webhook", "reconciliation"]);
export const syncRunStatus = pgEnum("sync_run_status", ["queued", "running", "succeeded", "failed", "cancelled"]);
export const backgroundJobStatus = pgEnum("background_job_status", ["queued", "running", "succeeded", "failed"]);
export const backgroundJobType = pgEnum("background_job_type", ["github_inventory_sync", "github_installation_deleted", "github_repository_content_sync"]);

const createdAt = () => timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow();
const updatedAt = () => timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow();

export const ownerLoginChallenges = pgTable("owner_login_challenges", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull(),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true, mode: "date" }).notNull(),
  consumedAt: timestamp("consumed_at", { withTimezone: true, mode: "date" }),
  createdAt: createdAt(),
  requestIpHash: text("request_ip_hash")
}, (table) => [
  index("owner_login_challenges_email_created_idx").on(table.email, table.createdAt),
  index("owner_login_challenges_expiry_idx").on(table.expiresAt),
  check("owner_login_challenges_email_check", sql`length(${table.email}) BETWEEN 3 AND 320`),
  check("owner_login_challenges_expiry_check", sql`${table.expiresAt} > ${table.createdAt}`)
]);

export const githubInstallations = pgTable("github_installations", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id, { onDelete: "restrict" }),
  githubInstallationId: bigint("github_installation_id", { mode: "bigint" }).notNull().unique(),
  accountGithubId: bigint("account_github_id", { mode: "bigint" }).notNull(),
  accountLogin: text("account_login").notNull(),
  accountType: githubAccountType("account_type").notNull(),
  permissions: jsonb("permissions").$type<Record<string, unknown>>().notNull().default({}),
  suspendedAt: timestamp("suspended_at", { withTimezone: true, mode: "date" }),
  installedAt: timestamp("installed_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  uninstalledAt: timestamp("uninstalled_at", { withTimezone: true, mode: "date" }),
  createdAt: createdAt(),
  updatedAt: updatedAt()
}, (table) => [
  index("github_installations_workspace_idx").on(table.workspaceId),
  check("github_installations_lifecycle_check", sql`${table.uninstalledAt} IS NULL OR ${table.uninstalledAt} >= ${table.installedAt}`),
  unique("github_installations_id_workspace_unique").on(table.id, table.workspaceId),
  uniqueIndex("github_installations_one_active_owner_idx")
    .on(table.accountGithubId)
    .where(sql`${table.uninstalledAt} IS NULL`)
]);

export const repositories = pgTable("repositories", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id, { onDelete: "restrict" }),
  githubRepositoryId: bigint("github_repository_id", { mode: "bigint" }).notNull().unique(),
  installationId: uuid("installation_id").references(() => githubInstallations.id, { onDelete: "set null" }),
  ownerLogin: text("owner_login").notNull(),
  name: text("name").notNull(),
  fullName: text("full_name").notNull(),
  htmlUrl: text("html_url").notNull(),
  defaultBranch: text("default_branch"),
  description: text("description"),
  homepage: text("homepage"),
  visibility: repositoryVisibility("visibility").notNull().default("unknown"),
  isArchived: boolean("is_archived").notNull().default(false),
  isFork: boolean("is_fork").notNull().default(false),
  isDisabled: boolean("is_disabled").notNull().default(false),
  isDeleted: boolean("is_deleted").notNull().default(false),
  isAccessible: boolean("is_accessible").notNull().default(true),
  privateAnalysisOptIn: boolean("private_analysis_opt_in").notNull().default(false),
  analysisEnabled: boolean("analysis_enabled").notNull().default(true),
  ownerExcluded: boolean("owner_excluded").notNull().default(false),
  lastObservedCommitSha: text("last_observed_commit_sha"),
  lastReadmePath: text("last_readme_path"),
  lastReadmeSha: text("last_readme_sha"),
  metadataHash: text("metadata_hash"),
  lastSyncedAt: timestamp("last_synced_at", { withTimezone: true, mode: "date" }),
  syncStatus: repositorySyncStatus("sync_status").notNull().default("pending"),
  safeErrorCode: text("safe_error_code"),
  discoveredAt: timestamp("discovered_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  createdAt: createdAt(),
  updatedAt: updatedAt()
}, (table) => [
  index("repositories_workspace_idx").on(table.workspaceId),
  unique("repositories_id_workspace_unique").on(table.id, table.workspaceId),
  unique("repositories_github_id_workspace_unique").on(table.githubRepositoryId, table.workspaceId),
  foreignKey({ name: "repositories_installation_workspace_fk", columns: [table.installationId, table.workspaceId], foreignColumns: [githubInstallations.id, githubInstallations.workspaceId] }),
  index("repositories_installation_idx").on(table.installationId),
  index("repositories_visibility_lifecycle_idx").on(table.visibility, table.isDeleted, table.isDisabled, table.isAccessible),
  index("repositories_sync_status_idx").on(table.syncStatus, table.updatedAt),
  index("repositories_owner_excluded_idx").on(table.ownerExcluded),
  check("repositories_full_name_nonempty", sql`length(trim(${table.fullName})) > 0`),
  check("repositories_private_analysis_check", sql`${table.visibility} = 'public' OR ${table.privateAnalysisOptIn} = false OR ${table.visibility} IN ('private', 'internal')`)
]);

export const projects = pgTable("projects", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id, { onDelete: "restrict" }),
  repositoryId: uuid("repository_id").notNull().references(() => repositories.id, { onDelete: "restrict" }).unique(),
  slug: text("slug").notNull().unique(),
  publicationStatus: projectPublicationStatus("publication_status").notNull().default("pending_review"),
  automaticUpdatesEnabled: boolean("automatic_updates_enabled").notNull().default(true),
  featured: boolean("featured").notNull().default(false),
  sortOrder: integer("sort_order"),
  // The FK to project_content_versions is created in the SQL migration because it is circular.
  currentPublishedVersionId: uuid("current_published_version_id"),
  firstPublishedAt: timestamp("first_published_at", { withTimezone: true, mode: "date" }),
  unpublishedAt: timestamp("unpublished_at", { withTimezone: true, mode: "date" }),
  approvedByGithubUserId: bigint("approved_by_github_user_id", { mode: "bigint" }),
  approvedAt: timestamp("approved_at", { withTimezone: true, mode: "date" }),
  createdAt: createdAt(),
  updatedAt: updatedAt()
}, (table) => [
  index("projects_workspace_idx").on(table.workspaceId),
  unique("projects_id_repository_workspace_unique").on(table.id, table.repositoryId, table.workspaceId),
  unique("projects_id_workspace_unique").on(table.id, table.workspaceId),
  foreignKey({ name: "projects_repository_workspace_fk", columns: [table.repositoryId, table.workspaceId], foreignColumns: [repositories.id, repositories.workspaceId] }),
  index("projects_publication_slug_idx").on(table.publicationStatus, table.slug),
  index("projects_featured_sort_idx").on(table.featured, table.sortOrder),
  check("projects_slug_format_check", sql`${table.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`),
  check("projects_approval_pair_check", sql`(${table.approvedByGithubUserId} IS NULL) = (${table.approvedAt} IS NULL)`),
  check("projects_published_requires_approval_check", sql`${table.publicationStatus} <> 'published' OR (${table.approvedByGithubUserId} IS NOT NULL AND ${table.approvedAt} IS NOT NULL)`)
]);

export const repositorySnapshots = pgTable("repository_snapshots", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id, { onDelete: "restrict" }),
  repositoryId: uuid("repository_id").notNull().references(() => repositories.id, { onDelete: "cascade" }),
  commitSha: text("commit_sha").notNull(),
  readmePath: text("readme_path"),
  readmeSha: text("readme_sha"),
  readmeContent: text("readme_content"),
  metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
  evidence: jsonb("evidence").$type<Array<Record<string, unknown>>>().notNull().default([]),
  contentHash: text("content_hash").notNull(),
  capturedAt: timestamp("captured_at", { withTimezone: true, mode: "date" }).notNull().defaultNow()
}, (table) => [
  index("repository_snapshots_workspace_idx").on(table.workspaceId),
  unique("repository_snapshots_id_repository_workspace_unique").on(table.id, table.repositoryId, table.workspaceId),
  foreignKey({ name: "repository_snapshots_repository_workspace_fk", columns: [table.repositoryId, table.workspaceId], foreignColumns: [repositories.id, repositories.workspaceId] }),
  index("repository_snapshots_repository_captured_idx").on(table.repositoryId, table.capturedAt),
  index("repository_snapshots_content_hash_idx").on(table.repositoryId, table.contentHash),
  check("repository_snapshots_private_content_check", sql`${table.readmeContent} IS NULL OR length(${table.readmeContent}) <= 200000`)
]);

export const aiGenerationRuns = pgTable("ai_generation_runs", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id, { onDelete: "restrict" }),
  repositoryId: uuid("repository_id").notNull().references(() => repositories.id, { onDelete: "restrict" }),
  projectId: uuid("project_id").references(() => projects.id, { onDelete: "set null" }),
  snapshotId: uuid("snapshot_id").references(() => repositorySnapshots.id, { onDelete: "set null" }),
  modelId: text("model_id").notNull(),
  promptVersion: text("prompt_version").notNull(),
  schemaVersion: text("schema_version").notNull(),
  status: aiRunStatus("status").notNull().default("queued"),
  inputHash: text("input_hash").notNull(),
  output: jsonb("output").$type<Record<string, unknown> | null>(),
  usage: jsonb("usage").$type<Record<string, unknown> | null>(),
  latencyMs: integer("latency_ms"),
  safeErrorCode: text("safe_error_code"),
  startedAt: timestamp("started_at", { withTimezone: true, mode: "date" }),
  completedAt: timestamp("completed_at", { withTimezone: true, mode: "date" }),
  createdAt: createdAt()
}, (table) => [
  index("ai_generation_runs_workspace_idx").on(table.workspaceId),
  unique("ai_generation_runs_id_project_workspace_unique").on(table.id, table.projectId, table.workspaceId),
  foreignKey({ name: "ai_generation_runs_repository_workspace_fk", columns: [table.repositoryId, table.workspaceId], foreignColumns: [repositories.id, repositories.workspaceId] }),
  foreignKey({ name: "ai_generation_runs_project_repository_workspace_fk", columns: [table.projectId, table.repositoryId, table.workspaceId], foreignColumns: [projects.id, projects.repositoryId, projects.workspaceId] }),
  foreignKey({ name: "ai_generation_runs_snapshot_repository_workspace_fk", columns: [table.snapshotId, table.repositoryId, table.workspaceId], foreignColumns: [repositorySnapshots.id, repositorySnapshots.repositoryId, repositorySnapshots.workspaceId] }),
  index("ai_generation_runs_repository_created_idx").on(table.repositoryId, table.createdAt),
  index("ai_generation_runs_status_created_idx").on(table.status, table.createdAt),
  check("ai_generation_runs_latency_check", sql`${table.latencyMs} IS NULL OR ${table.latencyMs} >= 0`),
  check("ai_generation_runs_completion_check", sql`${table.completedAt} IS NULL OR ${table.startedAt} IS NULL OR ${table.completedAt} >= ${table.startedAt}`)
]);

export const projectContentVersions = pgTable("project_content_versions", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id, { onDelete: "restrict" }),
  projectId: uuid("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  generationRunId: uuid("generation_run_id").references(() => aiGenerationRuns.id, { onDelete: "set null" }),
  versionNumber: integer("version_number").notNull(),
  content: jsonb("content").$type<Record<string, unknown>>().notNull(),
  evidenceReferences: jsonb("evidence_references").$type<Array<Record<string, unknown>>>().notNull().default([]),
  sourceCommitSha: text("source_commit_sha"),
  sourceReadmeSha: text("source_readme_sha"),
  status: contentVersionStatus("status").notNull().default("draft"),
  creator: contentVersionCreator("creator").notNull().default("ai"),
  createdAt: createdAt()
}, (table) => [
  index("project_content_versions_workspace_idx").on(table.workspaceId),
  unique("project_content_versions_id_project_workspace_unique").on(table.id, table.projectId, table.workspaceId),
  foreignKey({ name: "project_content_versions_project_workspace_fk", columns: [table.projectId, table.workspaceId], foreignColumns: [projects.id, projects.workspaceId] }),
  foreignKey({ name: "project_content_versions_generation_project_workspace_fk", columns: [table.generationRunId, table.projectId, table.workspaceId], foreignColumns: [aiGenerationRuns.id, aiGenerationRuns.projectId, aiGenerationRuns.workspaceId] }),
  index("project_content_versions_project_created_idx").on(table.projectId, table.createdAt),
  index("project_content_versions_status_idx").on(table.status),
  unique("project_content_versions_unique").on(table.projectId, table.versionNumber)
]);

export const projectOverrides = pgTable("project_overrides", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id, { onDelete: "restrict" }),
  projectId: uuid("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  fieldPath: text("field_path").notNull(),
  value: jsonb("value").$type<unknown>().notNull(),
  ownerGithubUserId: bigint("owner_github_user_id", { mode: "bigint" }).notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt()
}, (table) => [
  index("project_overrides_workspace_idx").on(table.workspaceId),
  foreignKey({ name: "project_overrides_project_workspace_fk", columns: [table.projectId, table.workspaceId], foreignColumns: [projects.id, projects.workspaceId] }),
  unique("project_overrides_unique_field").on(table.projectId, table.fieldPath),
  check("project_overrides_field_path_check", sql`${table.fieldPath} ~ '^[a-zA-Z][a-zA-Z0-9_.-]{0,119}$'`)
]);

export const webhookDeliveries = pgTable("webhook_deliveries", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id, { onDelete: "restrict" }),
  githubDeliveryId: text("github_delivery_id").notNull().unique(),
  eventName: text("event_name").notNull(),
  action: text("action"),
  githubRepositoryId: bigint("github_repository_id", { mode: "bigint" }),
  processingStatus: webhookProcessingStatus("processing_status").notNull().default("received"),
  receivedAt: timestamp("received_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  processedAt: timestamp("processed_at", { withTimezone: true, mode: "date" }),
  safeErrorCode: text("safe_error_code")
}, (table) => [
  index("webhook_deliveries_workspace_idx").on(table.workspaceId),
  unique("webhook_deliveries_id_workspace_unique").on(table.id, table.workspaceId),
  index("webhook_deliveries_status_received_idx").on(table.processingStatus, table.receivedAt)
]);

export const backgroundJobs = pgTable("background_jobs", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id, { onDelete: "restrict" }),
  jobType: backgroundJobType("job_type").notNull(),
  status: backgroundJobStatus("status").notNull().default("queued"),
  payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
  dedupeKey: text("dedupe_key").notNull(),
  webhookDeliveryId: uuid("webhook_delivery_id").references(() => webhookDeliveries.id, { onDelete: "set null" }),
  attempts: integer("attempts").notNull().default(0),
  maxAttempts: integer("max_attempts").notNull().default(8),
  availableAt: timestamp("available_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  lockedAt: timestamp("locked_at", { withTimezone: true, mode: "date" }),
  lockedBy: text("locked_by"),
  lastErrorCode: text("last_error_code"),
  completedAt: timestamp("completed_at", { withTimezone: true, mode: "date" }),
  createdAt: createdAt(),
  updatedAt: updatedAt()
}, (table) => [
  index("background_jobs_workspace_idx").on(table.workspaceId),
  foreignKey({ name: "background_jobs_webhook_workspace_fk", columns: [table.webhookDeliveryId, table.workspaceId], foreignColumns: [webhookDeliveries.id, webhookDeliveries.workspaceId] }),
  index("background_jobs_ready_idx").on(table.status, table.availableAt, table.createdAt),
  index("background_jobs_lease_idx").on(table.status, table.lockedAt),
  index("background_jobs_dedupe_status_idx").on(table.dedupeKey, table.status),
  uniqueIndex("background_jobs_one_queued_dedupe_idx")
    .on(table.dedupeKey)
    .where(sql`${table.status} = 'queued'`),
  check("background_jobs_attempts_check", sql`${table.attempts} >= 0 AND ${table.maxAttempts} BETWEEN 1 AND 8 AND ${table.attempts} <= ${table.maxAttempts}`),
  check("background_jobs_lock_pair_check", sql`(${table.lockedAt} IS NULL) = (${table.lockedBy} IS NULL)`),
  check("background_jobs_completion_check", sql`${table.status} <> 'succeeded' OR ${table.completedAt} IS NOT NULL`)
]);

export const syncRuns = pgTable("sync_runs", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id, { onDelete: "restrict" }),
  installationId: uuid("installation_id").references(() => githubInstallations.id, { onDelete: "set null" }),
  repositoryId: uuid("repository_id").references(() => repositories.id, { onDelete: "set null" }),
  triggerType: syncTriggerType("trigger_type").notNull(),
  status: syncRunStatus("status").notNull().default("queued"),
  sourceRevision: text("source_revision"),
  retryCount: integer("retry_count").notNull().default(0),
  safeErrorCode: text("safe_error_code"),
  startedAt: timestamp("started_at", { withTimezone: true, mode: "date" }),
  completedAt: timestamp("completed_at", { withTimezone: true, mode: "date" }),
  createdAt: createdAt()
}, (table) => [
  index("sync_runs_workspace_idx").on(table.workspaceId),
  foreignKey({ name: "sync_runs_installation_workspace_fk", columns: [table.installationId, table.workspaceId], foreignColumns: [githubInstallations.id, githubInstallations.workspaceId] }),
  foreignKey({ name: "sync_runs_repository_workspace_fk", columns: [table.repositoryId, table.workspaceId], foreignColumns: [repositories.id, repositories.workspaceId] }),
  index("sync_runs_status_created_idx").on(table.status, table.createdAt),
  index("sync_runs_repository_created_idx").on(table.repositoryId, table.createdAt),
  check("sync_runs_scope_check", sql`${table.installationId} IS NOT NULL OR ${table.repositoryId} IS NOT NULL`),
  check("sync_runs_retry_count_check", sql`${table.retryCount} >= 0`),
  check("sync_runs_completion_check", sql`${table.completedAt} IS NULL OR ${table.startedAt} IS NULL OR ${table.completedAt} >= ${table.startedAt}`)
]);

export const ownerAuditEvents = pgTable("owner_audit_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id, { onDelete: "restrict" }),
  actorGithubUserId: bigint("actor_github_user_id", { mode: "bigint" }).notNull(),
  action: text("action").notNull(),
  targetType: text("target_type").notNull(),
  targetId: text("target_id").notNull(),
  metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: createdAt()
}, (table) => [
  index("owner_audit_events_workspace_idx").on(table.workspaceId),
  index("owner_audit_events_target_created_idx").on(table.targetType, table.targetId, table.createdAt),
  index("owner_audit_events_created_idx").on(table.createdAt)
]);

export const aiUsageEvents = pgTable("ai_usage_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id, { onDelete: "restrict" }),
  repositoryId: uuid("repository_id").references(() => repositories.id, { onDelete: "set null" }),
  feature: text("feature").notNull(),
  inputHash: text("input_hash").notNull(),
  status: text("status").notNull().default("reserved"),
  safeErrorCode: text("safe_error_code"),
  createdAt: createdAt(),
  completedAt: timestamp("completed_at", { withTimezone: true, mode: "date" })
}, (table) => [
  index("ai_usage_events_workspace_created_idx").on(table.workspaceId, table.createdAt),
  index("ai_usage_events_repository_created_idx").on(table.repositoryId, table.createdAt),
  check("ai_usage_events_status_check", sql`${table.status} IN ('reserved', 'succeeded', 'failed')`),
  check("ai_usage_events_feature_check", sql`${table.feature} IN ('repository_profile', 'portfolio_profile')`)
]);

export const publicEligibleProjects = pgView("public_eligible_projects", {
  projectId: uuid("project_id"),
  slug: text("slug"),
  featured: boolean("featured"),
  sortOrder: integer("sort_order"),
  currentPublishedVersionId: uuid("current_published_version_id"),
  repositoryId: uuid("repository_id"),
  fullName: text("full_name"),
  htmlUrl: text("html_url")
}).existing();

export {
  authAccounts,
  portfolios,
  portfolioStatus,
  sessions,
  userAccountStatus,
  users,
  workspaceMembershipRole,
  workspaceMemberships,
  workspaceType
} from "./saas-schema";

export { workspaces };


/**
 * Durable, resumable AI portfolio generation. This queue is deliberately
 * separate from background_jobs: that queue's executor is GitHub-specific.
 */
export const portfolioGenerationJobStatus = pgEnum("portfolio_generation_job_status", [
  "queued", "running", "succeeded", "failed", "cancelled"
]);

export const portfolioGenerationJobs = pgTable("portfolio_generation_jobs", {
  id: uuid("id").primaryKey().defaultRandom(),
  portfolioId: uuid("portfolio_id").notNull(),
  workspaceId: uuid("workspace_id").notNull(),
  status: portfolioGenerationJobStatus("status").notNull().default("queued"),
  currentStage: text("current_stage").notNull().default("queued"),
  inputSnapshot: jsonb("input_snapshot").$type<Record<string, unknown>>().notNull(),
  conversation: jsonb("conversation").$type<Array<{ role: "user" | "assistant"; content: string }>>().notNull().default([]),
  checkpoint: jsonb("checkpoint").$type<Record<string, unknown>>().notNull().default({}),
  idempotencyKey: text("idempotency_key").notNull(),
  attempts: integer("attempts").notNull().default(0),
  maxAttempts: integer("max_attempts").notNull().default(3),
  workerExecutions: integer("worker_executions").notNull().default(0),
  availableAt: timestamp("available_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  lockedAt: timestamp("locked_at", { withTimezone: true, mode: "date" }),
  lockedBy: text("locked_by"),
  heartbeatAt: timestamp("heartbeat_at", { withTimezone: true, mode: "date" }),
  safeErrorCode: text("safe_error_code"),
  resultRevisionNumber: integer("result_revision_number"),
  startedAt: timestamp("started_at", { withTimezone: true, mode: "date" }),
  completedAt: timestamp("completed_at", { withTimezone: true, mode: "date" }),
  createdAt: createdAt(),
  updatedAt: updatedAt()
}, (table) => [
  foreignKey({
    name: "portfolio_generation_jobs_portfolio_workspace_fk",
    columns: [table.portfolioId, table.workspaceId],
    foreignColumns: [portfolios.id, portfolios.workspaceId]
  }),
  unique("portfolio_generation_jobs_id_scope_unique").on(table.id, table.workspaceId),
  unique("portfolio_generation_jobs_idempotency_unique").on(table.workspaceId, table.idempotencyKey),
  index("portfolio_generation_jobs_ready_idx").on(table.status, table.availableAt, table.createdAt),
  index("portfolio_generation_jobs_workspace_created_idx").on(table.workspaceId, table.createdAt),
  index("portfolio_generation_jobs_lease_idx").on(table.status, table.lockedAt),
  check("portfolio_generation_jobs_idempotency_check", sql`length(trim(${table.idempotencyKey})) BETWEEN 16 AND 160`),
  check("portfolio_generation_jobs_attempts_check", sql`${table.attempts} >= 0 AND ${table.maxAttempts} BETWEEN 1 AND 5 AND ${table.attempts} <= ${table.maxAttempts}`),
  check("portfolio_generation_jobs_worker_executions_check", sql`${table.workerExecutions} BETWEEN 0 AND 20`),
  check("portfolio_generation_jobs_lock_pair_check", sql`(${table.lockedAt} IS NULL) = (${table.lockedBy} IS NULL)`),
  check("portfolio_generation_jobs_input_size_check", sql`jsonb_typeof(${table.inputSnapshot}) = 'object' AND pg_column_size(${table.inputSnapshot}) <= 524288`),
  check("portfolio_generation_jobs_conversation_check", sql`jsonb_typeof(${table.conversation}) = 'array' AND jsonb_array_length(${table.conversation}) <= 10 AND pg_column_size(${table.conversation}) <= 65536`),
  check("portfolio_generation_jobs_checkpoint_check", sql`jsonb_typeof(${table.checkpoint}) = 'object' AND pg_column_size(${table.checkpoint}) <= 1048576`),
  check("portfolio_generation_jobs_revision_check", sql`${table.resultRevisionNumber} IS NULL OR ${table.resultRevisionNumber} >= 1`),
  check("portfolio_generation_jobs_completion_check", sql`${table.status} NOT IN ('succeeded', 'failed', 'cancelled') OR ${table.completedAt} IS NOT NULL`),
  check("portfolio_generation_jobs_success_check", sql`${table.status} <> 'succeeded' OR ${table.resultRevisionNumber} IS NOT NULL`)
]);
