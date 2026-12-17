# Portfolio CMS Foundation — Architecture Audit and Data Design

**Status:** Proposed implementation baseline for review
**Target branch:** `update-dev`
**Scope:** CMS domain and persistence design only. No database migration or production changes in this change.

## 1. Executive decision

Build the CMS as a distinct portfolio-content domain on top of the existing `portfolios` aggregate. Do not repurpose the existing GitHub ingestion `projects` table as the entire CMS.

The existing `projects` table is a GitHub integration record: every row currently requires a repository, has GitHub publication approval state, and participates in AI evidence/version relationships. A portfolio CMS also needs manually authored projects that may have no repository, plus experience, education, skills, profile details, pages, and section composition. Making the GitHub ingestion table serve both purposes would couple unrelated lifecycle rules and make manual projects awkward.

Use a separate `portfolio_projects` presentation/content table. It may optionally reference one existing GitHub `projects` record as its source, but its public copy and ordering remain owner-controlled. This preserves repository identity and AI evidence history without making GitHub a requirement for every portfolio entry.

## 2. Existing architecture audit

### Reusable foundations

- `users`, `workspaces`, and `workspace_memberships` already establish identity and tenant ownership.
- `portfolios` already provides one portfolio per workspace, with a slug, status, settings JSONB, and `content_schema_version`.
- GitHub `repositories`, `projects`, `repository_snapshots`, `ai_generation_runs`, `project_content_versions`, and `project_overrides` already handle repository discovery, evidence, AI drafts, owner overrides, and project publication.
- Existing tables use workspace ownership and composite foreign keys in many relationships. New CMS relations must follow the same pattern.
- Neon PostgreSQL, Drizzle, Zod, server-only database access, and the existing modular monolith are sufficient. No new database or service is needed.

### Gaps and coupling risks

1. `portfolios` is currently only a shell; there is no complete CMS content model.
2. Existing `projects.repository_id` is non-null and unique. A portfolio entry cannot currently exist without a GitHub repository.
3. Existing project approval and AI versioning semantics are GitHub-specific; manual portfolio entries should not need a GitHub approval event.
4. There are no first-class profile, experience, education, skill, social-link, page, or section records.
5. `portfolios.settings` is not a substitute for typed content tables: it is too easy to turn into an unvalidated, unindexed catch-all.
6. Existing documentation still contains older personal-first / no-multi-tenant statements. Those are stale relative to the workspace/portfolio foundation and SaaS landing-page direction. Update them incrementally as the product implementation replaces the pilot assumptions.

## 3. Proposed domain model

Every CMS-owned record is scoped to both `portfolio_id` and `workspace_id`. The database must enforce that the portfolio belongs to the same workspace as the child record, using composite uniqueness and foreign keys. Application queries must still derive workspace identity from the authenticated session; never authorize using a workspace or portfolio ID supplied by the browser.

| Entity | Purpose | Key fields / constraints |
|---|---|---|
| `portfolio_profiles` | One editable identity profile per portfolio | display name, headline, biography, location, avatar URL, contact email, availability; unique portfolio |
| `portfolio_projects` | Public-facing project entries, manual or GitHub-derived | title, slug, summary, body/content, status, category, technologies, demo/source URLs, featured, sort order; optional unique source GitHub project |
| `portfolio_experiences` | Work, freelance, internship, and independent-product history | organization, role, description, location, start/end dates, current role, sort order |
| `portfolio_educations` | Education and certification records | institution, qualification, field, description, dates, credential URL, sort order |
| `portfolio_skills` | Owner-controlled skills and confidence labels | name, category, proficiency label, sort order |
| `portfolio_social_links` | External contact/social destinations | platform, label, URL, sort order |
| `portfolio_pages` | Navigable portfolio pages | title, slug, page type, SEO metadata, visibility, sort order |
| `portfolio_sections` | Ordered, configurable sections within a page | page relation, stable section key/type, validated config JSONB, visibility, sort order |
| `portfolio_revisions` | Immutable, restorable snapshots of the complete public content/configuration | monotonically increasing version, schema version, snapshot JSONB, creator, creation time |

### Project source boundary

- `projects` remains the GitHub ingestion/approval/evidence domain.
- `portfolio_projects.source_project_id` is nullable and unique. A manually authored project has no source project.
- When linked, the source relationship must be workspace-safe through a composite foreign key.
- Sync and AI may propose updates to a portfolio project, but they must not overwrite owner-edited fields. Keep source evidence and owner presentation content distinguishable.
- First publication of a newly discovered GitHub project continues to obey the existing approval policy. Adding it to the portfolio CMS is a separate owner action.
- A repository becoming private, deleted, or inaccessible must immediately make any linked portfolio entry ineligible for public rendering, regardless of cached CMS copy.

## 4. Content and revision strategy

Use normalized tables for independently editable records and a complete immutable JSONB snapshot in `portfolio_revisions` for preview, publishing, and rollback.

Do not store the entire CMS only in `portfolios.settings` or one mutable JSONB document. That would create coarse write conflicts, weak validation, and difficult editing of individual records.

