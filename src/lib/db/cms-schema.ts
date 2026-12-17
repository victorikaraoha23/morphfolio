import {
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid
} from "drizzle-orm/pg-core";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { portfolios, workspaceMemberships, workspaces } from "./saas-schema";
import { projects } from "./schema";

const createdAt = () => timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow();
const updatedAt = () => timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow();

const portfolioScope = (portfolioId: AnyPgColumn, workspaceId: AnyPgColumn) =>
  foreignKey({
    columns: [portfolioId, workspaceId],
    foreignColumns: [portfolios.id, portfolios.workspaceId]
  });

export const portfolioProfiles = pgTable("portfolio_profiles", {
  id: uuid("id").primaryKey().defaultRandom(),
  portfolioId: uuid("portfolio_id").notNull(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id, { onDelete: "restrict" }),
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
  portfolioScope(table.portfolioId, table.workspaceId),
  unique("portfolio_profiles_portfolio_unique").on(table.portfolioId, table.workspaceId),
  check("portfolio_profiles_name_check", sql`length(trim(${table.displayName})) BETWEEN 1 AND 120`),
  check("portfolio_profiles_headline_length_check", sql`${table.headline} IS NULL OR length(${table.headline}) <= 180`),
  check("portfolio_profiles_email_length_check", sql`${table.contactEmail} IS NULL OR length(${table.contactEmail}) <= 320`)
]);

export const portfolioProjects = pgTable("portfolio_projects", {
  id: uuid("id").primaryKey().defaultRandom(),
  portfolioId: uuid("portfolio_id").notNull(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id, { onDelete: "restrict" }),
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
  portfolioScope(table.portfolioId, table.workspaceId),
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
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id, { onDelete: "restrict" }),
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
  portfolioScope(table.portfolioId, table.workspaceId),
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
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id, { onDelete: "restrict" }),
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
  portfolioScope(table.portfolioId, table.workspaceId),
  index("portfolio_educations_portfolio_order_idx").on(table.portfolioId, table.sortOrder),
  check("portfolio_educations_institution_check", sql`length(trim(${table.institution})) BETWEEN 1 AND 180`),
  check("portfolio_educations_qualification_check", sql`length(trim(${table.qualification})) BETWEEN 1 AND 180`),
  check("portfolio_educations_dates_check", sql`${table.endDate} IS NULL OR ${table.startDate} IS NULL OR ${table.endDate} >= ${table.startDate}`),
  check("portfolio_educations_sort_check", sql`${table.sortOrder} >= 0`)
]);

export const portfolioSkills = pgTable("portfolio_skills", {
  id: uuid("id").primaryKey().defaultRandom(),
  portfolioId: uuid("portfolio_id").notNull(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id, { onDelete: "restrict" }),
  name: text("name").notNull(),
  category: text("category").notNull(),
  proficiency: text("proficiency").notNull().default("working_knowledge"),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt()
}, (table) => [
  portfolioScope(table.portfolioId, table.workspaceId),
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
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id, { onDelete: "restrict" }),
  platform: text("platform").notNull(),
  label: text("label"),
  url: text("url").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt()
}, (table) => [
  portfolioScope(table.portfolioId, table.workspaceId),
  index("portfolio_social_links_portfolio_order_idx").on(table.portfolioId, table.sortOrder),
  check("portfolio_social_links_platform_check", sql`length(trim(${table.platform})) BETWEEN 1 AND 60`),
  check("portfolio_social_links_url_check", sql`length(trim(${table.url})) BETWEEN 8 AND 2048`),
  check("portfolio_social_links_sort_check", sql`${table.sortOrder} >= 0`)
]);

export const portfolioPages = pgTable("portfolio_pages", {
  id: uuid("id").primaryKey().defaultRandom(),
  portfolioId: uuid("portfolio_id").notNull(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id, { onDelete: "restrict" }),
  title: text("title").notNull(),
  slug: text("slug").notNull(),
  pageType: text("page_type").notNull().default("custom"),
  description: text("description"),
  isVisible: boolean("is_visible").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt()
}, (table) => [
  portfolioScope(table.portfolioId, table.workspaceId),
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
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id, { onDelete: "restrict" }),
  pageId: uuid("page_id").notNull(),
  sectionKey: text("section_key").notNull(),
  sectionType: text("section_type").notNull(),
  config: jsonb("config").$type<Record<string, unknown>>().notNull().default({}),
  isVisible: boolean("is_visible").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt()
}, (table) => [
  portfolioScope(table.portfolioId, table.workspaceId),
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
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id, { onDelete: "restrict" }),
  revisionNumber: integer("revision_number").notNull(),
  schemaVersion: integer("schema_version").notNull().default(1),
  snapshot: jsonb("snapshot").$type<Record<string, unknown>>().notNull(),
  contentHash: text("content_hash").notNull(),
  createdByUserId: uuid("created_by_user_id"),
  createdAt: createdAt()
}, (table) => [
  portfolioScope(table.portfolioId, table.workspaceId),
  foreignKey({
    name: "portfolio_revisions_creator_workspace_fk",
    columns: [table.workspaceId, table.createdByUserId],
    foreignColumns: [workspaceMemberships.workspaceId, workspaceMemberships.userId]
  }),
  unique("portfolio_revisions_number_unique").on(table.portfolioId, table.revisionNumber),
  index("portfolio_revisions_created_idx").on(table.portfolioId, table.createdAt),
  check("portfolio_revisions_number_check", sql`${table.revisionNumber} >= 1`),
  check("portfolio_revisions_schema_check", sql`${table.schemaVersion} >= 1`),
  check("portfolio_revisions_hash_check", sql`${table.contentHash} ~ '^[a-f0-9]{64}$'`),
  check("portfolio_revisions_snapshot_check", sql`jsonb_typeof(${table.snapshot}) = 'object' AND pg_column_size(${table.snapshot}) <= 1048576`)
]);
