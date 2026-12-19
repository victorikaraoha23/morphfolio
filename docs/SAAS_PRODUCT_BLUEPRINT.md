# MorphFolio SaaS Product & Engineering Blueprint

**Status:** Approved strategic direction; implementation gated by production hardening  
**Product:** AI portfolio builder with GitHub-powered project intelligence  
**Current production product:** Single-owner personal portfolio  
**Target product:** Secure multi-tenant SaaS for developers and technical creators

## 1. Product vision

MorphFolio helps a developer create, customize, publish, and continuously maintain a professional portfolio website without needing to build or maintain the website manually.

The central experience is an inbuilt AI portfolio builder. A user can either:
- Start with AI and describe the portfolio they want.
- Start from a MorphFolio template and customize it.
- Later, import a supported user-created template.

Users can chat with the builder to change design, layout, sections, typography, colors, content, and page structure. A live preview shows proposed changes before publication.

GitHub integration is the product differentiator: users connect their GitHub account, choose repositories, and let MorphFolio analyze repository metadata and README evidence to draft project profiles and keep approved project information current.

## 2. Product principles

1. **AI builder first:** conversational portfolio creation and editing are the central product experience.
2. **GitHub intelligence:** repository discovery and evidence-based project updates reduce manual portfolio maintenance.
3. **Templates are starting points:** users can customize beyond the initial template; changing templates must not destroy portfolio content.
4. **Structured, reversible edits:** AI proposes validated changes to structured portfolio data, never arbitrary executable production code.
5. **User control:** users choose what is public, which repositories are included, and whether AI changes publish automatically or require review.
6. **Tenant isolation by design:** no customer data, GitHub installation, AI history, billing record, domain, or portfolio may leak across tenants.
7. **Keep the current portfolio working:** the existing personal portfolio remains the first reference tenant/customer and must not be disrupted during migration.
8. **Modular monolith:** keep the current Next.js + Neon + Drizzle foundation unless measured requirements justify a separate service.
9. **No premature launch:** subscriptions and public signup come after authentication, isolation, publishing, abuse controls, and recovery are verified.

## 3. Primary user journey

1. Visitor creates an account using a verified authentication flow.
2. User creates a portfolio and chooses either **Start with AI** or **Choose a template**.
3. MorphFolio asks for professional basics: name, role, biography, skills, experience, links, and preferred visual direction.
4. User optionally connects GitHub through a least-privilege GitHub App installation.
5. User selects repositories to import; private repositories remain excluded from public publishing and external AI analysis unless the user explicitly opts in.
6. AI generates a first portfolio draft and project profiles using evidence-backed content.
7. User edits through chat, direct controls, or section-level editing while seeing a live preview.
8. User previews desktop/mobile layouts, reviews changes, and publishes.
9. GitHub webhooks and scheduled reconciliation detect repository changes. MorphFolio drafts updates and follows the user's per-project publishing policy.
10. User can inspect history, revert a change, disconnect GitHub, export content, or delete the account.

## 4. Product surfaces

### 4.1 Customer workspace
- Overview: portfolio status, visitors/analytics where enabled, GitHub sync health, AI usage, and recent activity.
- Portfolio builder: AI conversation, live preview, responsive viewport controls, undo/redo, and version history.
- Content manager: profile, projects, skills, experience, education, services, contact links, and custom sections.
- GitHub manager: installation state, repository selection, sync status, project drafts, private-content consent, and per-project auto-update/review controls.
- Design library: templates, saved styles, reusable sections, and supported custom imports.
- Publishing: preview, publish/unpublish, SEO/social metadata, custom domains, and deployment status.
- Account: identity, security, connected apps, export/delete, plan, invoices, and usage.

### 4.2 Public portfolio
- Fast, responsive, crawlable pages.
- Stable URLs, custom domains on eligible plans, sitemap and metadata.
- Safe rendering of user and AI content.
- Public pages expose only explicitly published and eligible content.
- Template switching preserves content and URLs wherever possible.

