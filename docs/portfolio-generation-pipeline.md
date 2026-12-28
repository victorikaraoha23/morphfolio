# Portfolio generation pipeline

MorphFolio generates a static portfolio website, not a general-purpose application. The model owns the visual direction, page composition, copy and CSS. MorphFolio owns verified inputs, job lifecycle, validation, rendering, revisions and publication safety.

## Request lifecycle

1. The authenticated owner submits a natural-language brief and optional conversation context.
2. The API captures a workspace-scoped snapshot of verified profile, project, experience, education, skill and social-link data.
3. The usage guard reserves one generation and creates an idempotent durable job.
4. QStash dispatches one worker invocation. A database lease prevents duplicate deliveries from advancing the same job concurrently.

## Fast-path generation

The worker now completes the normal generation path in one Vercel Function invocation (60-second platform limit, 54-second internal deadline):

1. Plan — create the site title, art direction, reusable class vocabulary and one to three page briefs.
2. Author pages concurrently — generate all missing page fragments in parallel, validate each page, and checkpoint successful pages together. If one page fails, successful pages remain checkpointed.
3. Stylesheet — generate raw CSS against the actual page markup, parse it with PostCSS, validate it, and checkpoint it.
4. Quality gate — validate the assembled design, check links/IDs/accessibility/motion/responsive CSS and render the candidate through the exact production static renderer.
5. Bounded repair — make at most one diagnostics-driven repair pass when deterministic checks find fixable issues; the sitemap must remain unchanged.
6. Finalize — create the immutable private revision and close the generation job.

This removes the old one-model-stage-per-QStash-delivery design. Production logs showed successive stage deliveries roughly five minutes apart even though individual model calls took only seconds. A successful generation no longer waits for multiple queue round-trips.

## Durable recovery and retries

The job checkpoints its plan, completed pages, stylesheet and repaired design. The worker schedules one delayed watchdog for crash recovery; it is not used to advance normal generation stages. If a function is interrupted, the watchdog resumes from the last committed checkpoint.

A generation has two bounded attempts:
- Attempt one uses the configured primary model.
- If any stage fails with invalid output or a retryable provider error, the same job is requeued after a short backoff and attempt two uses the configured fallback model.
- Checkpoints do not reset the attempt counter. This ensures a failed stylesheet or page is actually retried with the alternate model instead of silently returning to the primary model.
- Successful page outputs are preserved when another page in the same parallel batch fails.

Transient provider failures, timeouts, rate limits and invalid model output are retryable. Authorization, invalid snapshots and configuration failures are not. Existing revisions and the live GitHub Pages site remain untouched on failure.

## Output safety and quality gates

- Planning, page authoring and repair return ordinary text JSON. MorphFolio parses it locally and validates it with stage-specific Zod schemas. Provider-enforced structured output is deliberately not used for this website pipeline because it previously caused AI_NoOutputGeneratedError in production.
- The stylesheet stage returns raw CSS, optionally strips a complete Markdown fence, parses with PostCSS and validates with Zod. The output budget is 6,000 tokens and the CSS contract accepts up to 32 KB.
- Before schema validation, a deterministic markup normalizer canonicalizes a short allowlist of common model aliases (for example singular experience/education, company/organization, degree/qualification, and technology item shorthand). It removes inline styles and event handlers, downgrades unverified external anchors to inert text, and removes remote images. It does not widen the Mustache allowlist.\n- Mustache templates are parsed and checked against the exact view-model allowlist. Known scalar fields such as endDate and label may be used as truthy sections inside their corresponding collections; unknown fields remain rejected.
- Page markup must retain semantic main and h1 landmarks. Scripts, inline event handlers, forms, embeds, unsafe URLs and model-invented external assets are rejected.
- CSS is sanitized. Unsupported at-rules, remote URLs, executable references and unsafe declarations are removed or rejected. Standard CSS child combinators (>) remain supported; the sanitizer rejects markup-like selectors rather than blanket-rejecting angle brackets in the entire stylesheet.
- The candidate snapshot is checked against the production snapshot schema. The production static renderer must produce every planned HTML page before a revision can be marked successful.
- Provider diagnostics may record safe error classes, finish reason, output length, CSS parser line/column and bounded schema issue summaries. Prompts, repository excerpts, credentials and raw model output are never logged.
- Generated code is never executed as application code.
- Content-completeness fallbacks add only missing profile fields and recognize exact literal profile values already present, avoiding duplicate profile blocks when the model chose to render a supplied value directly.\n- A generation only creates a private revision. Publishing remains a separate, explicit owner action.

## Models and cost

The currently verified Vercel AI Gateway configuration remains:
- Primary: google/gemini-2.5-flash-lite
- Fallback: google/gemini-2.5-flash

A test against the connected team showed the newer Gemini 3.1 Flash Lite model was not available on the team's Free AI Gateway tier (HTTP 403). Do not change the configured model IDs until a candidate is both callable by the team and tested on the full page/CSS output contracts. The $5 monthly project budget remains unchanged; it is a spend cap, not prepaid credit.

## Verification boundary

Unit, integration, TypeScript, lint and production-build checks validate deterministic behavior. A standalone model fixture validates the provider and rendering contracts. Neither substitutes for a real authenticated Studio → QStash → database → renderer → preview workflow. Do not call the builder production-ready until a deployed authenticated generation creates a revision successfully and a separate GitHub Pages publish smoke test succeeds.
