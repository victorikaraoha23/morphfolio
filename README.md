# MorphFolio

**An AI portfolio builder that turns a person's brief, professional information, and visual references into an original, publishable website.**

Users describe the portfolio they want in natural language, optionally provide images/documents or connect GitHub, and let AI create and refine a complete static website. There are no mandatory templates or preset visual themes. Users preview the actual site, direct changes conversationally, and publish only when they approve.

The website is the product. GitHub is an optional source of project evidence and an existing publishing destination—not a prerequisite for getting started.

## Product experience

1. Describe the portfolio and desired visual direction.
2. Add professional facts, uploads, visual references, or optionally connect GitHub.
3. Let AI plan and create an original website.
4. Preview the real built output on desktop, tablet, and mobile.
5. Refine design, content, interactions, and motion through conversation.
6. Review revisions and explicitly publish.

See [Product Vision](docs/PRODUCT_VISION.md) and [AI Builder Architecture](docs/AI_BUILDER_ARCHITECTURE.md) for the authoritative product and architecture baseline.

## Current implementation foundation

MorphFolio is a modular monolith built with Next.js App Router, React 19, TypeScript, Tailwind CSS 4, Neon PostgreSQL, Drizzle, Vercel, the Vercel AI SDK, OpenRouter, GitHub integration, and GitHub Actions. The existing CMS, revisions, AI generation pipeline, and GitHub Pages publisher are foundations being consolidated around the AI-first workflow. Target capabilities in the architecture documents are not necessarily implemented yet.

## Environment and security

See [GitHub App setup](docs/GITHUB_APP_SETUP.md), [Deployment](docs/DEPLOYMENT.md), and [Security](docs/SECURITY.md). Generated website code is untrusted and must never execute inside the MorphFolio application server or a process with production secrets. Publishing always requires explicit owner approval.

## Documentation

- [Product vision](docs/PRODUCT_VISION.md)
- [AI builder architecture](docs/AI_BUILDER_ARCHITECTURE.md)
- [Legacy PRD — historical requirements](docs/PRD.md)
- [Legacy architecture — migration notes](docs/ARCHITECTURE.md)
- [AI system](docs/AI_SYSTEM.md)
- [Persistence and data model](docs/DATA_MODEL.md)
- [Security model](docs/SECURITY.md)
- [Deployment](docs/DEPLOYMENT.md)
- [Build plan](docs/BUILD_PLAN.md)
- [Engineering audit](docs/ENGINEERING_AUDIT.md)
- [Agent and contributor rules](AGENTS.md)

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
