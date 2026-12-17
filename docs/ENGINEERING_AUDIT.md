# MorphFolio — Engineering Audit

**Review baseline:** `main` at `6a256980ca9ddd0d001d298def11ce24da2a52a9`  
**Review date:** 2026-11-29  
**Scope:** Repository structure, application routes, owner authentication, GitHub App lifecycle, repository inventory, webhook intake, durable jobs, README/AI processing, publication queries, Drizzle schema/migrations, CI, deployment configuration, and project documentation.

This is a static repository review. No production data was changed, no deployment was triggered, and local lint/typecheck/build commands were not run as part of this review. Findings below distinguish verified behavior from risks that still need runtime or concurrency testing.

## Executive assessment

MorphFolio has a sensible personal-first modular-monolith foundation: least-privilege GitHub App access with read-only sync tokens and repository-scoped publishing tokens, Neon persistence, a durable PostgreSQL queue, signed webhook intake, source/evidence snapshots, owner review, transactional publication, and a public eligibility view. The architecture is appropriate for the current single-owner scope; a rewrite or microservices split is not justified.

The main engineering weakness is not the overall stack. It is consistency between the source-of-truth fingerprint, the job lifecycle, the UI's connection state, and documentation/quality gates. Those areas should be tightened before adding more automation.

## Verified findings

### P1 — Metadata-only repository changes can leave generated content stale

**Evidence:** Inventory upsert updates `repositories.metadataHash`, but its pending-state transition checks visibility/default-branch/access changes rather than a changed metadata hash. The content worker also returns early when the README SHA is unchanged. The worker's project-version/draft lookup is keyed primarily by README SHA.

**Impact:** A repository rename, description, homepage, or other metadata-only change can be stored in the inventory without causing a fresh project profile. The public generated summary can therefore lag behind GitHub even though inventory metadata is current.

**Recommended correction:** Introduce an explicit last-processed source fingerprint (README SHA + normalized metadata hash + prompt/schema version). Compare the current fingerprint with the last successfully analyzed fingerprint. Persist that fingerprint with the snapshot and generated version. Do not use README SHA alone as the invalidation key.

**Required tests:** metadata-only description change, rename, homepage change, README-only change, unchanged source, and retry after failed generation.

### P1 — Repository inventory GET performs writes and schedules background work

**Evidence:** `GET /api/github/repositories` can discover an installation, insert/update the installation record, enqueue an inventory job, and schedule queue processing with `after()`.

**Impact:** A read request is not actually read-only. Browser refreshes and prefetching can cause persistence and background work; caching, retries, and observability become harder to reason about.

**Recommended correction:** Keep GET strictly read-only. Move installation recovery to an explicit authenticated POST action (or the existing sync POST) and return the refreshed inventory after that action. Ensure duplicate requests remain idempotent.

### Resolved — Product locale requirement and implementation

**Requirement:** English, French, and Spanish. Hausa is not a supported product locale.

**Evidence:** `src/lib/i18n.ts` defines `Locale = "en" | "fr" | "es"`; the locale cookie, command palette, theme toggle, and project explorer use the same three locales.

**Resolution:** PR #42 removed the unrequested Hausa localization and restored the agreed English/French/Spanish locale set. The production deployment for merge commit `7886781d07f01b741b5722256b59b33196c0b875` is READY. Keep this section as a resolved historical finding; add automated locale-key coverage as a separate quality improvement if needed.

### P1 — Application-level automated tests are absent from CI

**Evidence:** `package.json` has no test script and the repository tree contains no application test suite. `.github/workflows/ci.yml` runs lint, TypeScript, and build only. Database verification is a separate workflow triggered on database-related pushes to `main` or manually, not as a pull-request gate.

**Impact:** Critical behavior—owner access, GitHub installation ownership, webhook signature/deduplication, job lease recovery, private-content consent, evidence validation, and publication transitions—can regress without a failing PR check.

**Recommended correction:** Add a test runner and deterministic unit/integration suites. Gate PRs on pure domain tests and mocked GitHub/AI boundaries. Keep Neon integration tests isolated and run them against a dedicated test database or rollback-only transaction with safe credentials. Do not make production DB credentials available to ordinary PR workflows.

### P2 — Suspended installation and diagnostic presentation defects

**Evidence:** The repository inventory endpoint selected active installations without checking the stored `suspendedAt` field, and the UI's HTTP-status diagnostic regex was double-escaped, so HTTP-specific discovery codes did not match.

**Impact:** The repository workspace could continue to show an installation as connected after a suspension was recorded; discovery HTTP failures fell through to generic messaging.

**Status:** Corrected on the review branch by returning an explicit `installation_suspended` diagnostic and matching the HTTP status code correctly. This correction is not merged or deployed.

### P2 — Mutation routes do not consistently require an Origin header

**Evidence:** Several owner mutation handlers reject a mismatched Origin only when the header is present; requests without an Origin are accepted after session authentication. The sign-in endpoint is stricter.

