import {
  bigint,
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid
} from "drizzle-orm/pg-core";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { portfolios, workspaceMemberships } from "./saas-schema";
import { projects } from "./schema";

const createdAt = () => timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow();
const updatedAt = () => timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow();

const portfolioScope = (name: string, portfolioId: AnyPgColumn, workspaceId: AnyPgColumn) =>
  foreignKey({
    name,
    columns: [portfolioId, workspaceId],
    foreignColumns: [portfolios.id, portfolios.workspaceId]
  });

export const portfolioProfiles = pgTable("portfolio_profiles", {
  id: uuid("id").primaryKey().defaultRandom(),
  portfolioId: uuid("portfolio_id").notNull(),
  workspaceId: uuid("workspace_id").notNull(),
  displayName: text("display_name").notNull(),
  headline: text("headline"),
  biography: text("biography"),
  location: text("location"),
  avatarUrl: text("avatar_url"),
  contactEmail: text("contact_email"),
  availability: text("availability"),
  createdAt: createdAt(),
  updatedAt: updatedAt()
}, (table) => [
  portfolioScope("portfolio_profiles_portfolio_workspace_fk", table.portfolioId, table.workspaceId),
  unique("portfolio_profiles_portfolio_unique").on(table.portfolioId, table.workspaceId),
  check("portfolio_profiles_name_check", sql`length(trim(${table.displayName})) BETWEEN 1 AND 120`),
  check("portfolio_profiles_headline_length_check", sql`${table.headline} IS NULL OR length(${table.headline}) <= 180`),
  check("portfolio_profiles_email_length_check", sql`${table.contactEmail} IS NULL OR length(${table.contactEmail}) <= 320`)
]);

export const portfolioProjects = pgTable("portfolio_projects", {
  id: uuid("id").primaryKey().defaultRandom(),
  portfolioId: uuid("portfolio_id").notNull(),
  workspaceId: uuid("workspace_id").notNull(),
  sourceProjectId: uuid("source_project_id"),
  title: text("title").notNull(),
  slug: text("slug").notNull(),
  summary: text("summary"),
  description: text("description"),
  category: text("category"),
  status: text("status").notNull().default("in_progress"),
  technologies: jsonb("technologies").$type<string[]>().notNull().default([]),
  imageUrl: text("image_url"),
  demoUrl: text("demo_url"),
  sourceUrl: text("source_url"),
  featured: boolean("featured").notNull().default(false),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt()
}, (table) => [
  portfolioScope("portfolio_projects_portfolio_workspace_fk", table.portfolioId, table.workspaceId),
  foreignKey({
    name: "portfolio_projects_source_workspace_fk",
    columns: [table.sourceProjectId, table.workspaceId],
    foreignColumns: [projects.id, projects.workspaceId]
  }),
  unique("portfolio_projects_id_workspace_unique").on(table.id, table.workspaceId),
  unique("portfolio_projects_slug_unique").on(table.portfolioId, table.slug),
  uniqueIndex("portfolio_projects_source_unique").on(table.sourceProjectId).where(sql`${table.sourceProjectId} IS NOT NULL`),
  index("portfolio_projects_portfolio_order_idx").on(table.portfolioId, table.featured, table.sortOrder),
  check("portfolio_projects_title_check", sql`length(trim(${table.title})) BETWEEN 1 AND 160`),
  check("portfolio_projects_slug_check", sql`${table.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`),
  check("portfolio_projects_status_check", sql`${table.status} IN ('in_progress', 'completed', 'experimental', 'archived')`),
  check("portfolio_projects_sort_order_check", sql`${table.sortOrder} >= 0`),
  check("portfolio_projects_technologies_check", sql`CASE WHEN jsonb_typeof(${table.technologies}) = 'array' THEN jsonb_array_length(${table.technologies}) <= 40 ELSE false END`)
]);

