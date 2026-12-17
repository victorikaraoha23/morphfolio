# MorphFolio — Production and Product Audit

**Audit date:** 17 December 2026  
**Production branch:** `main`  
**Production commit:** `5f0049fa505254811aa67d5be1fd9cb3fb2de2bb`  
**Development branch:** `update-dev` (same file tree as `main` at the start of this audit)  
**Review method:** GitHub source inspection, CI/security checks, Vercel deployment/runtime inspection, read-only Neon production queries.

## Executive summary

MorphFolio has progressed beyond the older single-owner code audit: the production database now has users, workspaces, memberships, portfolio CMS tables, workspace ownership constraints, and an owner-only GitHub Pages publishing implementation. The older `docs/SAAS_CODE_AUDIT.md` was a historical snapshot and is now marked as superseded.

The production deployment on `main` is READY. The most important production defect found is the sign-in redirect loop: the production GitHub OAuth callback used a stateless session without the workspace ID required by the owner dashboard. The database-backed session implementation exists, but production was not using it. A fix is prepared in PR #94; it is not merged.

The dashboard, onboarding, marketing copy, and legal preview pages are being improved separately in PR #95, which depends on PR #94. Neither PR has been merged or deployed to production.

## Verified production baseline

| Area | Verified state |
|---|---|
| Production deployment | Vercel READY; production alias `morphfolio.vercel.app` attached |
| Production commit | `5f0049fa505254811aa67d5be1fd9cb3fb2de2bb` |
| Database migration history | Through `0016_fix_publication_repository_url_check.sql` |
| User / GitHub auth account / workspace / owner membership | 1 / 1 / 1 / 1 |
| Workspace-owned rows missing workspace ID | 0 across the checked tables |
| Portfolio publication targets / deployments | 0 / 0 |
| Production runtime errors | No errors returned in the latest one-hour check |
| Production dependency audit | 0 high-or-higher vulnerabilities in CI |
| GitHub App permissions | Metadata read, Contents read/write, Pages read/write; no Administration permission |

The production database has no portfolio row yet. PR #94 changes production sign-in to create/retrieve the database-backed owner session and initialize the workspace portfolio. The dashboard in PR #95 expects that portfolio to exist. Do not claim the sign-in flow is fixed until PR #94 is merged, deployed, and exercised through a real GitHub OAuth login.

## Branches and pending changes

### PR #94 — production authentication hotfix

