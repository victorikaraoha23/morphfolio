# MorphFolio SaaS Architecture Decisions

**Status:** Recommended baseline pending product sign-off  
**Scope:** First commercial release  
**Related:** `docs/SAAS_CODE_AUDIT.md`, `docs/SAAS_FEATURE_REGISTRY.md`, `docs/SAAS_TENANT_MIGRATION_PLAN.md`

This document records decisions needed to move the current single-owner application toward a multi-tenant SaaS. It does not claim that the proposed architecture is implemented.

## ADR-001 — Modular monolith

**Decision:** Keep the existing Next.js/TypeScript application, Neon PostgreSQL, Drizzle and durable PostgreSQL job system as a modular monolith. Keep generated customer websites as static build artifacts.

**Why:** This preserves the working code and avoids operational overhead from microservices. Static output has a separate lifecycle without requiring a distributed service architecture.

**Consequences:** Keep clear module boundaries for identity, tenancy, GitHub, portfolio content, AI generation, templates and publishing. Do not introduce a service or queue product until measured constraints require it.

## ADR-002 — GitHub OAuth is the initial sign-in provider

**Decision:** Use GitHub OAuth as the initial account identity provider because the product's core onboarding requires GitHub. Model identity provider accounts separately so additional providers can be linked later without changing tenant ownership.

**Required model:**
- `users`: application identity and lifecycle.
- `auth_accounts`: provider name, provider subject (GitHub numeric user ID), user FK, timestamps; unique on provider + provider subject.
- `sessions`: opaque random session token hash, user FK, expiry, revocation and metadata.

**Security requirements:**
- Do not use GitHub login name or email as the stable identity key; use the immutable provider subject.
- Treat email as profile/contact data, not the primary account key.
- Use short-lived OAuth state, PKCE where supported, exact callback allowlists and replay protection.
- Store session tokens as hashes; issue Secure, HttpOnly, SameSite cookies; support server-side revocation and rotation.
- Do not put provider access tokens in browser-readable session data.
- GitHub OAuth login and GitHub App installation are separate grants and separate records.
- Do not infer private repository consent from login or App installation.

**Trade-off:** Initial sign-in requires a GitHub account. This is acceptable for the first developer-focused release; add another provider only when customer demand justifies it. Do not build email/password or magic-link recovery in parallel without a clear requirement.

## ADR-003 — One personal workspace and one portfolio per account for MVP

**Decision:** Each user receives one personal workspace. The workspace owns exactly one portfolio in the first commercial release. Keep a separate `portfolios` entity so the content and publishing model is not coupled permanently to the user row.

**Required model:**
- `workspaces`: personal workspace, owner user, lifecycle and timestamps.
- `workspace_memberships`: user/workspace relationship and role, initially only owner; supports future invitations without implementing collaboration now.
- `portfolios`: workspace FK, slug, status, settings and active revision pointer; enforce one portfolio per workspace for MVP.

**Trade-off:** This introduces a small amount of structure before collaboration or multiple portfolios exist. It prevents user IDs becoming the ownership key across every feature and leaves a clean path for future workspace roles.

## ADR-004 — Workspace is the tenant boundary

**Decision:** Every customer-owned row is scoped to `workspace_id`. Resolve workspace membership on the server from the authenticated user; never trust a workspace ID supplied by the browser as proof of access.

**Data-integrity requirements:**
- Parent rows expose unique composite keys such as `(workspace_id, id)`.
- Child rows carry `workspace_id` and use composite foreign keys to ensure parent and child belong to the same workspace.
- Tenant-scoped unique constraints include `workspace_id` where uniqueness is not globally meaningful (for example project slug).
- Service functions accept a trusted workspace context and apply it to every read/write.
- API handlers authorize before loading or mutating tenant data.
- Background jobs persist workspace scope and validate it against referenced records at execution time.
- Webhook routing resolves the GitHub App installation to its owning workspace before enqueueing tenant work.
- Audit events record application user and workspace context.

**RLS position:** Start with explicit application-level tenant scoping, composite foreign keys and automated cross-tenant tests. Evaluate PostgreSQL Row-Level Security as defense in depth after the actual Neon/Drizzle transaction and worker connection behavior is proven. Do not enable partial RLS policies that create a false sense of isolation.

## ADR-005 — GitHub App installation is a workspace integration

