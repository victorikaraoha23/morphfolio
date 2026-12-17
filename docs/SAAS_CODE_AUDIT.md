> **Historical snapshot — superseded 17 December 2026.** This audit reviewed an earlier pre-workspace commit and is not an accurate description of the current production schema or publishing implementation. Use [PRODUCTION_AUDIT_2026-12-17.md](./PRODUCTION_AUDIT_2026-12-17.md) for the current verified baseline. The sections below are retained as historical context only; do not use their old “missing tables/migrations” findings as current-state facts.

# MorphFolio SaaS — Phase 0 Code Audit

**Review branch:** `update-dev`  
**Reviewed commit:** `e4f6456f8cdb2f08b204b02c440aa13be31074c7`  
**Review type:** Read-only static source and documentation inspection  
**Execution note:** Repository source was inspected through GitHub read APIs. The temporary shell environment refused execution after its monthly compute allowance was exhausted, so lint, tests, typecheck, build, database verification, and browser E2E were not run during this review. This report does not claim runtime verification.

## 1. Executive summary

The current application is a personal-first, single-owner GitHub-synchronized portfolio. It is not yet the multi-tenant portfolio-builder SaaS described by the approved product direction.

The existing foundation is worth preserving: Next.js modular monolith, Neon/PostgreSQL, Drizzle migrations, one least-privilege GitHub App with read-only sync tokens and repository-scoped publishing tokens, signed webhook intake, durable PostgreSQL jobs, bounded repository evidence, structured AI project-profile generation, owner review, field overrides, and transactional project publication.

The largest gaps are product capabilities rather than a need to replace the stack:
1. No customer account/workspace/portfolio tenancy model.
2. No complete portfolio content model or CMS.
3. AI generates a repository project profile, not a complete portfolio.
4. No template runtime, visual builder, or conversational editing workflow.
5. No customer static export/deployment pipeline.
6. Critical integration, concurrency, security, and tenant-isolation tests remain insufficient.

Do not expose public registration or begin a tenant migration until the data model, identity lifecycle, authorization boundary, migration strategy, and isolation tests are designed.

## 2. Current implementation inventory

Status definitions:
- **Implemented — static evidence:** source implementation exists; runtime behavior was not exercised in this audit.
- **Partial:** only a subset of the target product capability exists.
- **Missing:** no implementation found in the inspected repository tree.
- **Decision needed:** implementation depends on an unresolved product/architecture choice.

| Capability | Current status | Evidence / boundary |
|---|---|---|
| Public personal portfolio routes | Implemented — static evidence | App routes include home, about, projects, project detail, services, resume, contact, sitemap and robots. |
| Owner authentication | Implemented — static evidence; pilot only | GitHub OAuth authorization-code flow, state cookie, callback state comparison, GitHub identity lookup, configured numeric owner ID/login check, encrypted owner session. |
| Customer registration and recovery | Missing | No public signup, customer account lifecycle, verified multi-user identity, recovery, or account deletion workflow. |
| Workspaces / tenant isolation | Missing | No users, workspaces, memberships, portfolios or tenant IDs in the current Drizzle schema. |
| Owner dashboard | Partial | Owner overview, repository manager, drafts, migration and retry surfaces exist; this is not a multi-tenant customer workspace. |
| GitHub App installation | Implemented — static evidence; single-owner model | Server-side App integration, installation persistence and owner-account verification. |
| Repository discovery and pagination | Implemented — static evidence | Repository API route and inventory module; immutable GitHub repository IDs are used. |
| Repository selection / exclusion | Implemented — static evidence; owner-only | Repository PATCH supports exclusion and private-analysis consent settings. |
| Webhook intake | Implemented — static evidence | Bounded body reader, HMAC SHA-256 verification, delivery ID deduplication, event validation, durable job enqueue. |
| Scheduled reconciliation | Implemented — static evidence | Cron route and inventory sync worker. |
| Durable jobs | Implemented — static evidence | PostgreSQL queue, dedupe keys, row-lock/skip-locked claims, leases, retry attempts and terminal failure handling. |
| Repository evidence snapshots | Implemented — static evidence | Bounded README retrieval and evidence packet persistence. |
| Private repository AI consent | Implemented — static evidence; requires race testing | Explicit per-repository opt-in, repeated consent checks, scrub workflow in migrations/source. |
| AI project profile generation | Partial | Structured project profile with summary, tagline, category, complexity, technologies, highlights and missing-information notes. |
| Complete AI portfolio generation | Missing | No portfolio-level schema/generator for biography, skills, experience, education, page composition and full-site content. |
| Explicit AI builder workflow | Missing / partial | Current analysis is coupled to repository processing and owner draft review; no full user-directed portfolio-generation workflow or conversational builder. |
| AI generation history | Partial | Repository AI runs persist model/prompt/schema/input metadata and output; no portfolio-scoped conversation/edit history. |
| CMS | Missing / partial | Project profile overrides and draft editing exist; no general profile, skills, experience, education, sections and page CMS. |
| Templates | Missing | No template registry, template version contract, renderer or switching workflow found. |
| Visual builder / live preview | Missing | Existing project draft preview is not a portfolio design editor. |
| Conversational AI customization | Missing | No typed AI edit operations, chat history, reviewable design proposals or undo/redo workflow. |
| Portfolio revisions | Partial | Project content versions exist; no complete portfolio revision/publish pointer model. |
| Project publication | Implemented — static evidence | New project approval, transactional updates, owner overrides and unpublishing paths exist. |
| Customer static-site generation | Missing | Existing Next.js public portfolio is the owner's application; no per-customer static build/export pipeline found. |
| Customer hosting / deployment | Missing | No provider adapter, customer deploy history, deployment rollback or custom-domain routing found. |
| Usage metering / billing | Missing | No subscriptions, entitlements, tenant usage accounting or billing integration found. |
| Quality / beauty review automation | Missing / manual | CI quality checks exist; no automated template visual-review or cross-viewport beauty-review gate found. |

