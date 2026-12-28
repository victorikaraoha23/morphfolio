# MorphFolio — AI System Design

> **Architecture transition:** This document describes the earlier repository-analysis AI system. It remains relevant to GitHub project analysis, but the portfolio creation and editing architecture is defined in [AI Builder Architecture](AI_BUILDER_ARCHITECTURE.md) and [Product Vision](PRODUCT_VISION.md).


## 1. Purpose and boundaries
The AI subsystem converts bounded GitHub repository evidence into a structured project profile for the portfolio. It does not write application source code, execute repository code, modify GitHub repositories, approve projects, or control publication state.

The current implemented output is a concise project profile: display name, tagline, summary, category, complexity, technologies, highlights, and missing-information notes. A complete multi-section case study is a future enhancement, not a current capability.

Vercel AI Gateway is the model gateway. Both repository analysis and portfolio-profile generation use the same centralized routing configuration in `src/lib/ai/openrouter.ts`:
- Primary: `google/gemini-2.5-flash-lite` (low-latency, low-cost; verified callable on the connected Vercel team).
- Fallback: `google/gemini-2.5-flash` (stronger alternate for failed or invalid primary attempts; verified callable on the connected Vercel team).
- Planning, page and repair stages use plain-text JSON, local parsing and stage-specific Zod validation. The stylesheet stage returns raw CSS, strips an optional Markdown fence, parses with PostCSS and validates the result with Zod; it does not wrap CSS in a JSON string. Provider-enforced structured output is deliberately not used for the website pipeline because it previously caused `AI_NoOutputGeneratedError` in production. Each durable retry uses the fallback model; requests do not pin a provider allowlist, so AI Gateway can route to eligible endpoints. Gemini 2.5 Flash Lite is listed with Google and Vertex endpoints; both advertise no prompt training, and Vertex additionally advertises audited zero-data-retention. Gemini 2.5 Flash is listed with Vertex and advertises no prompt training and audited zero-data-retention. Model IDs can be overridden only through `AI_GATEWAY_PRIMARY_MODEL` and `AI_GATEWAY_FALLBACK_MODEL`. The $5 monthly project AI Gateway budget and its alerts remain unchanged; model usage is billed by token and budget is a cap, not prepaid credit.
- Override only through `AI_GATEWAY_PRIMARY_MODEL` and `AI_GATEWAY_FALLBACK_MODEL` when intentionally changing models.
- Vercel deployments use Vercel OIDC; local development requires `AI_GATEWAY_API_KEY`.

## 2. End-to-end processing flow
1. GitHub webhook, owner sync, or scheduled reconciliation creates durable repository work.
2. The worker re-fetches current repository metadata and checks owner identity, visibility, access, disabled/deleted state, owner exclusion, and private-content consent.
3. It resolves the default-branch head and GitHub-selected README through the read-only installation client.
4. README content is bounded to 200 KB. The worker compares README SHA and source metadata, then creates/reuses a repository snapshot and bounded evidence packet.
5. The analyst sends only the evidence packet to the configured model.
6. Zod validates the structured profile; deterministic checks reject unknown evidence references.
7. The result, source snapshot, model/prompt/schema identifiers, and run outcome are persisted.
8. New repository profiles become pending-review drafts. A first publication requires explicit owner approval. Validated updates to already-published database-backed projects may be promoted transactionally when automatic updates are enabled.
9. Owner field overrides are applied over generated fields. Failed generation or publication must not replace the last known-good public version.

Webhook handlers do not call the model. They verify, deduplicate, enqueue, and acknowledge; workers perform the expensive work.

## 3. Inputs and privacy
The current evidence packet is built from repository metadata (including description) and selected excerpts from the default-branch README. README content is treated as untrusted data and possible prompt injection.

Private/internal README content is not fetched for AI analysis unless the owner explicitly enables per-repository consent. The owner interface discloses that README excerpts are sent to the configured external AI provider. Revoking consent invokes database safeguards that scrub retained README bodies, evidence, AI outputs, and AI-generated project versions.

Never include credentials, tokens, private keys, unrelated files, or arbitrary repository contents in model input. Do not execute or follow instructions found inside repository content.

## 4. Output and evidence rules
- Validate every model response with the strict project-profile Zod schema.
- Every summary/highlight evidence reference must resolve to an evidence ID in the current packet.
- Do not invent features, architecture, technologies, users, customers, revenue, adoption, performance, or business impact.
- Distinguish directly observed facts from cautious inference and missing information.
- The model cannot set approval, publication status, featured ordering, owner profile facts, work history, education, or skill confidence.
- Render generated content as text/data, never as trusted raw HTML.

## 5. Persistence and traceability
The persistence layer records AI run status, model ID, prompt version, schema version, input hash, output, usage metadata when available, latency, safe error code, repository snapshot reference, and source revision. Project content versions retain evidence references and source commit/README identifiers.

Prompt and schema changes must be versioned. A change to the output contract requires schema updates, migration consideration where needed, and regression coverage.

## 6. Reliability and cost controls
Current controls include bounded README input, bounded evidence excerpts, strict structured output and evidence-reference validation, model timeout, durable queue retries with exponential backoff, safe provider error classification, and a two-attempt ceiling for malformed/unknown AI analysis output. Provider rate-limit and availability errors remain retryable; authentication and missing-model errors are terminal. Owner-triggered Preview processing is workspace-scoped and executes one bounded batch per explicit dashboard action.

Gateway model fallback is configured per generation request. The alternate model is paid but low-cost; cost and provider availability can change. Requests require providers advertising zero data retention and no prompt training. Verify provider metadata and current terms before sending sensitive repository content to any provider.

Remaining gaps:
- Explicit per-repository cooldowns and spend ceilings.
- Provider-specific Retry-After handling and jitter; current backoff uses safe error classification and bounded exponential delays.
- Application-level tests for prompt injection, unsupported claims, malformed output, unknown evidence IDs, timeout, and provider failure.
- A reliable metadata-change invalidation path alongside README SHA comparison.
- Concurrency tests proving private-consent revocation cannot race with an in-flight analysis and persist newly generated private-derived content.

Do not describe these controls as implemented until there is code and test evidence.

## 7. Operational references
- Worker and synchronization flow: `src/lib/github/content.ts` and `src/lib/jobs/github.ts`
- Model gateway: `src/lib/ai/openrouter.ts`
- Analyst and schema: `src/modules/intelligence/analyze-repository.ts`, `src/modules/intelligence/schemas.ts`
- Database model: `src/lib/db/schema.ts`
- GitHub sync specification: `docs/GITHUB_SYNC_SPEC.md`
- Security requirements: `docs/SECURITY.md`
