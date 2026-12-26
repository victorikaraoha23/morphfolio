# MorphFolio — Build Plan

> **Architecture transition:** This is the historical GitHub-first build plan. The current product priorities and migration sequence are defined in [Product Vision](PRODUCT_VISION.md) and [AI Builder Architecture](AI_BUILDER_ARCHITECTURE.md).


**Product:** AI-powered, GitHub-synchronized personal developer portfolio  
**Current operating model:** One owner, one GitHub account, private owner workspace, public portfolio  
**Delivery:** Work on update-dev; pull requests to main; never merge without owner approval

## Milestone 0 — Product and architecture baseline
- [x] Confirm GitHub is the source of truth for repository identity, README, metadata, and lifecycle.
- [x] Confirm new repositories require first-publication approval.
- [x] Confirm validated updates to already-published projects may publish automatically.
- [x] Confirm owner overrides take precedence over AI-generated fields.
- [x] Confirm private repositories are never public and private README content is not sent to external AI by default.
- [x] Confirm no public signup or multi-tenant SaaS in this phase.
- [x] Document modular-monolith, GitHub App, PostgreSQL, Drizzle, durable queue, and AI architecture.
- [x] Implement the approved architecture and initial persistence schema.

## Milestone 1 — Repository foundation and data model
- [x] Add PostgreSQL connection and Drizzle configuration/migrations.
- [x] Implement installation, repository, project, evidence snapshot, AI run, content version, override, webhook delivery, sync run, and owner audit tables.
- [x] Add repository/project state enums, unique constraints, and indexes.
- [x] Implement transactional publication operations (first approval, validated automatic update, and safe unpublishing).
- [x] Add a server-only public data-access layer and published-project queries; owner-only queries remain pending.
- [x] Add a manually triggered, rollback-only Neon verification suite for schema, publication approval, repository visibility, private README retention, cross-project version isolation, webhook idempotency, and transactional publication transitions.
- [ ] Add application-level tests for overrides, transactional publication, and last-known-good behavior.
- [x] Add an owner-approved migration workflow for the six curated projects, matched by verified immutable GitHub repository IDs; preserve their full presentation content and stable slugs in published database versions.
- [ ] Execute the six-project import from the owner workspace after confirming all repositories are present and eligible in the connected installation.

## Milestone 2 — GitHub App connection and repository discovery

- [x] Add server-only GitHub App JWT signing, installation-token exchange/cache, and paginated repository discovery client.
- [x] Document least-privilege GitHub App setup and credential handling in `docs/GITHUB_APP_SETUP.md`.
- [ ] Configure the existing GitHub App with Metadata read and Contents read/write permissions. Runtime source-sync tokens remain read-only; publishing tokens are restricted to one destination repository. Configure the webhook URL, secret, and event subscriptions before enabling production delivery.
- [x] Implement pilot owner-email allowlist sign-in, encrypted session cookie, and numeric GitHub owner binding (no email delivery or verification).
- [x] Implement authenticated install redirect, state-checked callback, GitHub-side installation ownership/permission verification, and Neon persistence.
- [x] Implement disconnect/revocation flow.
- [x] Generate installation tokens server-side with short-lived App JWTs and expiring in-process token caching.
- [x] Enumerate all accessible repositories with 100-item pagination and response validation.
- [x] Persist repository inventory by immutable GitHub repository ID, including visibility, default branch, archived/fork/disabled state, and metadata hash.
- [x] Reconcile repositories removed from the installation as inaccessible and unpublish their linked projects while retaining historical content.
- [x] Add owner-authenticated manual repository inventory sync endpoint and enqueue eligible README processing.
- [x] Discover private repositories but never publish them; require explicit per-repository opt-in before private README content is sent to AI.
- [x] Add owner repository list, include/exclude controls, and manual sync UI.

## Milestone 3 — Webhook ingress and durable synchronization
- [x] Verify webhook HMAC signatures against bounded raw request bodies.
- [x] Deduplicate GitHub delivery IDs.
- [x] Persist minimal event metadata and enqueue durable PostgreSQL-backed jobs.
- [x] Handle repository create/edit/rename/archive/unarchive/delete/publicize/privatize and installation repository changes through authoritative installation inventory refresh.
- [x] Handle default-branch push events; fetch the selected README and skip AI when its blob SHA is unchanged.
- [x] Coalesce queued events per installation and make inventory jobs idempotent.
- [x] Implement scheduled reconciliation for missed webhooks and permission changes.
- [x] Unpublish projects on installation removal, privatization, disabled status, or access loss.
- [x] Preserve stable repository identity across renames using immutable GitHub repository IDs.

## Milestone 4 — AI project content generation
- [x] Reuse the existing strict repository profile schema for evidence-backed project drafts (full case-study expansion remains future work).
- [x] Build bounded README and repository-description evidence packets with stable IDs; cap README payloads at 200 KB.
- [x] Persist prompt/schema versions, source commit and README SHAs, snapshots, and evidence references.
- [x] Validate generated profile fields and reject unknown evidence references.
- [x] Include missing-information reporting and featured-candidate suggestions in the generated profile.
- [x] Cache by a source fingerprint covering README SHA, repository metadata hash, prompt version, and schema version; apply a 30-second model timeout, bounded queue retries, and safe provider error handling.
- [x] Add a workspace monthly generation-count cap and same-input cooldown. This is not a dollar/token spend cap.
- [ ] Add verified dollar/token spend tracking only if a real spending ceiling is required.
- [x] Add per-repository private/internal README opt-in with explicit external-AI disclosure; revocation scrubs source excerpts, AI output, and AI-generated versions.
- [ ] Test prompt injection, unsupported claims, invalid JSON, unknown evidence IDs, provider failure, and oversized README input.

