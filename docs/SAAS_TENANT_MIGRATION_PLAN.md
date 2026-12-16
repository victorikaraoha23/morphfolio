# MorphFolio SaaS Tenant Migration Plan

**Status:** Identity/workspace migration `0010_saas_identity_workspaces` is applied and verified on the isolated staging database only. The tenant ownership/backfill migration has not been created or executed.  
**Target environment:** Staging Neon only  
**Baseline:** Current single-owner schema in `src/lib/db/schema.ts` and migrations `0000`–`0010`  
**Related:** `docs/SAAS_ARCHITECTURE_DECISIONS.md`, `docs/SAAS_CODE_AUDIT.md`

## 1. Objective

Move the current single-owner data model to a workspace-owned model without losing repository history, project approvals, overrides, AI evidence, webhook idempotency or the currently published portfolio.

The migration must be additive and rehearsable. Production schema/data remain untouched until staging migration, data parity, rollback and public-site compatibility are proven and separately approved.

## 1.1 Observed staging baseline (2026-12-16)

Read-only inspection of the isolated staging database `morphfolio_staging` on Neon project `nameless-cherry-22967549`, branch `br-weathered-thunder-bd3sclle`, found the existing owner-oriented schema and 10 previously applied Drizzle migrations (`0000`–`0009`). The observed pre-migration row counts were:

| Table | Rows |
|---|---:|
| github_installations | 1 |
| repositories | 25 |
| projects | 8 |
| repository_snapshots | 3 |
| ai_generation_runs | 2 |
| project_content_versions | 6 |
| project_overrides | 0 |
| webhook_deliveries | 0 |
| background_jobs | 27 |
| sync_runs | 2 |
| owner_audit_events | 11 |
| owner_login_challenges | 0 |

These are staging counts only, not production counts. The source/provenance of staging rows must be confirmed before any tenant backfill. Preserve them during the migration rehearsal; do not treat staging as disposable merely because it is not production.

## 1.2 Migration 0010 execution record

On 2026-12-16, additive migration `0010_saas_identity_workspaces` was applied to the staging branch `br-weathered-thunder-bd3sclle` in database `morphfolio_staging`.

Verified after application:
- All six expected tables exist: `users`, `auth_accounts`, `sessions`, `workspaces`, `workspace_memberships`, and `portfolios`.
- All four expected enum types exist.
- The migration is recorded in `drizzle.__drizzle_migrations`.
- The six new tables contain zero rows; no owner or tenant data has been backfilled.
- Existing owner-oriented tables and rows were not modified.
- No production database, production deployment or production environment variable was changed.

The database-backed session feature flag remains disabled until Preview sign-in is deliberately validated against this staging schema.

## 2. Target ownership graph

```text
users
  ├── auth_accounts
  ├── sessions
  └── workspace_memberships
          └── workspaces
                ├── portfolios (one per workspace in MVP)
                ├── github_installations
                │     └── repositories
                │           ├── repository_snapshots
                │           ├── projects
                │           │     ├── project_content_versions
                │           │     └── project_overrides
                │           └── ai_generation_runs
                ├── webhook_deliveries
                ├── background_jobs
                ├── sync_runs
                └── audit_events
```

All customer-owned records carry `workspace_id`. Child-to-parent relationships use composite tenant-safe foreign keys. The diagram is conceptual; exact FK ordering must respect existing circular project/version references.

## 3. Existing table mapping

| Existing table | Target treatment |
|---|---|
| `owner_login_challenges` | Legacy owner-only login artifact. Keep during transition; remove only after confirming no supported flow depends on it. |
| `github_installations` | Add `workspace_id`; replace global one-active-owner uniqueness with workspace-scoped installation/account constraints. |
| `repositories` | Add `workspace_id`; retain immutable GitHub repository ID; scope repository identity/uniqueness to workspace where required. |
| `projects` | Add `workspace_id`; add portfolio relationship; make slug uniqueness portfolio/workspace-scoped. |
| `repository_snapshots` | Add `workspace_id`; enforce composite FK to repository. |
| `ai_generation_runs` | Add `workspace_id`; enforce same-workspace repository/project/snapshot references. |
| `project_content_versions` | Add `workspace_id`; enforce same-workspace project and generation-run references. |
| `project_overrides` | Add `workspace_id`; replace owner GitHub actor as the long-term actor reference with application user ID; preserve values and timestamps. |
| `webhook_deliveries` | Add resolved `workspace_id` and installation association; keep GitHub delivery ID globally unique for webhook idempotency. |
| `background_jobs` | Add `workspace_id`; make dedupe scope tenant-aware; keep worker lease/retry invariants. |
| `sync_runs` | Add `workspace_id`; enforce same-workspace installation/repository references. |
| `owner_audit_events` | Migrate to workspace-aware audit events with application actor ID; preserve original GitHub ID in metadata for historical traceability. |

