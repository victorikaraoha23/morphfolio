# MorphFolio — SaaS Feature Registry

**Product direction:** Multi-tenant AI-powered developer portfolio builder and publishing platform.  
**Current baseline:** Personal-first, single-owner application. Preserve existing behavior while evolving it into a SaaS.  
**Purpose:** Authoritative inventory of scope, implementation status, acceptance criteria and delivery order.

## Status definitions
- **Verified:** Implemented and supported by relevant tests or end-to-end evidence.
- **Implemented — verify:** Code exists, but current end-to-end behavior or test coverage is not established.
- **Partial:** Some workflow exists; important parts are missing.
- **Not implemented:** No meaningful implementation exists.
- **Decision needed:** Product/architecture decision required.
- **Deferred:** Outside the first commercial release.

A route, button, schema or document alone does not make a feature complete.

## Current evidence and architecture references

- `docs/SAAS_CODE_AUDIT.md` records the source-level implementation inventory and known test gaps. Its findings are static evidence, not a claim that runtime flows were re-tested.
- `docs/SAAS_ARCHITECTURE_DECISIONS.md` records the recommended SaaS identity, workspace, tenant-isolation, GitHub integration, job and AI-content architecture. Decisions marked as pending require review before implementation.
- `docs/SAAS_TENANT_MIGRATION_PLAN.md` defines the expand/backfill/validate/enforce migration sequence. It is a design only; no migration has been created or executed.

Keep this registry as the status index. Update feature statuses only when code evidence and relevant tests support the change.

## Product promise
A developer creates an account, connects GitHub, selects repositories, lets MorphFolio understand their work, generates a complete portfolio, customizes it manually or through AI, previews and approves changes, publishes a static website, and keeps it current as their work evolves.

GitHub remains read-only for source-repository intelligence. AI generates validated content/configuration, not arbitrary application code. Customers retain ownership and can export their portfolio.

## 1. Current implementation inventory

| Capability | Status | Notes |
|---|---|---|
| Next.js public portfolio | Implemented — verify | Home, about, projects, services, resume and contact routes exist. |
| Owner-only authentication | Implemented — verify | Single-owner pilot auth; unsuitable for public SaaS. |
| Owner dashboard | Implemented — verify | Guided setup dashboard, repository, review, CMS, publishing and separate activity/diagnostics surfaces exist; browser usability verification remains pending. |
| GitHub App installation | Implemented — verify | Separate staging and production configuration exists. |
| Repository discovery and sync | Implemented — verify | Inventory and repository management exist. |
| README/evidence processing | Implemented — verify | Bounded README processing documented. |
| Webhooks and deduplication | Implemented — verify | Webhook ingress and durable jobs exist. |
| Scheduled reconciliation | Implemented — verify | Cron/reconciliation flow exists. |
| Private-repository consent | Implemented — verify | Consent/revocation documented; race-condition tests remain. |
| Durable PostgreSQL job queue | Implemented — verify | Queue, leases, retries and worker routes exist. |
| AI project-profile generation | Partial | Limited project profile, not full portfolio generation. |
| Draft review and publication approval | Implemented — verify | Review and publication paths exist. |
| Owner field overrides | Implemented — verify | Field overrides exist; test/audit gaps remain. |
| Multi-tenant accounts/workspaces | Not implemented | Current authorization and schema are single-owner. |
| Complete portfolio CMS | Partial | Project review/overrides exist; full structured content management does not. |
| Template library and builder | Partial | One Folio Editorial static template and immutable revision preview exist; no multi-template registry, visual builder or customer template switching. |
| Conversational customization | Not implemented | No structured AI edit/preview/approval workflow. |
| Owner static-site publishing | Implemented — verify | GitHub Pages publishing API, selected destination, isolated morphfolio-site branch, ownership marker, compare-and-swap ref update, deployment history and rollback exist. Pages source selection remains a one-time manual GitHub settings step; staging end-to-end proof is still required. |
| Billing and metering | Not implemented | Defer until core value works. |