**Impact:** The implementation is weaker than the security documentation's stated same-origin mutation rule, particularly for unusual clients and future changes to cookie/session behavior.

**Recommended correction:** Centralize request-origin/CSRF validation and require an accepted same-origin signal for browser mutations. Document any intentional non-browser exception explicitly. Add tests for missing, malformed, same-origin, and cross-origin headers.

### P2 — Webhook rate limiting is documented but not evident in the receiver

**Evidence:** The security guide lists webhook rate limiting as a control, while the reviewed webhook handler enforces body size, HMAC, event shape, and delivery deduplication but does not implement an explicit rate limit.

**Impact:** Signature verification prevents unauthenticated event forgery, but it does not by itself limit abusive request volume or expensive verification/DB load.

**Recommended correction:** Add a provider-compatible edge/WAF or application rate limit with conservative behavior for GitHub webhook source traffic. Keep body-size enforcement and delivery deduplication as separate controls.

### P2 — Public portfolio database failures are silently hidden

**Evidence:** `src/lib/portfolio/public-projects.ts` catches database errors and returns the legacy static catalogue without logging a safe diagnostic.

**Impact:** The site may look partially healthy while all database-backed projects disappear. Operators have no visible indication that the dynamic source failed.

**Recommended correction:** Preserve the static fallback for availability, but emit a structured, redacted server diagnostic and expose an owner-only health signal. Never log private repository content or credentials.

### P2 — Documentation and build-plan drift

The following drift was verified and corrected on the review branch:

- Architecture documentation described email magic links and GitHub OAuth-style owner authorization; the current pilot is immediate configured-email matching with an encrypted session bound to the configured GitHub numeric ID.
- Architecture documentation described README/AI processing as future work, while the current code includes the durable content worker and draft flow.
- AI documentation said the analyst was not connected to persistence/jobs, which no longer matched the implementation.
- README understated the implemented owner draft review UI and overstated future work.
- Build-plan entries still described magic-link authentication and marked implemented disconnect/owner authorization work as incomplete.
- Engineering rules and the audit described Hausa rather than the agreed Spanish locale; corrected in PR #42 and this documentation follow-up.

## Maintenance debt

1. `owner_login_challenges` remains in the Drizzle schema and migration history even though the current pilot no longer uses email challenges. Do not edit or delete an already-applied migration. Confirm production usage, then add a forward-only cleanup migration and remove the unused schema model when safe.
2. `src/lib/auth/github-oauth.ts` contains an old OAuth client/token implementation, while the current GitHub OAuth routes only redirect to sign-in. Confirm no imports remain, then remove the unused helper and stale environment references. Keep redirects only if they are intentionally retained for backwards compatibility.
3. `GITHUB_APP_CLIENT_ID` and `GITHUB_APP_CLIENT_SECRET` are not part of the current App-installation flow documented for the pilot. Audit their use and remove unused production secrets after code references are removed.
4. The six curated projects still use a static catalogue while repository metadata and newer drafts use Neon. Complete the owner-approved migration only after verifying repository identity, content parity, translations, slugs, and no duplicate public entries.
5. The current inventory GET recovery flow should be replaced by an explicit command as described above.

## Operational release status

At review time, PR #39 was merged into `main` at `6a256980ca9ddd0d001d298def11ce24da2a52a9`. The latest Vercel production deployment visible to this review was still `3d2a1f61b57355f167941b43d487e55b02d7fd0a` (the PR #38 merge). The PR #39 merge commit had a failing Vercel status associated with the Hobby deployment quota, and no production deployment for that merge was visible in the deployment list.

Do not treat PR #39 diagnostics or the changes on this review branch as live in production until a READY production deployment on the merged `main` commit (or a later descendant) is verified.

## Recommended order of work

1. Fix source fingerprinting so metadata-only changes reliably regenerate content.
2. Make inventory GET read-only and move installation recovery to an explicit POST action.
3. Add application-level tests and make them required on PRs.
4. Complete English/French/Hausa locale support and add key-coverage validation.
5. Centralize CSRF/origin validation and add webhook rate limiting.
6. Improve safe observability for database fallback and background processing.
7. Retire unused auth artifacts with forward-only database migrations.
8. Complete curated-project migration and perform production smoke tests.

## Verification checklist

- [ ] `npm run lint`
- [ ] `npm run typecheck`
- [ ] `npm run build`
- [ ] Unit/integration test suite (not yet configured)
- [ ] `npm run db:verify` against the dedicated verification database
- [ ] GitHub App install, suspend, resume, permission change, and uninstall tests
- [ ] Webhook HMAC, duplicate delivery, delayed event, and reconciliation tests
- [ ] README and metadata-only update tests
- [ ] Private-content consent/revocation race tests
- [ ] First publication, automatic update, rollback, and last-known-good tests
- [ ] Owner authorization and CSRF tests
- [ ] Public and owner workspace production smoke tests
