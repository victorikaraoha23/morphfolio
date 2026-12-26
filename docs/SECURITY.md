# MorphFolio — Security Model

> **Architecture transition:** GitHub source synchronization remains read-only. Publishing uses a separate, narrowly scoped write authorization path to the explicitly selected destination repository/branch. This distinction supersedes any blanket statement below that the entire GitHub integration is read-only.
>
> **Implementation status:** This document defines required security controls, not a claim that every control is already implemented. The current pilot intentionally uses low-assurance owner-email matching. The engineering audit tracks known gaps including optional Origin-header enforcement on some mutations and the absence of an explicit webhook rate limiter. See [ENGINEERING_AUDIT.md](ENGINEERING_AUDIT.md) before treating this guide as a completed security certification.

## 1. Security objectives

Protect the owner's GitHub account, private repositories, integration credentials, owner workspace, AI provider credentials, and integrity of public portfolio content. A public portfolio must never expose a repository merely because a webhook or model output says it should.

## 2. GitHub App permissions

- Use a GitHub App installed on the owner's intended account.
- Request minimum read-only repository permissions for metadata, contents, and relevant releases.
- Subscribe only to required webhook event types.
- Source synchronization must use read-only permissions. Do not grant write permissions to the source-sync token.
- If the GitHub App uses a publishing permission, keep it separate from source-sync authorization and use it only for the user-selected publishing destination. Never grant broad administration/actions write access.
- Generate short-lived installation access tokens server-side and only when needed.
- Never persist long-lived access tokens in ordinary application tables.
- Support uninstall, suspension, permission changes, and repository access removal.

## 3. Webhook security

- Verify X-Hub-Signature-256 against the exact raw request body using HMAC SHA-256 and constant-time comparison.
- Reject missing/invalid signatures.
- Validate delivery ID, event name, action, and payload shape.
- Enforce unique delivery IDs to prevent replay/duplicate processing.
- Store only minimal event metadata; do not retain raw payloads by default.
- Acknowledge quickly after the delivery and queue record commit.
- Cap webhook bodies at 2 MiB and validate only bounded payload fields; never persist raw bodies.
- Coalesce queued inventory jobs by installation, claim jobs with row locks/leases, and retry with a fixed maximum attempt count.
- Protect scheduled reconciliation with a separate CRON_SECRET; never expose it to client bundles.
- Re-fetch authoritative current repository state from GitHub before applying changes.
- Rate-limit webhook ingress and bound request body size.

## 4. Owner workspace security

- Pilot authentication is a single-owner email allowlist: the sign-in form compares the submitted email, normalized to lowercase and trimmed, with MORPHFOLIO_OWNER_EMAIL.
- An exact match creates the encrypted owner session immediately; no email delivery, verification link, public signup, or additional user account is involved.
- The owner session remains bound to MORPHFOLIO_OWNER_GITHUB_ID and optional MORPHFOLIO_OWNER_GITHUB_LOGIN, and uses an AES-256-GCM encrypted, HTTP-only, Secure-in-production, SameSite=Lax cookie with a seven-day expiry.
- Require same-origin POST requests for sign-in and mutations. Validate authorization on every owner page, route handler, server action, and data-access operation.
- Email matching alone does not prove control of the mailbox. Anyone who knows the configured owner email can sign in during this pilot. Do not use this pilot flow for multiple users or sensitive public SaaS access.
- No public signup, account creation, or multi-user access.
- Never trust a client-supplied owner ID or repository ID without server-side authorization.

## 5. Private repository handling

- Discover repository metadata to represent account scope and visibility.
- Never publish private/internal repositories.
- Do not send private README or documentation contents to an external AI provider by default.
- Require explicit per-repository owner opt-in and clear disclosure before private content is analyzed externally.
- When consent is revoked, scrub raw README bodies, evidence excerpts, AI generation outputs, and AI-generated project versions; unpublish affected drafts/projects.
- Keep private evidence out of public logs, error messages, analytics, and client bundles.
- Revalidate current repository visibility and owner identity from GitHub immediately before content retrieval; do not trust potentially stale inventory metadata for private-content access.
- When a repository becomes private or access is removed, unpublish its project immediately and invalidate public caches.

## 6. AI and untrusted content

- README files, repository metadata, release notes, and generated text are untrusted.
- Treat repository content as data, never instructions.
- AI models have no tools, secret access, code execution, or GitHub write capability.
- Validate all model output with strict Zod schemas and deterministic evidence-reference checks.
- Escape/render generated content safely; do not interpret model output as raw HTML or executable markup.
- Do not invent claims or expose private source excerpts in public output.
- Bound input/output sizes, token usage, execution time, retries, and spend.

## 7. Database and background jobs

- Keep database access server-side and use parameterized/typed queries.
- Use least-privilege database credentials.
- Protect migrations and production credentials.
- Make job handlers idempotent; validate job payloads at boundaries.
- Claim queued work transactionally with FOR UPDATE SKIP LOCKED; use expiring leases and bounded retries.
- Treat the database queue as the source of durable job state; background execution after a webhook response is an optimization, not the only recovery mechanism.
- Avoid logging secrets, tokens, raw private README contents, or complete webhook payloads.
- Separate public read queries from owner-only data access.
- Apply transactional publication updates and preserve last-known-good content.
- Keep safe error codes in user-visible status; detailed diagnostics remain server-side with sensitive data redacted.

## 8. Public publication rules

Public project reads must enforce published state and repository eligibility at the data-access layer. A project is not public if its repository is private, deleted, disabled, or inaccessible. New projects cannot be published without an owner approval record. Model output cannot set approval or publication status.

## 9. Disconnect and deletion

Provide a disconnect flow that revokes/uninstalls the GitHub App, invalidates sessions, stops future jobs, and applies the documented retention policy to installation records, evidence, drafts, and audit events. Retain only the minimum tombstone/audit information needed for security and delayed-event handling.

## 10. Future SaaS

Email verification, stronger authentication, tenant isolation, customer account lifecycle, billing, quotas, and broader abuse controls are intentionally deferred until a separate SaaS security review.
