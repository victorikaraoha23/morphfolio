# MorphFolio Security Review

**Date:** 27 December 2026  
**Scope:** Static source review of `main` at `ce18a9a8f3b5c745f897ad44ac81b8219c2e8912`, plus current security/product documentation.  
**Method:** Route inventory, authentication/session inspection, GitHub integration review, generated-markup boundary review, and comparison with OWASP guidance. This is not a penetration test, dependency audit, or proof of production configuration.

## Executive summary

The codebase already has several important controls: owner identity allowlisting, encrypted/revocable sessions, workspace-scoped data access, same-origin checks on browser mutations, GitHub OAuth state validation, signed GitHub webhooks, signed QStash dispatches, bounded webhook payloads, deduplicated deliveries, generated HTML/CSS sanitization, and a sandboxed preview iframe.

The largest remaining risks are abuse resistance and verification coverage—not a reason to replace the architecture.

## Controls observed in source

| Area | Evidence | Assessment |
|---|---|---|
| Owner identity | `src/lib/auth/session.ts`, GitHub OAuth callback | Session is restricted to configured GitHub owner ID/login and configured email. Production uses database-backed revocable sessions. |
| Session cookie | `src/lib/auth/session.ts` | HTTP-only, Secure in production, SameSite=Lax, path `/`, seven-day expiry; encrypted stateless mode remains available outside production. |
| OAuth CSRF | `src/app/api/auth/github/route.ts`, callback, `src/lib/auth/oauth-security.mjs` | Random state cookie and constant-time state comparison are present. |
| Workspace authorization | `src/lib/cms/collection-handlers.ts` and owner API routes | Generic CMS handlers resolve the authenticated workspace and scope reads/writes by workspace and portfolio. Individual routes also use workspace-scoped access. Needs route-level negative tests. |
| Mutation origin checks | `src/lib/security/request-origin.mjs` and owner mutation routes | Same-origin helper rejects absent, malformed, and cross-origin Origin values. Confirm every mutation route remains covered as routes evolve. |
| GitHub App | `src/lib/github/app.ts`, install callback and publishing routes | Source access and publishing are separate paths. Current permission set includes Metadata read, Contents read/write, Pages read/write; no Administration permission. |
| GitHub webhook | `src/app/api/webhooks/github/route.ts`, `src/lib/github/webhook-security.mjs` | HMAC SHA-256 verification, delivery deduplication, bounded body, and event validation. |
| Internal worker | `src/lib/jobs/qstash.ts`, internal worker routes | Signed dispatch validation and durable job state/lease checks. |
| AI output | `src/lib/templates/ai-authored-site.ts` | Generated HTML is sanitized; generated output is constrained to HTML/CSS. |
| Preview isolation | `src/components/owner/templates/template-preview.tsx` | Preview iframe uses an empty sandbox attribute; scripts and same-origin access are not granted. |
| Response headers | `next.config.ts` | `nosniff`, `DENY` frame policy, strict-origin referrer policy, and restrictive Permissions-Policy are present. CSP and HSTS are not configured in this file. |

## Prioritized gaps

### P0 — Rate limits and resource budgets

- No explicit webhook request-volume limiter is evident. HMAC verification and delivery deduplication do not prevent a high volume of valid or invalid requests from consuming function capacity.
- Expensive owner actions—AI generation, repository sync/discovery, export, and publishing—need burst limits and concurrency controls in addition to the existing monthly generation-count cap. A generation-count cap is not a monetary spend limit.
- Prefer a staged Vercel Firewall/WAF rule for webhook ingress (log first, review real GitHub retries, then challenge/rate-limit carefully) and atomic server-side limits for authenticated expensive actions. Do not rely on per-instance in-memory counters in serverless functions.

### P0 — Security regression tests

- Add a route inventory test requiring every owner mutation to authenticate, resolve workspace scope, and enforce same-origin requests.
- Add negative tests for cross-workspace object IDs, missing/invalid Origin, unauthenticated calls, forged GitHub webhook signatures, replayed delivery IDs, and invalid QStash signatures.
- Test GitHub install ownership and publishing destination ownership at the route boundary, not only through helper tests.

### P1 — Content Security Policy

- Add a CSP in report-only mode first. Inventory Next.js inline scripts, analytics, image hosts, GitHub OAuth redirects, and the preview iframe before enforcing it.
- Keep `frame-ancestors 'none'` for the application; the portfolio preview remains an isolated sandboxed iframe.
- Do not add broad `unsafe-eval`, wildcard network access, or `allow-same-origin` to generated preview frames to make the policy pass.

### P1 — AI and untrusted source content

- Treat user briefs, imported README text, repository metadata, uploaded files, and model output as untrusted data.
- Keep server-authoritative conversation history; do not trust client-supplied `assistant` or `tool` roles as authority.
- Ensure model output cannot authorize GitHub access, change workspace ownership, mark content approved, or trigger publication.
- Preserve strict schemas, factual evidence checks, HTML/CSS sanitization, and no generated JavaScript execution in the application process. Any future JS/build support requires an isolated runner with no application secrets, bounded CPU/memory/time, default-deny network, and a controlled dependency policy.

### P1 — Dependency and supply-chain controls

- Keep lockfile-based installs, automated dependency scanning, and CI checks.
- Review new packages for install scripts, transitive dependencies, maintenance health, and whether the capability can be implemented without another dependency.
- Do not add arbitrary generated-site npm dependencies in the application runtime.

### P2 — Observability and incident readiness

- Log safe event codes, route, duration, and request/job IDs; never log session tokens, GitHub tokens, private README bodies, full user prompts, or webhook payloads.
- Add an owner-facing operational signal when dynamic portfolio data or background processing falls back or becomes unavailable.
- Verify backup/restore, webhook secret rotation, GitHub App suspension/uninstall, session revocation, and queue recovery procedures.

## Reference standards

- [OWASP API Security Top 10](https://owasp.org/projects/api-security-project): object-level authorization, broken authentication, unrestricted resource consumption, and security misconfiguration.
- [OWASP LLM Prompt Injection Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/LLM_Prompt_Injection_Prevention_Cheat_Sheet.html): untrusted conversation/source content, server-authoritative history, least privilege, and enforcement at tool boundaries.
- [OWASP ASVS](https://owasp.org/www-project-application-security-verification-standard/): use as a verification checklist for authentication, access control, input validation, output encoding, and API security.

## Release rule

Do not claim MorphFolio is "hack-proof" or penetration-tested. Security work is risk reduction and verification. Do not enable public signup, paid plans, or customer self-service multi-tenancy until cross-tenant negative tests, abuse controls, account lifecycle, and legal disclosures are complete.