export const portfolioExperiences = pgTable("portfolio_experiences", {
  id: uuid("id").primaryKey().defaultRandom(),
  portfolioId: uuid("portfolio_id").notNull(),
  workspaceId: uuid("workspace_id").notNull(),
  organization: text("organization").notNull(),
  role: text("role").notNull(),
  description: text("description"),
  location: text("location"),
  startDate: date("start_date", { mode: "string" }),
  endDate: date("end_date", { mode: "string" }),
  isCurrent: boolean("is_current").notNull().default(false),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt()
}, (table) => [
  portfolioScope("portfolio_experiences_portfolio_workspace_fk", table.portfolioId, table.workspaceId),
  index("portfolio_experiences_portfolio_order_idx").on(table.portfolioId, table.sortOrder),
  check("portfolio_experiences_org_check", sql`length(trim(${table.organization})) BETWEEN 1 AND 160`),
  check("portfolio_experiences_role_check", sql`length(trim(${table.role})) BETWEEN 1 AND 160`),
  check("portfolio_experiences_dates_check", sql`${table.endDate} IS NULL OR ${table.startDate} IS NULL OR ${table.endDate} >= ${table.startDate}`),
  check("portfolio_experiences_current_check", sql`${table.isCurrent} = false OR ${table.endDate} IS NULL`),
  check("portfolio_experiences_sort_check", sql`${table.sortOrder} >= 0`)
]);

export const portfolioEducations = pgTable("portfolio_educations", {
  id: uuid("id").primaryKey().defaultRandom(),
  portfolioId: uuid("portfolio_id").notNull(),
  workspaceId: uuid("workspace_id").notNull(),
  institution: text("institution").notNull(),
  qualification: text("qualification").notNull(),
  fieldOfStudy: text("field_of_study"),
  description: text("description"),
  startDate: date("start_date", { mode: "string" }),
  endDate: date("end_date", { mode: "string" }),
  credentialUrl: text("credential_url"),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt()
}, (table) => [
  portfolioScope("portfolio_educations_portfolio_workspace_fk", table.portfolioId, table.workspaceId),
  index("portfolio_educations_portfolio_order_idx").on(table.portfolioId, table.sortOrder),
  check("portfolio_educations_institution_check", sql`length(trim(${table.institution})) BETWEEN 1 AND 180`),
  check("portfolio_educations_qualification_check", sql`length(trim(${table.qualification})) BETWEEN 1 AND 180`),
  check("portfolio_educations_dates_check", sql`${table.endDate} IS NULL OR ${table.startDate} IS NULL OR ${table.endDate} >= ${table.startDate}`),
  check("portfolio_educations_sort_check", sql`${table.sortOrder} >= 0`)
]);

export const portfolioSkills = pgTable("portfolio_skills", {
  id: uuid("id").primaryKey().defaultRandom(),
  portfolioId: uuid("portfolio_id").notNull(),
  workspaceId: uuid("workspace_id").notNull(),
  name: text("name").notNull(),
  category: text("category").notNull(),
  proficiency: text("proficiency").notNull().default("working_knowledge"),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt()
}, (table) => [
  portfolioScope("portfolio_skills_portfolio_workspace_fk", table.portfolioId, table.workspaceId),
  unique("portfolio_skills_name_category_unique").on(table.portfolioId, table.name, table.category),
  index("portfolio_skills_portfolio_order_idx").on(table.portfolioId, table.category, table.sortOrder),
  check("portfolio_skills_name_check", sql`length(trim(${table.name})) BETWEEN 1 AND 100`),
  check("portfolio_skills_category_check", sql`length(trim(${table.category})) BETWEEN 1 AND 80`),
  check("portfolio_skills_proficiency_check", sql`${table.proficiency} IN ('proficient', 'working_knowledge', 'currently_learning')`),
  check("portfolio_skills_sort_check", sql`${table.sortOrder} >= 0`)
]);

export const portfolioSocialLinks = pgTable("portfolio_social_links", {
  id: uuid("id").primaryKey().defaultRandom(),
  portfolioId: uuid("portfolio_id").notNull(),
  workspaceId: uuid("workspace_id").notNull(),
  platform: text("platform").notNull(),
  label: text("label"),
  url: text("url").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt()
}, (table) => [
  portfolioScope("portfolio_social_links_portfolio_workspace_fk", table.portfolioId, table.workspaceId),
  index("portfolio_social_links_portfolio_order_idx").on(table.portfolioId, table.sortOrder),
  check("portfolio_social_links_platform_check", sql`length(trim(${table.platform})) BETWEEN 1 AND 60`),
  check("portfolio_social_links_url_check", sql`length(trim(${table.url})) BETWEEN 8 AND 2048`),
  check("portfolio_social_links_sort_check", sql`${table.sortOrder} >= 0`)
]);

