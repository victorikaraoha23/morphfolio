# MorphFolio Production Readiness Audit

**Audit date:** 2026-12-06  
**Repository baseline:** `main` at `52335fe76a3b11a9aec99597ea1ca1d49c10deea`  
**Production:** Vercel deployment is READY on the same merge commit  
**Database:** Neon project `morphfolio`, PostgreSQL 18, one production branch  
**Method:** Static inspection of repository source, tests, workflows, project documentation, deployment metadata, and Neon branch metadata. No production data was modified and no production deployment was triggered.

## Executive assessment

MorphFolio has a functioning personal-first production application and a sound modular-monolith foundation. The current stack—Next.js, TypeScript, Neon PostgreSQL, Drizzle, GitHub App, durable database jobs, Vercel AI Gateway, and Vercel—is suitable for evolving into a SaaS. A rewrite or premature microservices split is not justified.

However, the current application is **not ready to accept SaaS customers**. Its own documentation explicitly describes a single-owner pilot. Authentication is an immediate configured-email match, the schema is single-owner oriented, there is only one Neon production branch, and no tenant boundary exists. SaaS work must not begin by simply exposing registration or adding a tenant ID to selected tables.

## Verified current strengths

- Production deployment on the latest `main` merge commit is READY.
- GitHub App access is designed to be read-only; installation ownership and repository permissions are checked.
- Webhook intake enforces bounded request bodies, HMAC SHA-256 signature verification, delivery deduplication, payload validation, and durable enqueueing.
- PostgreSQL-backed jobs use a durable queue with retry/lease handling; Vercel Cron performs daily reconciliation.
- README and metadata source fingerprinting is present in the current content worker. The fingerprint includes README SHA, metadata hash, prompt version, and schema version.
- Private repository AI analysis requires explicit per-repository consent; the worker rechecks consent at multiple points, including before persistence.
- New projects require owner approval before first publication; validated updates to existing published database-backed projects can publish transactionally while preserving the last known-good version.
- GitHub inventory recovery has been moved to an authenticated POST action. The repository inventory GET currently reads persisted inventory and checks installation suspension.
- Same-origin request validation exists in the shared helper and is used by the sign-in and repository recovery/sync mutations.
- CI currently runs dependency installation, lint, TypeScript type checking, automated Node tests, and a production build. A separate Neon verification workflow exists.
- Three focused Node test files currently cover AI error-code mapping, request-origin validation, and source fingerprint behavior.

## P0 — Blockers before any public SaaS beta

### 1. No customer authentication or account lifecycle

**Current state:** The sign-in endpoint compares a submitted email with `MORPHFOLIO_OWNER_EMAIL` and immediately issues a seven-day encrypted session. It does not verify mailbox ownership. The session is bound to the configured GitHub numeric owner ID.

**Risk:** Anyone who knows the configured email can sign in to the owner workspace. This is documented as a low-assurance pilot and must never be reused for public customer accounts.

**Required work:** Choose a production authentication approach; implement verified identity, secure session rotation/revocation, recovery, login rate limiting, account deletion, and an authorization model. GitHub App installation must remain separate from login identity.

### 2. No tenant/workspace isolation

**Current state:** The data model assumes one owner and one active installation. There are no users, workspaces, memberships, or portfolio tenant boundaries.

**Risk:** A naive multi-user retrofit could expose repositories, drafts, AI runs, domains, portfolio revisions, or billing records across customers.

**Required work:** Design workspace ownership, memberships/roles, portfolio ownership, tenant-scoped unique constraints and foreign keys, application authorization, PostgreSQL RLS as defense in depth, and cross-tenant tests before public signup.

### 3. No production-grade AI builder or template runtime

**Current state:** AI produces evidence-backed project profiles. It does not build or edit a complete website. There is no shared structured portfolio document, component registry, template versioning system, conversational edit history, live preview revision model, or safe template import contract.

**Risk:** Letting an LLM generate arbitrary code and deploying it directly would create a major security and reliability boundary.

**Required work:** Define a versioned structured portfolio schema and allowlisted components. AI must propose typed operations against that schema, render previews in an isolated draft, validate changes, preserve revisions, and publish only under explicit user policy. Templates must be declarative or run in a separately designed sandbox; arbitrary uploaded code must never execute in the main app.

## P1 — Required hardening before multi-tenant implementation

### 4. Application and integration test depth is insufficient

CI now has a test command, but the current suite is only three focused unit-test files. Critical behavior is not yet comprehensively tested.