### 4.3 Platform operations
- Tenant-safe admin/support tooling with audited access.
- Queue and webhook health, AI provider health, cost/usage controls, deployment health, and abuse signals.
- No support/admin access to private repository content or user AI conversations by default.

## 5. AI portfolio builder contract

The builder is an agentic conversational interface backed by a constrained portfolio-editing API.

### Allowed operations
- Create, update, reorder, hide, or remove allowlisted sections.
- Change validated theme tokens and layout settings.
- Generate or revise profile and project copy.
- Select from approved components and template variants.
- Suggest responsive, accessibility, and SEO improvements.
- Explain proposed changes and identify affected pages.

### Forbidden operations
- Arbitrary server-side code execution.
- Direct writes to application source files or deployment configuration.
- Access to secrets, environment variables, other tenants, or unrestricted database queries.
- Publishing private GitHub content.
- Inventing work history, credentials, customer claims, metrics, revenue, or project features.
- Silently changing user-authored facts or overriding locked fields.

### Edit lifecycle
1. Interpret user request and load only the current tenant's portfolio context.
2. Produce a typed change plan / JSON Patch against a versioned portfolio schema.
3. Validate operation paths, component allowlist, content limits, URLs, theme tokens, and tenant ownership.
4. Save a draft revision and render an isolated preview.
5. Show a diff/summary; user can accept, reject, or refine.
6. Publish only under the user's explicit publish policy.
7. Keep immutable revision history and provide rollback.

AI edits must use optimistic concurrency/version checks so simultaneous chat and manual edits cannot silently overwrite each other.

## 6. Template and composition system

Templates are presentation packages over a shared, versioned portfolio content model.

A template may define:
- Page layouts and responsive breakpoints.
- Approved section/component composition.
- Theme tokens, typography scale, spacing, and motion preferences.
- Section variants and navigation structure.
- Template metadata, preview images, version, author, license, and compatibility range.

Template changes must not own or overwrite user content. A user can switch templates without losing project records, biography, skills, experience, or SEO data.

### Template distribution stages
1. MorphFolio-maintained first-party templates.
2. Curated third-party templates with review and licensing checks.
3. User-created templates using a declarative schema and approved component registry.
4. Supported import tooling for compatible templates.

Do not execute arbitrary uploaded JavaScript/React code in the main application runtime. Custom templates must use a safe declarative format or a separately designed, isolated build/sandbox process with security review.

## 7. SaaS architecture direction

Retain a modular monolith initially:
- Next.js App Router for customer workspace, public portfolio rendering, and API routes.
- Neon PostgreSQL for durable state.
- Drizzle ORM and forward-only migrations.
- GitHub App + webhooks for repository integration.
- Durable PostgreSQL-backed jobs for sync, AI generation, publishing, and domain operations.
- Vercel AI Gateway behind a model abstraction for structured AI tasks.
- Vercel for application hosting and preview/production deployments.
- Object storage for user-uploaded media and template assets when introduced.
- A billing provider selected after pricing and launch geography are confirmed.

Do not split into microservices before traffic, operational complexity, or scaling evidence requires it.

## 8. Tenant and identity model

The current single-owner schema is not SaaS-ready. Before public signup, design a tenant boundary and apply it consistently.

Initial SaaS concepts:
- `users`: authenticated human identities.
- `workspaces`: tenant/security boundary; initially one personal workspace per user.
- `workspace_memberships`: user role and membership lifecycle, enabling future collaborators.
- `portfolios`: one or more portfolio sites owned by a workspace.
- `portfolio_revisions`: immutable versions and publish pointers.
- `portfolio_sections` / structured portfolio content: editable content independent of templates.
- `templates` / `template_versions`: approved presentation packages.
- `github_installations` and `repositories`: installation and repository ownership scoped to a workspace.
- `ai_conversations`, `ai_messages`, and `ai_edit_operations`: scoped to a portfolio/workspace with retention controls.
- `domains`: verified domain ownership and domain-to-portfolio mapping.
- `subscriptions`, `usage_events`, and `entitlements`: plan limits and metering.
- `audit_events`: security-relevant actions and sensitive access history.

