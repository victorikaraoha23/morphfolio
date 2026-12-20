# MorphFolio — Engineering Audit

**Production baseline:** `main` at `9e177ed1921e668ed4021459885e14e2bc89ec1a`  
**Development baseline:** `update-dev` at `b38ec3715a921b343c0962b8bedbe2df6fa6b1f5`  
**Review date:** 2026-12-20  
**Scope:** Existing product only. Feature development is frozen; this audit covers correctness, security, reliability, performance, UX quality, documentation, and release readiness.

## Current release status

- Production Vercel deployment for the production baseline is **READY**: [deployment](https://morphfolio-7to2rh3g6-victorikaraoha23-9911s-projects.vercel.app).
- The CI workflow on the production commit passed dependency audit, lint, TypeScript, regression tests, and production build.
- The separate Neon database verification workflow **failed** on the cross-project publication-reference test. The application/database constraint behaved correctly; the verification script incorrectly expected an invalid cross-project reference to be accepted. PR #138 corrects the assertion and its CI workflow has passed; the database verification workflow still needs a rerun after the fix is integrated: [PR #138](https://github.com/victorikaraoha23/morphfolio/pull/138).
- `update-dev` and `main` are not synchronized. GitHub compare reports `update-dev` seven commits ahead and two commits behind `main`, with differing file contents. Reconcile this branch state before the next production promotion. Do not assume a prior squash merge made the branch tips equivalent.

## Resolved findings

### Source invalidation now includes repository metadata

**Status: Implemented in current production code.**

`src/lib/github/content.ts` builds a SHA-256 source fingerprint from the README blob SHA, normalized repository metadata hash, prompt version, and schema version. The fingerprint is used as the generation input hash and snapshot lookup key. Metadata-only changes can therefore trigger fresh analysis without requiring a README change.

Unit coverage exists in `tests/source-fingerprint.test.mjs` for deterministic fingerprints and invalidation when README, metadata, prompt, or schema inputs change.

### Repository inventory GET is read-only

**Status: Implemented in current production code.**

`GET /api/github/repositories` reads the saved installation, repository inventory, and sync history. Installation recovery and inventory enqueueing are handled by the explicit authenticated `POST` action. Repository preference changes use `PATCH` and same-origin validation.

### Automated regression tests are part of CI

**Status: Implemented; behavioral coverage still needs expansion.**

`package.json` defines `npm test`, and `.github/workflows/ci.yml` runs dependency audit, lint, typecheck, regression tests, and production build on pull requests and pushes to `main` / `update-dev`.

The repository has deterministic tests for source fingerprints, request-origin validation, repository lifecycle policy, publishing, portfolio discovery/SEO, CMS migration, and other existing behavior. This does not replace end-to-end tests against GitHub, the queue, and the real database.

### Existing operational controls

- Per-project automatic-update pause/resume controls are implemented.
- Failed jobs have human-readable details, bounded retry classification, manual retry, and a terminal failed state after at most eight attempts. Failed job rows are the durable terminal record; there is no separate dead-letter service.
- Curated-project CMS migration is idempotent and preserves existing CMS edits. The six-project migration itself has not been confirmed executed.

## Open findings

### P1 — Database verification must pass on the corrected test

The production commit's Neon verification workflow failed because the test attempted to set a project's current published version to a version belonging to a different project. The composite foreign-key constraint correctly rejected the update. PR #138 changes the test to expect SQLSTATE `23503`, then verifies that the original version pointer and public eligibility row remain intact.

**Required:** CI green, then rerun the Neon verification workflow and confirm all checks pass and the transaction rolls back. Do not modify production data to make this test pass.

### P1 — Full lifecycle and concurrency verification remains incomplete

The code contains durable queue, webhook deduplication, retry/lease recovery, inventory reconciliation, publication safeguards, and private-content consent checks. These need runtime coverage for:

- duplicate, delayed, and out-of-order webhook deliveries;
- missed webhook recovery and authoritative inventory reconciliation;
- repository rename, transfer, deletion, privatization, and permission loss;
- GitHub token expiry, rate limits, suspension, uninstall, and reinstall;
- concurrent worker claims, expired leases, retry caps, and dedupe-key successors;
- provider failure, invalid structured output, prompt injection, unsupported claims, and oversized README content;
- private-analysis consent revocation during an active generation;
- database rollback and preservation of last-known-good published content.

### P1 — Six curated projects have not been confirmed migrated

The migration route matches repositories by immutable GitHub repository ID and creates CMS records idempotently. It does not authorize itself to import data automatically.

**Required:** inspect the connected installation and eligibility of all six repositories, obtain explicit owner approval for the import, run it, and verify that each project renders once with its original slug, case-study copy, links, technologies, and translations. Keep the legacy catalogue available until parity is proven.

### P2 — CSRF/origin enforcement needs route-by-route coverage

The shared `isSameOriginRequest` helper rejects missing, malformed, and cross-origin Origin values. The helper has unit tests. A complete audit is still needed to prove every browser mutation route invokes it before changing state, and to document any intentional non-browser exception. Add route-level tests for missing, same-origin, and cross-origin requests.

### P2 — Webhook request-volume protection is not evident

The webhook receiver enforces a bounded body, HMAC signature verification, event validation, and delivery deduplication. These do not provide rate limiting. Add conservative edge/WAF or application-level abuse controls that do not block legitimate GitHub delivery retries.

### P2 — Public portfolio database fallback hides operational failures

`src/lib/portfolio/public-projects.ts` catches database errors and returns the legacy static catalogue without emitting a safe diagnostic. Keep the fallback for availability, but log a redacted structured error and provide an owner-only signal when the dynamic database source is unavailable. Never log private repository content, tokens, or secrets.

### P2 — AI generation limit is not a dollar spend limit

The current guardrail is a workspace monthly generation-count cap (default 50) plus a same-input cooldown. It does not calculate provider token usage or guarantee a monetary ceiling. Do not describe it as a dollar budget. Confirm the configured cap and behavior in production; decide whether actual spend tracking is necessary before implementing it.

### P2 — Production GitHub App and scheduled operations need confirmation

The code supports the GitHub App connection, webhook processing, scheduled reconciliation, and publishing. Verify production callback/webhook URLs, event subscriptions, least-privilege permissions, webhook secret, `CRON_SECRET`, database migrations, AI configuration, and scheduled-job execution. Do not expose or copy secret values into audit logs.

### P2 — Safe cleanup of legacy authentication artifacts

The schema still contains historical pilot-auth structures and the repository contains a legacy GitHub OAuth helper. Search all imports and production references before removal. Never edit an applied migration; use a forward-only migration if database cleanup is justified. Remove unused environment variables only after proving they are no longer referenced in code or deployment configuration.

### P2 — GitHub Pages diagnostics PR may be superseded

PR #130 remains open against `update-dev`. The current production Pages route and UI already expose distinct setup, misconfiguration, and permission states, including the repository settings URL. Compare the full PR diff against production before deciding whether to update or close it; do not merge duplicate changes.

## Product scope guardrails

Do not add billing, multi-tenant workspaces, public signup, custom domains, testimonials, newsletter features, or unrelated capabilities during stabilization. Keep the product owner-only and keep the public portfolio static. Preserve the existing English, French, and Spanish locale set.

## Verification checklist

- [x] PR #138 CI passes.
- [ ] Neon verification passes and rolls back all fixture data.
- [ ] `npm run lint`
- [ ] `npm run typecheck`
- [ ] `npm test`
- [ ] `npm run build`
- [ ] Webhook, reconciliation, repository lifecycle, and queue concurrency tests.
- [ ] Owner authorization and CSRF route coverage.
- [ ] Private-content consent and revocation tests.
- [ ] Publication approval, automatic update, rollback, and last-known-good tests.
- [ ] Six-project CMS migration executed only after explicit approval and verified for parity.
- [ ] Responsive, accessibility, keyboard, cross-browser, SEO, and performance audit.
- [ ] Production GitHub App, cron, database migration, and webhook configuration verified.
- [ ] Production owner workspace and public portfolio smoke tests.
- [ ] Backup/restore and incident-recovery procedures documented.

## Recommended order

1. Integrate PR #138, then rerun database verification.
2. Reconcile `update-dev` with the current `main` baseline.
3. Finish lifecycle, queue, privacy, and CSRF route-level tests.
4. Add safe diagnostics for public database fallback and assess webhook rate limiting.
5. Verify production integrations and scheduled reconciliation.
6. Run the six-project migration after explicit approval; verify content parity.
7. Complete accessibility, responsive, performance, and cross-browser review.
8. Run production smoke tests and document backup/recovery.

No new major features are planned.