## 3. Authentication findings

Current source paths:
- `src/app/api/auth/github/route.ts`
- `src/app/api/auth/github/callback/route.ts`
- `src/lib/auth/github-oauth.ts`
- `src/lib/auth/session.ts`
- `src/app/sign-in/page.tsx`

The current `update-dev` source uses GitHub OAuth with a random state value stored in an HTTP-only cookie, state validation on callback, token exchange, GitHub identity retrieval, and a configured GitHub numeric owner ID check. It then issues an encrypted seven-day owner session.

This is materially different from the email-only flow described in the older production-readiness audit. The email request route currently returns an error and does not mint a session. The old audit must be corrected before being used as a current-state checklist.

This is still not customer authentication:
- Only one configured GitHub identity is authorized.
- There is no user/account table or registration flow.
- There is no verified email/account recovery lifecycle.
- GitHub login identity and GitHub App repository installation are distinct concerns and must remain distinct in the SaaS model.

## 4. Database and tenancy findings

Current schema: `src/lib/db/schema.ts`  
Migrations: `drizzle/0000_initial_persistence.sql` through `drizzle/0009_owner_login_challenges.sql`

Current domain tables include:
- `owner_login_challenges`
- `github_installations`
- `repositories`
- `projects`
- `repository_snapshots`
- `ai_generation_runs`
- `project_content_versions`
- `project_overrides`
- `webhook_deliveries`
- `background_jobs`
- `sync_runs`
- `owner_audit_events`

The schema is explicitly single-owner oriented:
- No `users`, `workspaces`, `workspace_memberships`, or `portfolios` tables.
- No tenant/workspace ownership column on customer-owned records.
- One active installation per GitHub account is enforced as a global account-level constraint.
- Repository identity and project slug constraints are global rather than workspace-scoped.
- Audit actor identity is a GitHub numeric ID, not a first-class application user.
- Jobs and webhook records do not carry a workspace security context.

Do not simply add a nullable `workspace_id` to selected tables. The SaaS schema needs tenant ownership, composite tenant-safe relationships, scoped uniqueness, trusted workspace resolution, tenant-aware jobs and webhook routing, and a deliberate migration of the current owner's data.

PostgreSQL RLS is appropriate as defense in depth, but it must be designed with the server-side connection/transaction model and background worker execution. RLS must not become a substitute for explicit application authorization.

## 5. GitHub and job-processing findings

Current source paths:
- `src/lib/github/app.ts`
- `src/lib/github/inventory.ts`
- `src/lib/github/content.ts`
- `src/lib/jobs/github.ts`
- `src/app/api/webhooks/github/route.ts`
- `src/app/api/internal/github/worker/route.ts`
- `src/app/api/cron/github-reconcile/route.ts`

The existing system already provides a useful base:
- Read-only GitHub App access.
- Repository pagination and immutable repository ID mapping.
- Webhook signature verification and delivery deduplication.
- Durable job records with dedupe keys, retries, leases and recovery.
- Repository metadata and README evidence snapshots.
- Private repository consent checks.
- New-project review before first publication.
- Transactional publication and retention of the last known-good project version.

Important limitation: the current queue is GitHub-specific. AI project generation executes as part of repository-content processing rather than through a general portfolio-generation job model. SaaS will need tenant-scoped job ownership, explicit AI generation requests, portfolio publishing jobs, cancellation/stale-result protection, per-tenant concurrency and budget enforcement.