export const portfolioPages = pgTable("portfolio_pages", {
  id: uuid("id").primaryKey().defaultRandom(),
  portfolioId: uuid("portfolio_id").notNull(),
  workspaceId: uuid("workspace_id").notNull(),
  title: text("title").notNull(),
  slug: text("slug").notNull(),
  pageType: text("page_type").notNull().default("custom"),
  description: text("description"),
  isVisible: boolean("is_visible").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt()
}, (table) => [
  portfolioScope("portfolio_pages_portfolio_workspace_fk", table.portfolioId, table.workspaceId),
  unique("portfolio_pages_id_portfolio_workspace_unique").on(table.id, table.portfolioId, table.workspaceId),
  unique("portfolio_pages_slug_unique").on(table.portfolioId, table.slug),
  index("portfolio_pages_portfolio_order_idx").on(table.portfolioId, table.isVisible, table.sortOrder),
  check("portfolio_pages_title_check", sql`length(trim(${table.title})) BETWEEN 1 AND 120`),
  check("portfolio_pages_slug_check", sql`${table.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`),
  check("portfolio_pages_type_check", sql`${table.pageType} IN ('home', 'about', 'projects', 'resume', 'contact', 'custom')`),
  check("portfolio_pages_sort_check", sql`${table.sortOrder} >= 0`)
]);

export const portfolioSections = pgTable("portfolio_sections", {
  id: uuid("id").primaryKey().defaultRandom(),
  portfolioId: uuid("portfolio_id").notNull(),
  workspaceId: uuid("workspace_id").notNull(),
  pageId: uuid("page_id").notNull(),
  sectionKey: text("section_key").notNull(),
  sectionType: text("section_type").notNull(),
  config: jsonb("config").$type<Record<string, unknown>>().notNull().default({}),
  isVisible: boolean("is_visible").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt()
}, (table) => [
  portfolioScope("portfolio_sections_portfolio_workspace_fk", table.portfolioId, table.workspaceId),
  foreignKey({
    name: "portfolio_sections_page_scope_fk",
    columns: [table.pageId, table.portfolioId, table.workspaceId],
    foreignColumns: [portfolioPages.id, portfolioPages.portfolioId, portfolioPages.workspaceId]
  }),
  unique("portfolio_sections_key_unique").on(table.pageId, table.sectionKey),
  index("portfolio_sections_page_order_idx").on(table.pageId, table.isVisible, table.sortOrder),
  check("portfolio_sections_key_check", sql`${table.sectionKey} ~ '^[a-z][a-z0-9_-]{0,79}$'`),
  check("portfolio_sections_type_check", sql`${table.sectionType} IN ('hero', 'about', 'featured_projects', 'projects_grid', 'experience', 'education', 'skills', 'services', 'social_links', 'contact_cta', 'faq')`),
  check("portfolio_sections_config_check", sql`jsonb_typeof(${table.config}) = 'object' AND pg_column_size(${table.config}) <= 32768`),
  check("portfolio_sections_sort_check", sql`${table.sortOrder} >= 0`)
]);