A revision snapshot is a deterministic, schema-versioned read model assembled from the normalized CMS tables and selected public GitHub-derived content. It must contain no private repository data, secrets, internal evidence, AI prompts, or unpublished drafts.

Revision creation should be transactional and use optimistic concurrency (expected current version / revision number). A failed render or publish must not change the current published revision. Manual edits are immediately saved as draft CMS state; publishing is a separate operation.

For the first CMS milestone, implement revision creation and snapshot validation, but do not build the GitHub Pages publishing worker yet.

## 5. Page and section composition

Pages and sections describe presentation structure without containing arbitrary executable code.

- Page types and section types come from a server-side allowlist.
- Section configuration is validated by a type-specific Zod schema.
- Section order is explicit and deterministic.
- Hidden sections remain stored but are omitted from public snapshots.
- Template selection and theme tokens belong to portfolio design configuration, not to project/profile records.
- Do not accept arbitrary HTML, JavaScript, React components, CSS, or uploaded template code from users or AI.

Initial page types: home, about, projects, resume, contact, and custom.
Initial section types: hero, about, featured_projects, projects_grid, experience, education, skills, services, social_links, contact_cta, and faq. Add types only when an implemented renderer supports them.

## 6. Security, validation, and integrity

- Every mutation requires an authenticated owner/workspace context and server-side authorization.
- Derive workspace ID from the session; verify portfolio ownership inside the service/transaction.
- Apply composite foreign keys for all portfolio-to-child and cross-domain relationships.
- Validate and normalize URLs, slugs, dates, enum values, text lengths, list lengths, and JSON config with Zod at API boundaries.
- Treat all imported GitHub content as untrusted text; escape on output and never render raw HTML.
- Keep private repository content and evidence out of public revision snapshots.
- Use optimistic concurrency for edits and revision creation to prevent silent lost updates.
- Add audit events for material content and publication actions, without logging private text or secrets.
- Add tests for cross-workspace reads/writes, invalid references, duplicate slugs, concurrent edits, public snapshot eligibility, and last-known-good revision behavior.

## 7. Migration approach

The next database migration should be `0014_portfolio_cms_foundation` after the existing `0013_enforce_workspace_integrity` entry.

Use an additive migration:
1. Add CMS tables, indexes, checks, and composite workspace-safe foreign keys.
2. Do not drop, rename, or weaken existing GitHub project tables or constraints.
3. Do not alter production data or production migration state.
4. Apply and verify only on the explicitly approved staging Neon branch.
5. Backfill portfolio entries from existing GitHub projects only after a deterministic mapping and duplicate/slug-conflict report is implemented. Do not silently migrate or publish records during schema creation.

The migration must be forward-only and safe to apply with existing rows present.

## 8. Implementation sequence

### Milestone A — Persistence and domain services
- Add Drizzle definitions and SQL migration for profile, portfolio projects, experience, education, skills, social links, pages, sections, and revisions.
- Add Zod schemas and server-only domain services.
- Add workspace/portfolio authorization helpers and transaction boundaries.
- Add deterministic snapshot assembly and immutable revision creation.
- Add unit and database integration tests.

### Milestone B — CMS APIs
- Add owner-authenticated CRUD endpoints/actions for each content type.
- Use allowlisted fields and explicit update schemas.
- Add optimistic concurrency and stable sort-order operations.
- Do not invoke AI or external provider APIs from ordinary manual CRUD.

### Milestone C — CMS interface
- Add dashboard navigation and management screens.
- Start with profile and projects, then experience/education, skills/social links, and page/section composition.
- Include empty, loading, validation, save, conflict, and error states.
- Keep forms accessible and responsive.

### Milestone D — Template-ready preview
- Consume validated revision snapshots through one first-party template.
- Add desktop/mobile preview and design tokens.
- Keep template presentation independent of stored content.
- Defer static export and GitHub Pages publishing until preview is stable.

## 9. Explicitly out of scope for this foundation

- Public signup, billing, subscriptions, and team collaboration.
- GitHub write permissions or repository mutation.
- AI-triggered writes or autonomous publishing.
- Arbitrary user-authored code/templates.
- Custom domains and third-party hosting.
- GitHub Pages publishing implementation.
- Media upload/object storage; first milestone may accept validated existing public image URLs only, with a later asset-storage decision.
- Production database migration or production deployment.

## 10. Acceptance criteria

- Existing GitHub synchronization, project approval, AI generation, and public portfolio behavior remain unchanged.
- Manual portfolio projects can exist without a GitHub repository.
- All CMS entities are scoped to a portfolio and workspace at both application and database layers.
- A portfolio's content can be assembled into a validated, deterministic, versioned snapshot.
- Owner edits cannot be overwritten by GitHub sync or AI generation.
- Ineligible/private GitHub sources cannot leak into a public snapshot.
- Automated tests prove tenant isolation and preservation of the last published revision.
- No production database or deployment changes occur in this milestone.