### Isolation requirements
- Every tenant-owned row has a non-null workspace/tenant identifier.
- Use composite foreign keys or equivalent constraints to prevent cross-tenant relationships.
- All tenant-scoped queries require an authenticated workspace context; never accept a tenant ID from the browser as authorization.
- Enforce isolation in application services and add PostgreSQL Row-Level Security as defense in depth, with a documented server transaction context.
- Use least-privilege database roles. No browser receives database credentials.
- Test cross-tenant read, update, delete, search, export, background-job, webhook, AI-context, and custom-domain access.
- Background jobs carry tenant IDs and revalidate ownership when claimed and before writes.
- GitHub webhook deliveries resolve installation -> workspace from trusted persisted installation records, never from user-supplied payload ownership.
- Public rendering resolves a verified hostname/slug to one published portfolio and queries only that portfolio's public revision.

Do not retrofit tenant IDs into production tables in one destructive migration. Use expand/contract migrations, backfills, parity checks, and a reversible rollout plan.

## 9. GitHub multi-user model

- Each workspace can connect one or more GitHub App installations according to product limits.
- OAuth is used only for user identity/authorization where needed; repository access is through the GitHub App installation token.
- Request only required read permissions and webhook events.
- Support installation create, suspend, resume, repository selection, permission changes, uninstall, and access revocation.
- Preserve immutable GitHub repository IDs and tenant-scoped uniqueness.
- Public repositories may be analyzed under the user's configured policy; private/internal README content requires explicit per-repository consent and clear external-AI disclosure.
- New projects require first-publication approval by default.
- Existing projects can use per-project auto-update or review-before-publish settings.
- Metadata, README, prompt, and schema fingerprints determine whether analysis is needed.
- Use per-tenant and per-repository cooldowns, concurrency limits, retry caps, and AI budgets.
- Disconnect and account deletion must stop queued work and apply a documented data-retention/deletion policy.

## 10. Security and trust requirements

Before public beta:
- Replace the current low-assurance configured-email owner sign-in with verified, rate-limited customer authentication and secure session lifecycle.
- Add account recovery, session revocation, MFA/passkey support or an equivalent security roadmap, and login abuse controls.
- Enforce CSRF/origin protection on every browser mutation and rate-limit authentication, AI, publishing, domain, and webhook endpoints appropriately.
- Verify GitHub webhook signatures, delivery deduplication, body limits, and tenant installation mapping.
- Add tenant isolation tests and database RLS policy tests.
- Keep all secrets server-side; rotate and scope credentials.
- Validate uploads, URLs, HTML/Markdown rendering, and custom-domain ownership.
- Treat GitHub content and user-provided content as untrusted prompt-injection input.
- Add privacy disclosures, data export/deletion, consent revocation, and retention rules.
- Add security headers, dependency scanning, secret scanning, audit logging, and incident response procedures.
- Never claim production readiness based only on a successful build.

## 11. Reliability, observability, and cost controls

- Durable jobs with idempotency keys, leases, bounded retries, dead-letter visibility, and recovery.
- Separate webhook receipt, repository sync, AI generation, portfolio revision, and publish outcomes.
- Structured redacted logs with request, tenant, job, and trace correlation IDs.
- Error monitoring and alerting for 5xx rates, queue age, failed jobs, webhook failures, database errors, AI provider failures, and deployment health.
- Health checks for application, database, GitHub App, AI gateway, and worker pipeline.
- Backups, restore drills, migration rollback strategy, and data export.
- Per-user/tenant AI token and cost budgets, rate limits, concurrency caps, and abuse detection.
- Graceful provider failure: existing portfolio remains available and last-known-good revision remains published.