## 2. Accounts, identity and workspaces

| ID | Feature | Priority | Status | Acceptance criteria |
|---|---|---|---|---|
| ACC-01 | Registration, secure sign-in and recovery | P0 | Not implemented | User can register, verify, sign in/out and recover access. |
| ACC-02 | Account profile/preferences | P0 | Partial | User manages identity, locale and preferences. |
| ACC-03 | Tenant/workspace data model | P0 | Not implemented | Every customer-owned record is tenant-scoped; cross-tenant access denied at data layer. |
| ACC-04 | Workspace roles/invitations | P2 | Deferred | Roles preserve tenant isolation. |
| ACC-05 | First-run onboarding | P0 | Partial | The owner-only workspace now has a four-step progress flow for GitHub, portfolio content, preview and publishing. This is not public customer onboarding. |
| ACC-06 | Account export/deletion | P0 | Not implemented | Export content and request deletion with defined retention. |
| ACC-07 | Session/device management | P1 | Not implemented | User can inspect and revoke sessions. |

## 3. GitHub and repository intelligence

| ID | Feature | Priority | Status | Acceptance criteria |
|---|---|---|---|---|
| GH-01 | Connect/disconnect GitHub | P0 | Implemented — verify | Installation belongs to authenticated tenant; disconnect revokes it. |
| GH-02 | Repository discovery/selection | P0 | Partial | Browse, search, include and exclude repositories. |
| GH-03 | Repository lifecycle sync | P0 | Implemented — verify | Create, rename, archive, restore, privatize, delete and access-loss reconcile correctly. |
| GH-04 | Bounded README/document extraction | P0 | Implemented — verify | Selected size-limited files only; never execute repository code. |
| GH-05 | Technology/framework detection | P1 | Partial | Detect from manifests/evidence with source references. |
| GH-06 | Project categorization | P1 | Partial | Suggested and user-editable categories. |
| GH-07 | Meaningful change detection | P0 | Partial | Relevant docs/metadata trigger analysis; irrelevant pushes do not. |
| GH-08 | Exclusion/re-enable | P0 | Implemented — verify | Exclusions persist across webhooks and reconciliation. |
| GH-09 | Private repository consent | P0 | Implemented — verify | Explicit consent before external AI; revocation prevents future persistence. |
| GH-10 | Evidence browser | P1 | Not implemented | Inspect evidence behind generated claims. |
| GH-11 | Sync health/recovery | P0 | Partial | Per-repository status, last sync, safe failure reason and retry. |

## 4. AI intelligence and generation

**Critical requirement:** AI generation must be an explicit, understandable workflow. It cannot remain an invisible background side effect users cannot find or control.

