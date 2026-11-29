# MorphFolio

**A personal developer portfolio with GitHub-backed project discovery and evidence-based AI drafts.**

MorphFolio is a single-owner portfolio application. It combines a public multilingual portfolio with a private owner workspace for connecting a read-only GitHub App, discovering repositories, reviewing generated project profiles, and monitoring synchronization.

## Product boundaries

- One configured owner and one personal GitHub account.
- No public signup, customer accounts, multi-tenancy, billing, or SaaS workspace in this phase.
- GitHub App permissions remain read-only.
- New repository-derived projects require owner approval before first publication.
- Validated updates to already-published database-backed projects may publish automatically.
- Owner-authored field overrides take precedence over generated content.
- Private/internal repositories are never public. Their README content is not sent to an external AI provider without explicit per-repository consent.
- The six existing curated portfolio projects remain in the static catalogue until their owner-approved database migration is completed.

## Current system

The application currently includes:

- Public portfolio routes for the home page, projects, project details, about, services, resume, and contact information.
- Owner email allowlist sign-in with an encrypted, seven-day HTTP-only session bound to the configured GitHub numeric owner ID. This is a deliberately low-assurance pilot: knowing the configured email is sufficient to sign in.
- GitHub App installation, ownership/permission checks, repository inventory, and recovery of installations missed by the callback.
- Signed GitHub webhook intake, delivery deduplication, and a Neon PostgreSQL-backed background queue.
- Scheduled GitHub inventory reconciliation through Vercel Cron.
- Default-branch README retrieval, bounded evidence snapshots, structured AI project-profile generation through OpenRouter, and evidence-reference validation.
- Pending-review drafts, owner approve/edit/reject actions, field-level overrides, transactional publication, and private-content consent/revocation.
- Owner dashboard views for repository inventory, drafts, job failures, sync activity, AI runs, and audit events.

The current AI output is a concise project profile, not a complete multi-section case study. The curated catalogue migration and fully dynamic replacement of all legacy project pages are still pending. See [the build plan](docs/BUILD_PLAN.md) and [the engineering audit](docs/ENGINEERING_AUDIT.md) for known gaps.

## Technology

| Area | Implementation |
|---|---|
| Web | Next.js App Router, React 19, TypeScript |
| Styling | Tailwind CSS 4 |
| Database | Neon PostgreSQL |
| Data access | Drizzle ORM and committed SQL migrations |
| GitHub | GitHub App and GitHub REST API |
| Background work | PostgreSQL queue, Vercel `after()`, Vercel Cron |
| AI | OpenRouter and Vercel AI SDK |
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
npm run lint
npm run typecheck
npm run build
npm run db:verify # requires DATABASE_URL
```

The current CI workflow runs lint, type checking, and a production build. Database verification runs separately when database-related changes reach `main` and can also be started manually. Application-level unit/integration tests are not yet configured; this is a tracked engineering gap.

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
- [Agent and contributor rules](AGENTS.md)