## 12. Phased delivery and release gates

### Phase 0 — Current-product stabilization
- Re-audit current code and production behavior; refresh stale audit documentation.
- Complete owner auth, CSRF, webhook, queue, fingerprint, privacy, and publication reliability tests.
- Fix confirmed P1/P2 defects.
- Complete curated project migration only after owner content parity and duplicate checks.
- Add operational health signals, alerts, backup/restore verification, and production smoke tests.
- Gate: all critical flows pass in production; no known critical/high security issue; recovery and rollback demonstrated.

### Phase 1 — SaaS foundation design
- Approve identity provider and account lifecycle.
- Approve workspace/tenant model and authorization matrix.
- Design tenant-scoped schema, RLS, migrations, data retention, and billing entitlements.
- Threat-model GitHub installation mapping, public rendering, AI context, uploads, domains, and admin support.
- Gate: architecture/security review and tenant-isolation test plan approved.

### Phase 2 — Multi-tenant foundation
- Verified customer auth and sessions.
- Workspaces, memberships, portfolios, role checks, tenant-scoped persistence.
- Tenant-safe public portfolio routing and private workspace.
- Import the current owner portfolio into a dedicated workspace as the first tenant.
- Gate: cross-tenant isolation suite passes.

### Phase 3 — GitHub SaaS integration
- Per-workspace GitHub App installations.
- Repository selection, webhook routing, sync jobs, AI drafts, per-project publishing policy.
- Per-tenant quotas, cost controls, retries, and consent.
- Gate: independent users can connect/disconnect and sync without cross-tenant effects.

### Phase 4 — AI portfolio builder
- Typed portfolio schema and component registry.
- AI-first onboarding and template-first onboarding.
- Conversational edit operations, live preview, revisions, undo/redo, and publish controls.
- Safe rendering and prompt-injection tests.
- Gate: edits are validated, reversible, tenant-scoped, and never silently published outside policy.

### Phase 5 — Template ecosystem
- First-party templates and design system.
- Template versioning and compatibility.
- Manual customization and AI customization.
- Curated third-party submissions and licensing workflow.
- Safe declarative user-template import.
- Gate: template switching preserves content and URLs; unsupported code cannot execute.

### Phase 6 — Commercial readiness and public beta
- Billing, entitlements, metering, plan limits, invoices, cancellation and grace periods.
- Subdomains and verified custom domains.
- Onboarding, product analytics, support, legal/privacy pages, terms, and data export/deletion.
- Load, accessibility, performance, security, backup/restore, and incident-response exercises.
- Gate: beta cohort readiness review; staged launch with rollback plan.

## 13. Definition of production-ready SaaS

MorphFolio is not production-ready SaaS until:
- Customer authentication is verified and recoverable.
- Tenant isolation is enforced and tested at database and application boundaries.
- Every public portfolio is isolated, correctly mapped, and publishable/rollbackable.
- GitHub installations and background jobs are tenant-safe and revocable.
- AI edits are constrained, evidence-aware, reversible, and governed by user publishing settings.
- Template changes preserve user content and cannot execute untrusted code.
- Billing and usage limits are enforced server-side.
- Monitoring, backups, restore drills, support workflows, privacy controls, and incident response exist.
- Automated CI covers critical application, integration, security, and migration paths.
- A staged public beta has passed its release gates.

## 14. Decisions intentionally deferred

- Final authentication vendor.
- Billing provider and exact plans/prices.
- Launch domain/subdomain strategy.
- Object storage vendor.
- Whether custom template imports use a declarative format only or a separately isolated build system.
- Exact free/pro/premium entitlements and AI usage allowances.
- Public template marketplace revenue share.

These decisions should be made when the relevant phase is ready, not guessed during the initial hardening work.