| ID | Feature | Priority | Status | Acceptance criteria |
|---|---|---|---|---|
| AI-01 | Generation orchestration/status | P0 | Partial | User starts generation and sees queued/running/success/failure plus safe retry. |
| AI-02 | Repository understanding | P0 | Partial | Structured project understanding grounded in selected evidence. |
| AI-03 | Project profile/case-study generation | P0 | Partial | Overview, problem, solution, capabilities, contribution, technologies and lessons where evidenced. |
| AI-04 | Developer bio/positioning | P0 | Not implemented | Editable drafts based on user facts and selected projects. |
| AI-05 | Skills/technical strengths | P1 | Not implemented | Suggested skills include evidence; user controls proficiency labels. |
| AI-06 | Experience/education/achievements | P1 | Not implemented | Draft only from explicit user facts; never infer credentials from repositories. |
| AI-07 | Portfolio structure recommendation | P0 | Not implemented | Recommend pages/sections from goals and available content. |
| AI-08 | Full portfolio generation | P0 | Not implemented | One guided action creates a coherent editable first draft. |
| AI-09 | Section-level regeneration | P0 | Not implemented | Regenerate one section without overwriting unrelated content/edits. |
| AI-10 | Conversational editing | P1 | Not implemented | Natural-language requests become validated change proposals. |
| AI-11 | Tone/audience/language controls | P1 | Not implemented | Select positioning, audience and supported locale. |
| AI-12 | Translation drafts | P2 | Not implemented | English/French/Spanish drafts preserve approved meaning. |
| AI-13 | Evidence/claim validation | P0 | Partial | Unsupported claims rejected, flagged or omitted; claims retain evidence. |
| AI-14 | Generation history | P1 | Partial | Inspect runs, output versions, status and safe error details. |
| AI-15 | Provider abstraction | P1 | Partial | Provider config stays server-side and out of customer-facing copy. |
| AI-16 | Usage budgets/cooldowns/rate limits | P0 | Partial | Per-user and operation limits prevent runaway spend/abuse. |
| AI-17 | Prompt-injection tests | P0 | Not implemented | Repository content cannot alter system behavior or disclose secrets. |
| AI-18 | Cancellation/stale-result protection | P1 | Not implemented | Stale jobs cannot overwrite newer approved content. |

## 5. Portfolio content management

| ID | Feature | Priority | Status | Acceptance criteria |
|---|---|---|---|---|
| CMS-01 | Structured profile editor | P0 | Partial | Edit identity, headline, bio, links and availability. |
| CMS-02 | Project manager | P0 | Partial | Edit, order, feature, hide and categorize projects. |
| CMS-03 | Skills manager | P1 | Not implemented | Add/edit/group skills and set confidence manually. |
| CMS-04 | Experience manager | P1 | Not implemented | Add roles, dates, responsibilities and evidence. |
| CMS-05 | Education/certifications | P1 | Not implemented | User controls qualifications and links. |
| CMS-06 | Achievements/testimonials | P2 | Deferred | User-supplied content with consent/verification. |
| CMS-07 | Social/contact links | P0 | Partial | Manage validated public links/contact destinations. |
| CMS-08 | Custom supported sections | P1 | Not implemented | Add sections without arbitrary executable code. |
| CMS-09 | Section visibility/ordering | P0 | Not implemented | Hide/reorder sections and preview result. |
| CMS-10 | Draft/published content states | P0 | Partial | Draft stays separate from live snapshot. |

## 6. Templates and portfolio builder

| ID | Feature | Priority | Status | Acceptance criteria |
|---|---|---|---|---|
| TMP-01 | Versioned template contract | P0 | Not implemented | Templates consume validated content/config schemas. |
| TMP-02 | Curated initial templates | P0 | Not implemented | Distinct responsive templates pass beauty/accessibility review. |
| TMP-03 | Template previews | P0 | Not implemented | Preview with customer content before selection. |
| TMP-04 | Theme customization | P1 | Not implemented | Configure supported colors, typography, density and layout. |
| TMP-05 | Section/layout configuration | P1 | Not implemented | Configure supported components without code injection. |
| TMP-06 | Template switching | P0 | Not implemented | Switch templates without content loss. |
| TMP-07 | Custom template import | P2 | Deferred | Imported templates pass sandbox/schema/security checks. |
| TMP-08 | Template marketplace | P3 | Deferred | Licensing, review, versioning and abuse controls. |

## 7. AI editing, preview and versioning

| ID | Feature | Priority | Status | Acceptance criteria |
|---|---|---|---|---|
| REV-01 | Portfolio preview | P0 | Not implemented | Render candidate content/template without publishing. |
| REV-02 | Responsive preview | P0 | Not implemented | Inspect desktop/tablet/mobile. |
| REV-03 | Structured AI change proposals | P0 | Not implemented | Validated operations identify affected fields and rationale. |
| REV-04 | Accept/reject changes | P0 | Partial | Explicit approval; rejected changes do not become active. |
| REV-05 | Immutable content revisions | P0 | Partial | Approved revisions are recoverable and attributable. |
| REV-06 | Diff/restore | P1 | Not implemented | Compare revisions and restore prior version. |
| REV-07 | Manual-edit precedence | P0 | Partial | AI never silently overwrites user-owned fields. |