export const portfolioRevisions = pgTable("portfolio_revisions", {
  id: uuid("id").primaryKey().defaultRandom(),
  portfolioId: uuid("portfolio_id").notNull(),
  workspaceId: uuid("workspace_id").notNull(),
  revisionNumber: integer("revision_number").notNull(),
  schemaVersion: integer("schema_version").notNull().default(1),
  snapshot: jsonb("snapshot").$type<Record<string, unknown>>().notNull(),
  contentHash: text("content_hash").notNull(),
  generationJobId: uuid("generation_job_id"),
  createdByUserId: uuid("created_by_user_id"),
  createdAt: createdAt()
}, (table) => [
  portfolioScope("portfolio_revisions_portfolio_workspace_fk", table.portfolioId, table.workspaceId),
  foreignKey({
    name: "portfolio_revisions_creator_workspace_fk",
    columns: [table.workspaceId, table.createdByUserId],
    foreignColumns: [workspaceMemberships.workspaceId, workspaceMemberships.userId]
  }),
  unique("portfolio_revisions_number_unique").on(table.portfolioId, table.revisionNumber),
  uniqueIndex("portfolio_revisions_generation_job_unique").on(table.generationJobId).where(sql`${table.generationJobId} IS NOT NULL`),
  index("portfolio_revisions_created_idx").on(table.portfolioId, table.createdAt),
  check("portfolio_revisions_number_check", sql`${table.revisionNumber} >= 1`),
  check("portfolio_revisions_schema_check", sql`${table.schemaVersion} >= 1`),
  check("portfolio_revisions_hash_check", sql`${table.contentHash} ~ '^[a-f0-9]{64}$'`),
  check("portfolio_revisions_snapshot_check", sql`jsonb_typeof(${table.snapshot}) = 'object' AND pg_column_size(${table.snapshot}) <= 1048576`)
]);


export const portfolioPublicationProvider = pgEnum("portfolio_publication_provider", ["github_pages"]);
export const portfolioPublicationConnectionStatus = pgEnum("portfolio_publication_connection_status", ["active", "revoked", "inaccessible"]);
export const portfolioPagesSetupStatus = pgEnum("portfolio_pages_setup_status", ["unknown", "needs_setup", "configured", "blocked"]);
export const portfolioDeploymentStatus = pgEnum("portfolio_deployment_status", ["queued", "running", "succeeded", "failed", "superseded", "rolled_back"]);

/**
 * One explicitly selected GitHub Pages destination per portfolio.
 * The repository and installation IDs are immutable GitHub numeric IDs;
 * owner/name are display and API-routing metadata only.
 */
export const portfolioPublicationTargets = pgTable("portfolio_publication_targets", {
  id: uuid("id").primaryKey().defaultRandom(),
  portfolioId: uuid("portfolio_id").notNull(),
  workspaceId: uuid("workspace_id").notNull(),
  provider: portfolioPublicationProvider("provider").notNull().default("github_pages"),
  githubInstallationId: bigint("github_installation_id", { mode: "bigint" }).notNull(),
  githubRepositoryId: bigint("github_repository_id", { mode: "bigint" }).notNull(),
  repositoryOwner: text("repository_owner").notNull(),
  repositoryName: text("repository_name").notNull(),
  repositoryHtmlUrl: text("repository_html_url").notNull(),
  branchName: text("branch_name").notNull().default("morphfolio-site"),
  connectionStatus: portfolioPublicationConnectionStatus("connection_status").notNull().default("active"),
  pagesSetupStatus: portfolioPagesSetupStatus("pages_setup_status").notNull().default("unknown"),
  lastKnownGoodCommitSha: text("last_known_good_commit_sha"),
  lastPublishedRevisionNumber: integer("last_published_revision_number"),
  createdAt: createdAt(),
  updatedAt: updatedAt()
}, (table) => [
  portfolioScope("portfolio_publication_targets_portfolio_workspace_fk", table.portfolioId, table.workspaceId),
  unique("portfolio_publication_targets_portfolio_unique").on(table.portfolioId, table.workspaceId),
  unique("portfolio_publication_targets_id_scope_unique").on(table.id, table.portfolioId, table.workspaceId),
  unique("portfolio_publication_targets_repository_unique").on(table.githubInstallationId, table.githubRepositoryId),
  index("portfolio_publication_targets_workspace_status_idx").on(table.workspaceId, table.connectionStatus, table.updatedAt),
  check("portfolio_publication_targets_repo_owner_check", sql`length(trim(${table.repositoryOwner})) BETWEEN 1 AND 100`),
  check("portfolio_publication_targets_repo_name_check", sql`length(trim(${table.repositoryName})) BETWEEN 1 AND 100`),
  check("portfolio_publication_targets_repo_url_check", sql`${table.repositoryHtmlUrl} ~ '^https://github[.]com/'`),
  check("portfolio_publication_targets_branch_check", sql`${table.branchName} IN ('morphfolio-site', 'morphfolio-staging')`),
  check("portfolio_publication_targets_commit_check", sql`${table.lastKnownGoodCommitSha} IS NULL OR ${table.lastKnownGoodCommitSha} ~ '^[a-f0-9]{40}$'`),
  check("portfolio_publication_targets_revision_check", sql`${table.lastPublishedRevisionNumber} IS NULL OR ${table.lastPublishedRevisionNumber} >= 1`)
]);

