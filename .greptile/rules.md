# MorphFolio review rules

- Review changes in the context of the full application flow, not only the diff.
- Trace authentication and authorization from route entry points through service and database operations. Owner-only operations must enforce ownership server-side.
- Treat GitHub repository data, README content, user briefs, and all AI-generated markup as untrusted. Check for prompt injection boundaries, HTML attribute/context escaping, URL validation, sanitization, and safe rendering.
- GitHub App permissions must remain least-privilege. Never introduce broad repository administration permissions or write to a user's default branch.
- Publishing is a separate, explicit owner action. Check ownership markers, branch safety, idempotency, retries, concurrent publishes, and preservation of unrelated files.
- For AI generation, trace the complete pipeline: input assembly, model call, structured output validation, repair, sanitization, rendering, browser/visual QA, persistence, and failure recovery. A failed generation must not replace the last known-good revision.
- For asynchronous jobs and webhooks, inspect signature verification, replay protection, deduplication, transaction boundaries, race conditions, timeout behavior, and retry semantics.
- For database changes, verify forward migration behavior, constraints, indexes, data preservation, rollback implications, and integration tests against PostgreSQL.
- Flag security and correctness defects with concrete exploit or failure scenarios. Avoid speculative findings and style-only nitpicks.
- A passing CI suite is necessary but does not replace reviewing business logic, authorization boundaries, and failure paths.
