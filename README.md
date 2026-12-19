# MorphFolio

**An AI-powered portfolio management platform, evolving from a personal developer portfolio into a customer-owned portfolio SaaS.**

MorphFolio is currently a single-owner production application and the foundation for a multi-tenant SaaS. The current owner workspace connects one GitHub App for repository discovery and synchronization, reviews evidence-based AI project drafts, and monitors synchronization. Source sync uses read-only installation tokens; static publishing uses a separate short-lived write token scoped to one selected repository. Customer registration and multi-tenant workspaces are not yet available.

## Product direction

The target SaaS will let professionals create and manage portfolios through a CMS and constrained AI assistant, then publish independent static websites to customer-owned GitHub repositories and GitHub Pages.

The public portfolio output is intended to be static HTML, CSS, JavaScript, and optimized assets. It will not require server-side rendering or a MorphFolio runtime to display ordinary portfolio pages. MorphFolio itself will retain a secure backend for accounts, tenant-scoped CMS data, AI operations, GitHub integration, and publishing.

## Current product boundaries

- The production application remains single-owner until the SaaS foundation is implemented and reviewed.
- Public customer signup and multi-tenancy are not enabled.
- The existing GitHub App is read-only; website publishing permissions have not yet been introduced.
- New repository-derived projects require owner approval before first publication.
- Validated updates to already-published database-backed projects may publish automatically.
- Owner-authored field overrides take precedence over generated content.
- Private/internal repositories are never public. Their README content is not sent to an external AI provider without explicit per-repository consent.
- The six existing curated portfolio projects remain in the static catalogue until their owner-approved database migration is completed.

## Current system

The application currently includes:

- Public portfolio routes for the home page, projects, project details, about, services, resume, and contact information.
- Owner sign-in through GitHub OAuth, with OAuth state validation and verification against the configured GitHub numeric owner ID.
- GitHub App installation, ownership/permission checks, repository inventory, and recovery of installations missed by the callback.
- Signed GitHub webhook intake, delivery deduplication, and a Neon PostgreSQL-backed background queue.
- Scheduled GitHub inventory reconciliation through Vercel Cron.
- Default-branch README retrieval, bounded evidence snapshots, structured AI project-profile generation through Vercel AI Gateway, and evidence-reference validation.
- Pending-review drafts, owner approve/edit/reject actions, field-level overrides, transactional publication, and private-content consent/revocation.
- Owner dashboard views for repository inventory, drafts, job failures, sync activity, AI runs, and audit events.

The current AI output is a concise project profile, not a complete multi-section case study or website. The curated catalogue migration and fully dynamic replacement of all legacy project pages are still pending. See the [production-readiness audit](docs/PRODUCTION_READINESS_AUDIT.md) and [SaaS blueprint](docs/SAAS_PRODUCT_BLUEPRINT.md).

## Technology

| Area | Implementation |
|---|---|
| Web | Next.js App Router, React 19, TypeScript |
| Styling | Tailwind CSS 4 |
| Database | Neon PostgreSQL |
| Data access | Drizzle ORM and committed SQL migrations |
| GitHub | GitHub App and GitHub REST API |
| Background work | PostgreSQL queue, Vercel `after()`, Vercel Cron |
| AI | Vercel AI Gateway and Vercel AI SDK |
| Validation | Zod |
| Hosting | Vercel |
| CI | GitHub Actions |

## Local development

Requirements: Node.js 26.x and npm.

```bash
nvm use
npm ci
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000.

## Environment

Copy variable names from [.env.example](.env.example). Use local-only values in `.env.local` and configure production/preview secrets in Vercel. Never commit credentials, tokens, private keys, database URLs, or real environment files.

See:

- [GitHub App setup](docs/GITHUB_APP_SETUP.md)
- [Deployment and migrations](docs/DEPLOYMENT.md)
- [Security model](docs/SECURITY.md)

## Quality checks

```bash
npm ci
npm audit --omit=dev --audit-level=high
npm run lint
npm run typecheck
npm test
npm run build
npm run db:verify # requires DATABASE_URL
```

The pull-request CI workflow runs production dependency auditing, lint, TypeScript type checking, automated Node tests, and a production build. Database verification runs separately and must use an isolated non-production database for development and pull-request validation.

## Documentation map

- [Product requirements](docs/PRD.md)
- [System architecture](docs/ARCHITECTURE.md)
- [GitHub synchronization](docs/GITHUB_SYNC_SPEC.md)
- [Persistence and data model](docs/DATA_MODEL.md)
- [AI system](docs/AI_SYSTEM.md)
- [Security model](docs/SECURITY.md)
- [GitHub App setup](docs/GITHUB_APP_SETUP.md)
- [Deployment](docs/DEPLOYMENT.md)
- [Build plan](docs/BUILD_PLAN.md)
- [Engineering audit](docs/ENGINEERING_AUDIT.md)
- [SaaS product blueprint](docs/SAAS_PRODUCT_BLUEPRINT.md)
- [Agent and contributor rules](AGENTS.md)