## 4. Expand / backfill / validate / enforce sequence

### Migration A — Identity and workspace foundation (applied to staging)

- Create users, auth accounts, sessions, workspaces, memberships and portfolios.
- Keep current owner-only data tables and code unchanged.
- Do not enable database-backed sessions until the Preview login path is explicitly validated.

### Migration B — Tenant ownership expansion and backfill (not created)

- Add nullable `workspace_id` columns to existing tenant-owned tables.
- Resolve the existing configured GitHub owner using the immutable GitHub numeric user ID from the existing owner configuration.
- Ensure exactly one application user and one personal workspace exist for that owner.
- Link the GitHub provider subject to that user.
- Create one portfolio for the workspace.
- Attach the current active GitHub App installation to that workspace.
- Backfill repositories from their installation/workspace relationship.
- Backfill project, snapshot, AI run, version, override, sync, webhook and job ownership from their parent relationship.
- Preserve existing UUIDs, GitHub IDs, slugs, version numbers, approval records, current published version pointers, content, evidence, consent flags and timestamps.
- Resolve orphaned rows explicitly; never silently assign ambiguous records.
- Record row counts and stable checksums before and after.

### Validate

- Every tenant-owned row has a workspace.
- Every child row's workspace matches its parent.
- Exactly one initial workspace/portfolio is created for the existing owner.
- All current project slugs and public eligibility results are unchanged.
- All published version pointers resolve.
- Repository private-consent state is unchanged.
- No webhook delivery or background job is duplicated or lost.
- Existing queue lease and retry constraints remain valid.
- All global uniqueness assumptions are intentionally replaced or retained.
- Staging public portfolio pages render the same content as before.

### Migration C — Enforce tenant integrity

Only after the application is tenant-aware and the backfill is verified:
- Make required `workspace_id` columns NOT NULL.
- Add/validate composite tenant-safe foreign keys.
- Replace global project slug and installation constraints with correctly scoped constraints.
- Update all service queries and transaction boundaries to require trusted workspace context.
- Add tenant-aware job claim/dispatch and webhook routing.
- Add cross-tenant negative tests.
- Remove obsolete owner-only constraints only after no code path depends on them.

### Migration D — Remove legacy compatibility

After at least one stable release on the tenant model:
- Remove unused owner-only auth challenge artifacts and obsolete owner actor columns.
- Rename owner-specific audit structures.
- Remove transitional nullable columns/old indexes.
- Keep a documented rollback/restore path; do not drop historical evidence or revisions.

## 5. Application rollout strategy

1. Validate database-backed owner sign-in on Vercel Preview against the staging schema.
2. Provision the existing owner identity/workspace/portfolio idempotently.
3. Implement tenant-aware repository types, service authorization and query scoping.
4. Apply nullable ownership columns and backfill on an isolated staging clone first.
5. Run integrity queries; save row-count/checksum report.
6. Deploy only to Vercel Preview using staging `DATABASE_URL`.
7. Exercise current owner login, GitHub installation, sync, drafts, project publication and public portfolio rendering.
8. Add a second synthetic workspace and test every endpoint and worker against cross-tenant access.
9. Test rollback on a disposable staging clone; verify the last-known-good public output.
10. Obtain explicit approval before any production migration or production deploy.

## 6. Rollback principles

- Never rely on a down migration that discards tenant data.
- Before each staging rehearsal, take a recoverable Neon branch/snapshot according to the provider's supported process.
- Prefer forward-fix for additive schema changes.
- For failed backfill, delete only rows created by the migration on the isolated staging clone or restore that clone; do not attempt broad destructive cleanup on shared data.
- Preserve existing IDs and published pointers so the legacy application can continue reading the original rows during the expand phase.
- Production cutover requires a separate maintenance/compatibility plan and explicit approval.

## 7. Required automated checks

- Backfill idempotency: rerunning does not create duplicate user/workspace/portfolio rows.
- No null workspace IDs after backfill.
- Composite FK rejects cross-workspace child references.
- Tenant-scoped unique constraints permit identical slugs in separate workspaces but reject duplicates within one workspace.
- GitHub installation uniqueness is scoped correctly.
- A workspace cannot read another workspace's repositories, snapshots, projects, drafts, overrides, jobs or audit events.
- A worker cannot process a job whose referenced records belong to another workspace.
- Webhooks for unknown or removed installations do not access another workspace.
- Private-repository consent and revocation semantics are preserved.
- Existing public project output is unchanged before and after migration.
- Migration is repeatable on a fresh staging database and safely recoverable after interruption.

## 8. Explicit non-goals

This migration does not implement public registration UI, the full AI portfolio generator, CMS, templates, visual builder, static publishing, billing or production deployment. It creates the data and authorization foundation those capabilities depend on.