[Fix production sign-in and streamline dashboard](https://github.com/victorikaraoha23/morphfolio/pull/94)

- Changes production to use revocable, workspace-aware database sessions.
- Uses the existing session and workspace tables; no new production migration is required.
- CI passed: dependency audit, lint, typecheck, automated tests and production build.
- Not merged and not deployed to production.

### PR #95 — onboarding and product UX

[Improve portfolio onboarding, dashboard UX and product clarity](https://github.com/victorikaraoha23/morphfolio/pull/95)

- Based on PR #94; merge PR #94 first, then retarget this PR to `main`.
- Replaces the operations-heavy dashboard with a four-step guided setup.
- Moves job, AI, sync and audit details to a dedicated Activity page.
- Reduces first-screen dashboard data access to one workspace-scoped aggregate query.
- Clarifies product capabilities and invite-only access on the landing page.
- Adds draft Privacy and Terms pages.
- CI passed on an earlier PR #95 commit; the latest head still requires final CI confirmation.
- No production database, environment variables, GitHub App permissions or production aliases were changed.

## Authentication and session findings

The production sign-in redirect loop was caused by a mismatch between session strategies:

1. The GitHub OAuth callback created a stateless encrypted session.
2. The owner dashboard requires a workspace ID.
3. The stateless session did not contain that workspace ID.
4. The dashboard redirected the user back to sign-in.

The database-backed session implementation already exists and creates/retrieves the user, personal workspace, owner membership and portfolio. PR #94 makes production use it. The new session token is hashed before database storage and the session is revocable.

**Remaining verification:** after deployment, complete an actual GitHub OAuth login, confirm the dashboard loads, confirm logout revokes the session, and confirm a subsequent login creates a new session. A successful build alone does not prove OAuth works.

## Database and tenant boundary

The production schema now includes users, GitHub auth accounts, workspaces, workspace memberships, sessions, portfolios, portfolio profiles/projects/revisions, publication targets and deployment history, alongside the earlier repository, AI, job and webhook tables.

The production data repair and migrations were verified:
- One existing GitHub user was mapped to one personal workspace.
- Existing repository/project/sync/job/audit records were backfilled to that workspace.
- Mandatory workspace ownership constraints were applied.
- Checked workspace-owned tables contain no null workspace IDs.

This is a useful multi-tenant foundation, not proof that public SaaS registration is safe. Before enabling public signup, still verify every read/write route, background worker, webhook, cron task, export, search path and publishing action is workspace-scoped. Add cross-tenant negative tests and decide on PostgreSQL RLS, account deletion, email verification, rate limits and abuse controls.

## GitHub permissions and publishing

The GitHub App permission set remains deliberately constrained:
- Metadata: read
- Contents: read/write
- Pages: read/write
- No Administration permission

Runtime source synchronization uses read-only repository tokens. Publishing uses a short-lived write token restricted to the selected repository and writes only to the dedicated `morphfolio-site` branch. The branch ownership marker, immutable deployment record, compare-and-swap ref update and rollback implementation are present in code.

Important limitation: MorphFolio does **not** automatically configure GitHub Pages settings. Pages inspection is read-only. On first publish, the owner may need to open the repository's Pages settings and select `morphfolio-site` and the root folder. Automating that configuration would require broader Administration permission, which should not be added merely to remove this one manual step.

The publisher has unit-level tests, but production currently has no publication target or deployment record. Complete an end-to-end staging publish, verify the live Pages URL, retry behavior, concurrent publish protection and rollback before describing publishing as production-proven.

## Performance findings

- Vercel production functions run in `iad1`; the Neon production compute is in `aws-us-east-2`. They are both in the eastern United States, so there is no obvious cross-continent database placement mismatch.
- The Neon pool is configured with `max: 1`. That is conservative for a small serverless workload but serializes concurrent queries within an invocation.
- The new dashboard in PR #95 consolidates first-screen metrics into one SQL query and moves detailed operational queries to a separate route.
- PR #94 sets `lastSeenAt` when creating a session, avoiding an unnecessary session update on the first authenticated dashboard request.
- There is no verified p95 route latency or Core Web Vitals dataset in this audit. Do not claim a measured speed improvement until production traces or field metrics are collected.

Next performance work should be driven by measured route timings. Do not raise database pool size or change compute region speculatively; connection count and compute cost must be considered.

## Product and UX status

The current product is still an invite-only, single-owner preview. The current GitHub identity allowlist is not public registration.

The current implementation includes:
- GitHub repository inventory and sync
- AI-assisted project suggestions and review
- Portfolio profile/project CMS
- One Folio Editorial static template and immutable preview revisions
- Owner-only GitHub Pages publishing and rollback foundation
- Guided setup and separated diagnostics in PR #95

Still incomplete for a commercial multi-user SaaS:
- Public signup, verified email/account recovery and account deletion
- Cross-tenant authorization and isolation regression tests
- Full visual builder and multiple-template library
- Complete AI-generated portfolio content and conversational editing
- Formal support/contact workflow and final legal operator disclosures
- Billing, usage budgets and abuse controls

## Legal pages

PR #95 adds transparent preview Privacy and Terms drafts. They are intentionally not indexed and explicitly state that legal operator identity, privacy contact, data-region, retention, governing law and dispute venue details are unfinished.

Do not enable public registration or paid plans until those disclosures are completed and reviewed. The draft pages are not a substitute for legal review.

## Security review limits and remaining risks

Automated CI on PR #94 passed the dependency audit, lint, typecheck, tests and production build. GitGuardian and Socket checks also passed on reviewed commits. This is not a penetration test or a guarantee that no vulnerability exists.

Prioritize:
1. Merge and deploy PR #94; verify real sign-in/logout.
2. Merge and deploy PR #95; verify dashboard flows on mobile and desktop.
3. Add end-to-end tests for publishing destination ownership, branch marker rejection, idempotency, concurrent publish and rollback.
4. Add background-job deduplication/concurrency regression tests for the previously observed duplicate-key recovery error.
5. Complete a cross-tenant authorization audit before any public signup.
6. Measure real route latency and Core Web Vitals before further performance tuning.

## Deployment rule

Only `main` is production. Do not deploy PR branches as production. PR #94 and PR #95 must be merged in dependency order, with CI green and a production smoke test after each deployment. No production deployment or database write was performed as part of this audit.