/** Immutable audit/history row for each publish, retry or rollback attempt. */
export const portfolioDeployments = pgTable("portfolio_deployments", {
  id: uuid("id").primaryKey().defaultRandom(),
  portfolioId: uuid("portfolio_id").notNull(),
  workspaceId: uuid("workspace_id").notNull(),
  targetId: uuid("target_id").notNull(),
  status: portfolioDeploymentStatus("status").notNull().default("queued"),
  sourceRevisionNumber: integer("source_revision_number").notNull(),
  templateId: text("template_id").notNull(),
  artifactHash: text("artifact_hash"),
  targetBranch: text("target_branch").notNull().default("morphfolio-site"),
  previousCommitSha: text("previous_commit_sha"),
  resultingCommitSha: text("resulting_commit_sha"),
  rollbackOfDeploymentId: uuid("rollback_of_deployment_id"),
  idempotencyKey: text("idempotency_key").notNull(),
  safeErrorCode: text("safe_error_code"),
  startedAt: timestamp("started_at", { withTimezone: true, mode: "date" }),
  completedAt: timestamp("completed_at", { withTimezone: true, mode: "date" }),
  createdAt: createdAt()
}, (table) => [
  portfolioScope("portfolio_deployments_portfolio_workspace_fk", table.portfolioId, table.workspaceId),
  foreignKey({
    name: "portfolio_deployments_target_scope_fk",
    columns: [table.targetId, table.portfolioId, table.workspaceId],
    foreignColumns: [portfolioPublicationTargets.id, portfolioPublicationTargets.portfolioId, portfolioPublicationTargets.workspaceId]
  }),
  foreignKey({
    name: "portfolio_deployments_rollback_scope_fk",
    columns: [table.rollbackOfDeploymentId, table.portfolioId, table.workspaceId],
    foreignColumns: [table.id, table.portfolioId, table.workspaceId]
  }),
  unique("portfolio_deployments_id_scope_unique").on(table.id, table.portfolioId, table.workspaceId),
  unique("portfolio_deployments_idempotency_unique").on(table.workspaceId, table.idempotencyKey),
  index("portfolio_deployments_target_created_idx").on(table.targetId, table.createdAt),
  index("portfolio_deployments_workspace_status_idx").on(table.workspaceId, table.status, table.createdAt),
  check("portfolio_deployments_revision_check", sql`${table.sourceRevisionNumber} >= 1`),
  check("portfolio_deployments_template_check", sql`length(trim(${table.templateId})) BETWEEN 1 AND 100`),
  check("portfolio_deployments_hash_check", sql`${table.artifactHash} IS NULL OR ${table.artifactHash} ~ '^[a-f0-9]{64}$'`),
  check("portfolio_deployments_branch_check", sql`${table.targetBranch} IN ('morphfolio-site', 'morphfolio-staging')`),
  check("portfolio_deployments_previous_sha_check", sql`${table.previousCommitSha} IS NULL OR ${table.previousCommitSha} ~ '^[a-f0-9]{40}$'`),
  check("portfolio_deployments_result_sha_check", sql`${table.resultingCommitSha} IS NULL OR ${table.resultingCommitSha} ~ '^[a-f0-9]{40}$'`),
  check("portfolio_deployments_idempotency_check", sql`length(trim(${table.idempotencyKey})) BETWEEN 16 AND 160`),
  check("portfolio_deployments_error_code_check", sql`${table.safeErrorCode} IS NULL OR ${table.safeErrorCode} ~ '^[a-z0-9_]{1,80}$'`),
  check("portfolio_deployments_time_check", sql`${table.completedAt} IS NULL OR (${table.startedAt} IS NOT NULL AND ${table.completedAt} >= ${table.startedAt})`),
  check("portfolio_deployments_success_commit_check", sql`${table.status} NOT IN ('succeeded', 'rolled_back') OR ${table.resultingCommitSha} IS NOT NULL`)
]);