## Milestone 5 — Approval and publication lifecycle
- [x] Create pending-review drafts for newly discovered, eligible repositories; preserve the existing six manually curated static projects.
- [x] Implement owner approve/edit/reject/exclude actions with transactional first-publication approval.
- [x] Persist owner-edited profile fields as field-level overrides and support per-field reset to the original AI-generated value.
- [x] Support automatic promotion of validated README-driven versions for already-published database-backed projects.
- [x] Merge allowlisted owner field overrides over generated fields; keep featured/order/publication controls owner-controlled.
- [x] Use transactional publication functions to promote validated versions while retaining the last known-good version on failure.
- [x] Add per-project automatic-update pause/resume controls.
- [x] Add audit records for first publication, draft rejection, and owner edits; granular override reset audit remains pending.

## Milestone 6 — Owner workspace
- [x] Build an owner overview dashboard with GitHub connection status, repository/review/job/AI metrics, recent syncs, and audit activity.
- [x] Add consistent owner navigation, email identity display, and sign-out.
- [x] Repository inventory, visibility, inclusion/exclusion, and last-sync status (existing repository manager).
- [x] Pending project review with source evidence, editable profile JSON, and a rendered content preview.
- [x] Add a validated owner profile editor that persists field-level overrides and supports resetting individual fields to generated values.
- [x] Add an owner-controlled English/French/Spanish output-language setting for generated static portfolio interface labels.
- [x] Dashboard sync history, failed-job visibility, and owner-triggered retry actions.
- [x] Require owner-session authorization on owner pages and API operations.
- [x] Accessible responsive interface consistent with public design system.
- [x] Add human-readable failed-job details, bounded transient retries, manual retry, and terminal failed-job recovery controls (up to eight attempts).
- [x] GitHub disconnect/revocation through the App JWT uninstall endpoint, with local inventory invalidation and safe unpublishing.

## Milestone 7 — Dynamic public portfolio
- [x] Add a server-side portfolio service that prioritizes published database projects and preserves unmatched legacy curated entries until verified migration.
- [x] Preserve existing manually curated project content when a matching database project is read.
- [x] Render database-backed projects only through the public eligibility view; retain the pre-existing curated catalogue pending owner-approved migration.
- [x] Preserve stable curated slugs during owner-approved migration and bind records to immutable GitHub repository IDs.
- [ ] Verify repository rename behavior end-to-end using the connected GitHub App and confirm stable identity, updated URL/slug behavior, and no duplicate projects.
- [x] Add project last-synchronized information to generated static portfolios using the latest successful sync timestamp from selected, eligible repositories; omit it when no timestamp exists.
- [x] Ensure project search, categories, featured selection, supported locale labels, metadata, and sitemap use published portfolio data.
- [x] Implement idempotent migration of curated projects into the portfolio CMS, preserving owner-authored case-study content and existing CMS edits; link by immutable GitHub repository identity and exclude ineligible sources.
- [ ] Run the migration for the six curated projects after owner approval.
- [ ] Verify migrated records render without duplicate legacy entries and preserve case-study details and translations.
- [ ] Keep About, Services, Resume, Contact, and other owner-authored profile data owner-maintained.

## Milestone 8 — Reliability, privacy, and quality
- [ ] Test webhook duplicates, delayed/out-of-order events, missed events, and reconciliation.
- [ ] Test GitHub rate limits, token expiry, app uninstall, permission loss, private/deleted repositories, and repository rename.
- [ ] Test AI failure and database transaction rollback without losing last-known-good content.
- [ ] Test owner authorization, CSRF, webhook signatures, secret handling, and private content isolation.
- [ ] Test cost limits, retry caps, job concurrency, and event coalescing.
- [ ] Complete accessibility, responsive, performance, SEO, and cross-browser audits.
- [ ] Run lint, typecheck, unit/integration tests, and production build.

## Milestone 9 — Release
- [ ] Configure production GitHub App callback/webhook URLs and least-privilege permissions.
- [ ] Configure production database, migrations, CRON_SECRET, webhook secret/event subscriptions, AI provider, and server-side secrets.
- [ ] Run initial repository import and reconcile existing project content.
- [ ] Verify new-repository approval, README auto-update, deletion/private unpublishing, and recovery flows end-to-end.
- [ ] Verify public site and owner workspace on production.
- [ ] Document operations, backup/restore, disconnect, and incident recovery.

## Engineering audit follow-up

See [ENGINEERING_AUDIT.md](ENGINEERING_AUDIT.md) for current findings and verification evidence. Source fingerprinting and read-only inventory GET are implemented. Remaining priorities are database verification, lifecycle/runtime tests, full CSRF route coverage, safe public-data diagnostics, webhook abuse controls, production configuration checks, and the six-project migration.

## Future SaaS phase — Not in current scope
Multiple developers, multiple GitHub installations, tenant isolation, public registration, billing, quotas, customer onboarding, custom domains, and customer support are deferred until the personal product is validated.