## 8. Static generation, publishing and ownership

| ID | Feature | Priority | Status | Acceptance criteria |
|---|---|---|---|---|
| PUB-01 | Static site generator | P0 | Not implemented | Produce valid HTML/CSS/JS and optimized assets from approved content/template. |
| PUB-02 | Source export | P0 | Not implemented | Download complete usable source bundle. |
| PUB-03 | Customer-owned output repository | P1 | Decision needed | Ownership/permissions explicit; never reuse read-only source permissions. |
| PUB-04 | Hosting provider adapter | P0 | Not implemented | Provider isolated behind stable adapter. |
| PUB-05 | First hosting integration | P0 | Decision needed | Choose one commercially suitable provider and complete publish/update/delete. |
| PUB-06 | Deployment history/status | P0 | Not implemented | Inspect deployment result and recover from failure. |
| PUB-07 | Rollback | P1 | Not implemented | Restore prior successful deployment. |
| PUB-08 | Custom domains/SSL | P1 | Not implemented | Verify domain ownership and configure HTTPS safely. |
| PUB-09 | SEO/social metadata | P0 | Partial | Metadata, sitemap, robots, canonical and Open Graph output. |
| PUB-10 | Disconnect/transfer/deletion | P0 | Not implemented | Revoke MorphFolio access and retain/export or delete published site. |

## 9. Continuous updates and quality

| ID | Feature | Priority | Status | Acceptance criteria |
|---|---|---|---|---|
| AUTO-01 | Relevant repository change detection | P0 | Partial | Only meaningful changes trigger re-analysis. |
| AUTO-02 | Portfolio update proposals | P0 | Partial | User sees changes/reasons before publication unless explicitly enabling safe auto-update. |
| AUTO-03 | Manual edit protection | P0 | Partial | AI cannot silently replace user-owned fields. |
| AUTO-04 | Update notifications | P1 | Not implemented | Notify syncs, pending reviews and failures. |
| QUA-01 | Accessibility | P0 | Not implemented | Core templates/flows meet agreed WCAG 2.2 AA checks. |
| QUA-02 | Responsive/cross-browser | P0 | Not implemented | Templates pass viewport/browser regression tests. |
| QUA-03 | Performance budgets | P0 | Not implemented | Static output meets defined performance budgets. |
| QUA-04 | Broken-link/asset checks | P1 | Not implemented | Detect broken links and missing assets before deployment. |
| QUA-05 | Content quality checks | P1 | Not implemented | Surface repetition, vague claims, missing sections and unsupported statements. |
| QUA-06 | Beauty review gate | P0 | Not implemented | Every initial template/major visual revision receives documented human review across desktop/mobile and empty/loading/error states. |

## 10. SaaS operations, security and billing

| ID | Feature | Priority | Status | Acceptance criteria |
|---|---|---|---|---|
| OPS-01 | Tenant isolation | P0 | Not implemented | Every query/mutation enforces tenant ownership; adversarial cross-tenant tests fail closed. |
| OPS-02 | Secret handling | P0 | Partial | OAuth/provider secrets remain server-side, encrypted if persisted and absent from logs. |
| OPS-03 | Audit log | P0 | Partial | Sensitive account/GitHub/AI/content/publishing actions attributable. |
| OPS-04 | Rate limiting/abuse protection | P0 | Partial | Auth, sync, AI and public endpoints have appropriate limits. |
| OPS-05 | Job observability/dead-letter recovery | P0 | Partial | Inspect safe failure causes; retry/terminate without duplicate side effects. |
| OPS-06 | Backup/restore | P0 | Not implemented | Recovery procedure tested and documented. |
| OPS-07 | Privacy/retention controls | P0 | Partial | Customer can understand, export, revoke and delete stored source/generated content. |
| OPS-08 | Usage metering | P1 | Not implemented | AI, storage and publishing usage measured per tenant. |
| BILL-01 | Plans/quotas | P1 | Deferred | Limits enforced server-side and communicated. |
| BILL-02 | Subscription/payment integration | P1 | Deferred | Checkout, renewals, cancellation, failed payment and plan changes handled. |
| BILL-03 | Billing portal | P2 | Deferred | Customer can inspect invoices/manage subscription. |
| ADM-01 | Internal support/admin tools | P2 | Deferred | Operators diagnose accounts without unrestricted private-content access. |