The December 6 production-readiness document reports source fingerprinting across README SHA, metadata hash, prompt version and schema version. The current content worker uses this composite fingerprint to avoid redundant successful analysis. This is stronger than the older November audit, which described metadata-only invalidation as a defect. Do not reopen that old finding without reproducing it against current source.

## 6. AI system findings

Current source paths:
- `src/modules/intelligence/analyze-repository.ts`
- `src/modules/intelligence/schemas.ts`
- `src/lib/ai/openrouter.ts`
- `src/lib/github/content.ts`

The AI contract is intentionally narrow and reasonably constrained:
- Input is bounded repository metadata and selected README evidence.
- Repository text is treated as untrusted input.
- Output is validated with Zod.
- Evidence references must resolve to supplied evidence IDs.
- AI cannot approve or publish a project.
- AI does not write application source code or execute repository code.

The generated profile schema contains project-level fields only. It is not a portfolio document schema.

Required future AI architecture:
1. Versioned portfolio content schema.
2. Explicit profile intake for facts that GitHub cannot establish.
3. Portfolio-level generation job with visible progress and result state.
4. Evidence and provenance on factual claims.
5. Typed, allowlisted edit operations for AI customization.
6. Draft revisions, optimistic concurrency and manual-edit precedence.
7. Cancellation, retry, stale-result rejection and generation budgets.
8. Prompt-injection, unsupported-claim, malformed-output, timeout and provider-failure tests.

Do not solve discoverability by merely adding a button that triggers the existing repository analyzer. The product needs a real portfolio-generation workflow.

## 7. Test and CI findings

Current test files:
- `tests/ai-error-code.test.mjs`
- `tests/github-oauth-security.test.mjs`
- `tests/request-origin.test.mjs`
- `tests/source-fingerprint.test.mjs`

CI workflow: `.github/workflows/ci.yml`

CI currently runs dependency installation, production dependency audit, lint, TypeScript typecheck, Node regression tests and production build.

The four test files cover focused helper behavior. They do not establish end-to-end correctness of the GitHub worker, webhook processing, authentication/session lifecycle, publication transactions or privacy revocation. The older December 6 audit says three test files; the current tree contains four, so update that count.

Priority test additions before SaaS schema work:
- Session encryption, expiry, tampering, owner binding and logout.
- Auth callback failures and OAuth replay/state edge cases.
- Webhook HMAC, invalid body, duplicate/out-of-order delivery.
- Job idempotency, concurrent claims, expired leases, retry exhaustion.
- Private-consent revocation racing with in-flight AI work.
- Source fingerprint invalidation and failed-run retry behavior.
- Evidence provenance, unsupported claims, prompt injection and malformed model output.
- First publication approval, automatic update, override precedence and last-known-good preservation.
- Curated content migration parity and duplicate prevention.

Runtime CI/test/build/database/browser execution was not possible in this audit environment. Do not mark those flows **Verified** until the relevant automated or manual evidence is available.

## 8. Documentation drift

The following documents need reconciliation:
- `docs/PRODUCTION_READINESS_AUDIT.md`: authentication description and test-file count are stale relative to current `update-dev`.
- `docs/ENGINEERING_AUDIT.md`: dated November 29 and contains findings superseded by later source changes.
- `docs/PRD.md` and `docs/BUILD_PLAN.md`: describe the approved personal-first product, not the full SaaS product.
- `docs/SAAS_PRODUCT_BLUEPRINT.md`: contains the target SaaS architecture and should be treated as the strategic target, not evidence that features exist.
- `docs/SAAS_FEATURE_REGISTRY.md`: should remain the single status index and link to this evidence-backed audit.

Keep the personal-first requirements as historical/current-product context. Do not rewrite them to imply that SaaS capabilities already exist.

## 9. Recommended implementation order after Phase 0

1. Refresh the feature registry and current engineering audit with evidence from this review.
2. Close the highest-risk current-product test gaps and verify the existing flows in staging.
3. Approve the identity, workspace, portfolio and authorization architecture.
4. Design the expand/contract migration and current-owner data import.
5. Implement tenant foundation and cross-tenant tests.
6. Make GitHub installation, repository records, webhook routing and jobs workspace-scoped.
7. Build complete AI portfolio generation.
8. Build CMS and versioned template renderer.
9. Build visual builder and typed conversational editing.
10. Build static generation, export and one publishing integration.
11. Add safe continuous updates, observability, usage limits and visual quality gates.
12. Add billing and commercial launch controls.

## 10. Phase 0 exit criteria

Phase 0 is complete only when:
- Every feature registry status has code evidence or is explicitly marked unverified.
- Stale documentation is reconciled.
- Current-product critical test gaps are prioritized.
- Identity and tenant architecture decisions are documented.
- Tenant migration and data-preservation strategy is reviewed.
- No production schema, data, configuration or deployment has been changed.
