import {
  check,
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
import { sql } from "drizzle-orm";

const createdAt = () => timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow();
const updatedAt = () => timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow();

export const userAccountStatus = pgEnum("user_account_status", ["active", "suspended", "deletion_pending"]);
export const workspaceType = pgEnum("workspace_type", ["personal"]);
export const workspaceMembershipRole = pgEnum("workspace_membership_role", ["owner"]);
export const portfolioStatus = pgEnum("portfolio_status", ["draft", "published", "suspended"]);

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  displayName: text("display_name"),
  avatarUrl: text("avatar_url"),
  status: userAccountStatus("status").notNull().default("active"),
  createdAt: createdAt(),
  updatedAt: updatedAt()
}, (table) => [
  index("users_status_created_idx").on(table.status, table.createdAt)
]);

export const authAccounts = pgTable("auth_accounts", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  provider: text("provider").notNull(),
  providerAccountId: text("provider_account_id").notNull(),
  providerUsername: text("provider_username"),
  providerEmail: text("provider_email"),
  createdAt: createdAt(),
  updatedAt: updatedAt()
}, (table) => [
  unique("auth_accounts_provider_subject_unique").on(table.provider, table.providerAccountId),
  unique("auth_accounts_user_provider_unique").on(table.userId, table.provider),
  index("auth_accounts_user_idx").on(table.userId),
  check("auth_accounts_provider_check", sql.raw("length(trim(provider)) BETWEEN 1 AND 40")),
  check("auth_accounts_provider_account_id_check", sql.raw("length(trim(provider_account_id)) BETWEEN 1 AND 255"))
]);

export const sessions = pgTable("sessions", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true, mode: "date" }).notNull(),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true, mode: "date" }),
  revokedAt: timestamp("revoked_at", { withTimezone: true, mode: "date" }),
  createdAt: createdAt()
}, (table) => [
  index("sessions_user_created_idx").on(table.userId, table.createdAt),
  index("sessions_expiry_idx").on(table.expiresAt),
  check("sessions_token_hash_check", sql.raw("token_hash ~ '^[a-f0-9]{64}$'")),
  check("sessions_expiry_check", sql.raw("expires_at > created_at")),
  check("sessions_revocation_check", sql.raw("revoked_at IS NULL OR revoked_at >= created_at"))
]);

export const workspaces = pgTable("workspaces", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull().default("Personal workspace"),
  type: workspaceType("type").notNull().default("personal"),
  createdAt: createdAt(),
  updatedAt: updatedAt()
}, (table) => [
  check("workspaces_name_check", sql.raw("length(trim(name)) BETWEEN 1 AND 120"))
]);

export const workspaceMemberships = pgTable("workspace_memberships", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  role: workspaceMembershipRole("role").notNull().default("owner"),
  createdAt: createdAt(),
  updatedAt: updatedAt()
}, (table) => [
  unique("workspace_memberships_workspace_user_unique").on(table.workspaceId, table.userId),
  uniqueIndex("workspace_memberships_one_workspace_per_user_idx").on(table.userId),
  index("workspace_memberships_workspace_idx").on(table.workspaceId)
]);

export const portfolios = pgTable("portfolios", {
  id: uuid("id").primaryKey().defaultRandom(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspaces.id, { onDelete: "cascade" }),
  name: text("name").notNull().default("My Portfolio"),
  slug: text("slug"),
  status: portfolioStatus("status").notNull().default("draft"),
  settings: jsonb("settings").$type<Record<string, unknown>>().notNull().default({}),
  contentSchemaVersion: integer("content_schema_version").notNull().default(1),
  createdAt: createdAt(),
  updatedAt: updatedAt()
}, (table) => [
  unique("portfolios_workspace_unique").on(table.workspaceId),
  unique("portfolios_id_workspace_unique").on(table.id, table.workspaceId),
  uniqueIndex("portfolios_slug_unique_idx").on(table.slug).where(sql.raw("slug IS NOT NULL")),
  check("portfolios_name_check", sql.raw("length(trim(name)) BETWEEN 1 AND 120")),
  check("portfolios_slug_check", sql.raw("slug IS NULL OR slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'")),
  check("portfolios_content_schema_version_check", sql.raw("content_schema_version >= 1"))
]);