## 11. Delivery phases and exit gates

### Phase 0 — Product and architecture baseline (current)
Reconcile registry against code/tests; resolve conflicts between personal-first documents and SaaS direction; define tenant ownership and safe migration of the current owner portfolio; define first-release journey/non-goals; record decisions for auth, tenancy, AI, templates and publishing. No production data changes or migrations.

**Exit:** Every P0 feature has status, dependencies and acceptance criteria; SaaS architecture is approved.

### Phase 1 — SaaS foundation
Tenant-aware schema/authorization, customer authentication, onboarding, safe migration of the existing portfolio into the first tenant, cross-tenant tests.

**Exit:** Two test tenants operate independently; cross-tenant access tests fail closed.

### Phase 2 — GitHub intelligence
Tenant-bound installations, repository selection, evidence inspection, reliable sync lifecycle, consent and job recovery.

**Exit:** Customer connects GitHub, selects repositories and inspects trustworthy evidence.

### Phase 3 — Complete AI portfolio generation
Explicit generation workflow/status, developer profile and project content, portfolio plan/sections, evidence validation, cost limits and regression tests.

**Exit:** New customer generates a complete editable first-draft portfolio from supplied facts and selected repositories.

### Phase 4 — CMS and template engine
Structured editors, versioned template contract, curated templates, selection, theme settings and section configuration.

**Exit:** User manages content and switches templates without content loss.

### Phase 5 — AI editing and approvals
Conversational editing, structured proposals, preview, accept/reject, diff/restore and manual-edit precedence.

**Exit:** AI changes are understandable, reviewable and reversible.

### Phase 6 — Static generation and publishing
Static renderer/export, one hosting integration, deployment history, rollback and domains.

**Exit:** Customer publishes and updates a portfolio independently of the MorphFolio dashboard runtime.

### Phase 7 — Continuous updates and release hardening
Safe repository-triggered proposals, SEO, accessibility, performance, visual QA, security, privacy and recovery tests.

**Exit:** Release checklist passes for a real customer tenant.

### Phase 8 — Monetization
Usage metering, plans, quotas, billing and subscription management.

**Exit:** Paid usage is measured/enforced without compromising core workflows.

## 12. First-release non-goals
- Public template marketplace.
- Arbitrary user-supplied executable code or unrestricted AI code editing.
- Team collaboration.
- Multiple portfolios per account.
- Advanced analytics.
- Agency white-label/reseller features.
- Many hosting integrations before one is reliable.

## 13. Engineering/product guardrails
1. Preserve existing public portfolio and repository sync during SaaS migration.
2. Keep main production-safe; implement on update-dev through small PRs.
3. Never merge a PR without explicit owner approval.
4. No production migrations, production secret changes or production data mutations without explicit approval.
5. Never grant write permissions to the source-repository GitHub integration.
6. Treat imported repository content as untrusted/adversarial.
7. AI output is structured, validated, versioned and reviewable.
8. Failed generation/publishing never replaces last known-good content.
9. Do not redesign navigation instead of implementing missing workflows.
10. Beauty review is required for every initial template and major visual revision.
11. Mark features Verified only with implementation evidence and relevant tests.