**Decision:** A GitHub App installation belongs to a workspace, not directly to a user. Store immutable GitHub installation/account IDs and the workspace that authorized the installation. Keep permissions read-only for source repository access.

**Required behavior:**
- One active installation per GitHub account per workspace, not one globally across all MorphFolio users.
- The same GitHub organization may be installed into separate customer workspaces only where GitHub's installation model and customer authorization permit it; do not share repository data across workspaces.
- Repositories are scoped to the installation and workspace.
- Installation deletion/suspension updates only the owning workspace's integration state.
- Webhooks resolve the installation ID to workspace context; unknown installations are safely ignored or quarantined without tenant data access.

## ADR-006 — Tenant-aware durable jobs

**Decision:** Keep the existing PostgreSQL durable job system. Add a non-null workspace scope for tenant jobs and validate all referenced entity IDs against that workspace before processing.

**Required behavior:**
- Persist `workspace_id`, job type, idempotency/dedupe key and a typed payload.
- Do not trust tenant identifiers inside unvalidated payload JSON.
- Enforce workspace-aware deduplication.
- Preserve lease, retry and idempotency behavior.
- Record cancellation and stale-result/version checks for AI and publishing jobs.
- Keep webhook delivery IDs globally unique, but route processing through the installation/workspace association.
- Add per-workspace concurrency and AI usage limits before exposing generation publicly.

## ADR-007 — Structured portfolio content; AI does not generate executable code

**Decision:** Store portfolio content in a versioned, validated schema independent of templates. AI returns schema-constrained content or allowlisted edit operations. Templates render content; they do not own it.

**Required behavior:**
- Explicit profile intake supplies facts GitHub cannot prove (work history, education, achievements, dates, role and contribution).
- Generated claims retain evidence/provenance or are marked as user-provided.
- Unsupported claims are omitted or flagged for user confirmation.
- Manual edits have field-level precedence over future AI refreshes.
- AI edits are proposals with diffs, accept/reject and immutable revisions.
- Repository text is untrusted input; never execute code or instructions from repositories.

## ADR-008 — GitHub Pages is the first publishing provider

**Decision:** Use GitHub Pages as the first and only managed publishing target for the initial release. The dashboard generates a standalone static artifact and publishes it to a dedicated branch in a destination repository selected by the owner. The published site has no MorphFolio runtime dependency.

**Why:** GitHub is already central to the product workflow. This avoids introducing another hosting account, deployment platform, billing surface or runtime dependency before the core publishing loop is proven.

**Boundaries:**
- Keep the static artifact contract provider-neutral internally, but do not build multiple provider adapters now.
- Use a dedicated publishing GitHub App, separate from the existing read-only source-sync App. Never broaden the source-sync App's permissions to enable publishing.
- Initial publishing permission target: repository metadata read and contents write, restricted by the customer to the selected destination repository. Do not request Administration, Actions, or Pages permissions until an implemented API operation proves they are required.
- The customer explicitly selects the destination repository and enables/configures GitHub Pages for the dedicated publishing branch during setup. Do not silently alter repository settings.
- Write only to a MorphFolio-owned branch (initially `morphfolio-site`) with a verified ownership marker. Never publish into the default branch or overwrite an unowned branch.
- Publish a complete generated tree as one commit and advance the branch ref with an expected-head check. Do not perform a sequence of non-atomic file writes.
- Keep a manifest of generated paths and commit/version history. Retain the previous known-good commit and support rollback by restoring a prior generated tree.
- Reject a destination branch that exists without the valid MorphFolio ownership marker. Never delete unrelated repository files.
- GitHub Pages plan and repository visibility constraints must be checked during preflight; do not promise private-source hosting without verifying the customer's GitHub plan.

**Trade-offs:** First-time Pages setup is not fully one-click because the customer explicitly enables Pages. This is preferable to requesting broad repository administration permissions. Custom domains, multiple providers, build-from-source, Actions workflows and automatic Pages configuration are out of scope until the basic publishing lifecycle is reliable.

## Decision gates before schema implementation

The following need review before the first tenant migration is written:
1. Confirm GitHub OAuth as the initial sign-in provider.
2. Confirm one personal workspace and one portfolio per account for MVP.
3. Confirm workspace as the tenant boundary and the composite-FK approach.
4. Confirm existing owner data is migrated into one seeded user/workspace/portfolio without changing the live public portfolio.
5. Confirm staging-only migration and rollback rehearsal before any production migration.