Add deterministic tests for:
- Session sealing/opening, expiry, owner binding, tampering, logout/revocation.
- Every owner mutation route's origin/CSRF behavior and authorization.
- GitHub webhook HMAC, malformed payloads, duplicate deliveries, and out-of-order events.
- Job idempotency, lease expiry, retries, concurrency, and dead-letter behavior.
- Metadata-only changes, README changes, prompt/schema invalidation, and unchanged-source skips.
- Private consent revocation racing with in-flight AI analysis.
- Evidence validation, prompt injection, invalid model output, provider timeout/rate-limit/failure.
- First publication approval, automatic updates, override precedence, unpublish, and last-known-good rollback.
- Cross-tenant authorization, database RLS, search, exports, jobs, webhooks, AI context, and public host resolution before SaaS launch.

Neon verification is separate from ordinary PR CI and should use an isolated verification database/branch, not ordinary production credentials.

### 5. Webhook and API abuse controls

**Current state:** Webhook signature, body-size, schema, and deduplication protections are present. An explicit webhook ingress rate limiter was identified as missing in the prior audit. Authentication, AI generation, sync, publishing, and domain operations also need per-identity/tenant limits before SaaS.

**Required work:** Add a provider-compatible edge/WAF or application limiter, endpoint-specific quotas, concurrency controls, safe retry behavior, and abuse monitoring. Do not block legitimate GitHub delivery retries indiscriminately.

### 6. AI spend and workload controls

**Current state:** README bounds, timeouts, structured validation, and queue retries exist. Explicit per-repository cooldowns and spend ceilings remain documented gaps.

**Required work:** Meter model usage and cost, apply tenant/plan budgets, per-repository cooldowns, concurrency limits, provider rate-limit classification, and a safe stop policy when budgets are exhausted. AI failures must never replace published content.

### 7. Operational visibility and recovery

**Current state:** Owner dashboard shows sync, job, draft, AI, and audit activity. The public portfolio layer silently falls back to the legacy static catalogue when database reads fail, without a safe diagnostic. Neon currently has only a production branch; no separate staging/verification branch was returned in the branch inventory.

**Required work:** Add redacted structured logs and alerts for application 5xx, database failures, webhook failures, queue age, failed jobs, AI provider failures, and deployment state. Expose an owner-only health signal when public data falls back. Establish a non-production database branch/environment, verify backup/restore procedures, and test migration recovery before SaaS data migrations.

### 8. Existing portfolio content migration is incomplete

The six curated projects still use the static catalogue until their owner-approved migration is completed and content parity, translations, stable slugs, and duplicate prevention are verified. This is not a blocker for designing the SaaS model, but it must be resolved before claiming the current portfolio is fully database-managed.

## P2 — Commercial readiness

- Billing provider, plans, entitlements, metering, invoices, cancellation, grace periods, and server-side enforcement.
- Portfolio subdomains and verified custom domains, including domain ownership checks and safe host-to-tenant routing.
- User uploads and media storage with content-type validation, quotas, malware scanning strategy, and lifecycle deletion.
- Privacy policy, terms, AI/GitHub data disclosures, retention, export, deletion, and consent revocation.
- Accessibility, responsive, performance, browser compatibility, SEO, and public-page load testing.
- Support/admin access controls, audited privileged access, incident response, and abuse handling.
- Template author identity, license review, version compatibility, moderation, and marketplace operations.

## Corrected status versus the older engineering audit

The previous `docs/ENGINEERING_AUDIT.md` is dated 2026-11-29 and contains stale statements. Current `main` already includes a test script and CI test step, the shared same-origin helper, a read-only inventory GET with explicit POST recovery, and source fingerprinting. Those should not be reported as still missing. The old audit should be refreshed against the current source before using it as a release checklist.

## Recommended execution order

1. **Stabilize the current product:** refresh the engineering audit; expand tests for current authentication, webhook, queue, private-content, and publication flows; fix confirmed P1 defects; complete curated project migration after content parity review; add operational diagnostics.
2. **SaaS architecture and threat model:** approve identity provider, workspace/tenant model, authorization matrix, RLS strategy, data retention, and migration plan.
3. **Multi-tenant foundation:** implement verified accounts, workspaces, memberships, portfolios, tenant-scoped data access, and cross-tenant isolation tests. Import the existing owner portfolio as the first workspace.
4. **GitHub SaaS integration:** per-workspace installations, repository selection, tenant-safe webhooks/jobs, consent, per-project publishing policy, and per-tenant cost limits.
5. **AI portfolio builder:** structured portfolio document, component registry, AI-first onboarding, template-first onboarding, conversational edit operations, live preview, revisions, undo/redo, and controlled publishing.
6. **Template ecosystem:** first-party templates, versioning, customization, curated third-party submissions, and safe declarative imports.
7. **Commercial launch:** billing, quotas, custom domains, uploads, analytics, support, legal/privacy controls, beta cohort, and staged launch.

## Release gates

Do not enable public signup until all P0 items and tenant-isolation tests pass. Do not launch a public beta until P1 operational/security controls, billing enforcement, export/deletion, backup/restore, accessibility, and incident-response exercises pass. A successful build or READY deployment alone is not a production-readiness certification.
