# Portfolio generation pipeline

MorphFolio generates a small static portfolio site, not a general-purpose application. The model is responsible for page content and visual direction; MorphFolio remains responsible for the job lifecycle, validation, rendering, persistence, preview, and publication boundary.

## Request lifecycle

1. The authenticated owner submits a brief and optional conversation context.
2. The API captures a workspace-scoped snapshot of verified profile, project, experience, education, skill, and social-link data.
3. The usage guard reserves one generation and creates an idempotent durable job.
4. QStash dispatches a worker. The worker uses a lease so duplicate deliveries cannot concurrently advance the same job.

## Resumable stages

The worker processes one bounded unit per invocation:

1. **Plan** — generate a site title, art direction, CSS class vocabulary, and one to three page briefs.
2. **Author pages** — generate one page at a time. A page is validated and checkpointed before the next page starts.
3. **Stylesheet** — generate and sanitize the CSS, then checkpoint it.
4. **Quality check** — validate the assembled schema and run the production static renderer against a candidate snapshot.
5. **Finalize** — create the immutable portfolio revision and mark the generation job successful.

The checkpoint stores the plan, completed pages, and stylesheet. If a worker times out or a provider fails, the next delivery resumes from the last successful checkpoint. A malformed page is not checkpointed, so the retry regenerates that page rather than the entire site.

## Bounded retries

Each stage gets two worker attempts. Each attempt can try the configured primary model and then the configured fallback. This gives a bounded retry budget and prevents one failed page from restarting completed work. Transient provider failures and invalid structured output are retryable; deterministic input, authorization, and configuration failures are not.

## Output safety and quality gates

- Model output must satisfy explicit Zod schemas.
- Page markup must parse as Mustache and retain semantic `main` and `h1` landmarks after rendering.
- CSS is parsed and sanitized; unsupported at-rules, remote URLs, scripts, and unsafe declarations are removed or rejected.
- The candidate snapshot is checked against the production snapshot schema.
- The same static renderer used by preview must produce every planned HTML page before a revision can be marked successful.
- Provider timeouts are bounded below the worker's serverless execution limit; safe provider error diagnostics record error class, status and code without storing prompts, repository excerpts, credentials or raw model output.
- Generated code is never executed as application code.
- A generation only creates a private revision. Publishing remains a separate, explicit owner action.

## Reliability boundary

This architecture makes failures recoverable and prevents an unsuccessful attempt from replacing the last successful revision or live site. It cannot guarantee that an external model provider is always available or that every creative result will meet subjective design expectations. The current automated quality gate validates structure, sanitization, and static rendering; it is not a full cross-browser visual-regression test. Browser-level visual QA is a separate improvement, not something this pipeline claims to have completed.
