# AI Website Generation Reliability Review

Date: 2026-12-27

## Current status — 2026-12-28

This section supersedes the model-routing and output-format decisions below where they differ.

- The previous Qwen/DeepSeek pair was not callable on the connected Vercel Free team (HTTP 403). The current pair is Gemini 2.5 Flash Lite primary and Gemini 2.5 Flash fallback. Both were tested successfully through the connected Vercel AI Gateway account. Production and Preview environment variables were updated together; the $5 monthly budget was left unchanged.
- Planning, page and repair stages request plain-text JSON and parse it locally with `parseJsonObjectResponse`, followed by stage-specific Zod validation. The stylesheet stage returns raw CSS, strips an optional Markdown fence, parses with PostCSS and validates with Zod rather than escaping an entire stylesheet inside JSON. Do not reintroduce AI SDK `Output.object` for the website pipeline: production previously raised `AI_NoOutputGeneratedError` when provider-enforced structured output returned no usable object.
- The pipeline now uses a generic retry instruction for the active stage rather than repeating planning-stage field requirements during page, stylesheet, and repair retries. Hard-coded provider allowlists were removed so AI Gateway can route across eligible endpoints.
- A real Preview pipeline smoke run successfully generated the plan and homepage HTML. It then exposed unsupported Mustache syntax in another page and brittle JSON-encoded CSS output. The prompt extraction anchor and strict Mustache instructions are fixed in source; raw CSS generation is implemented but still awaits deployment and a repeat smoke run. The remaining release gate is a full successful Studio generation through QStash, database checkpoints, HTML/CSS validation, rendering, and the preview UI.


## Executive finding

The production failure was not one isolated prompt bug. The website pipeline depended on provider-enforced structured output, while the configured models sometimes returned a successful provider response with no usable structured text. The AI SDK then raised `AI_NoOutputGeneratedError`. AI Gateway's model fallback does not reliably solve this case because a provider can return HTTP 200 even when the content is unusable. The old worker also spent one short serverless invocation trying both models, leaving insufficient time for long HTML/CSS responses.

The reliability fix moves output correctness into MorphFolio and model fallback into the existing durable job retry boundary.

## Changes

1. **Plain-text model responses, local JSON parsing.** Website stages no longer use `Output.json`/`Output.object`. They request one JSON object as ordinary text, extract one complete object, and validate it with the stage's Zod schema. Truncated, empty, malformed, filtered, or schema-invalid output fails the attempt before a checkpoint is written.
2. **One model per durable attempt.** Attempt one uses `alibaba/qwen3.7-flash`; the QStash retry uses `deepseek/deepseek-v4.1-flash-1017`. Each model gets the full stage timeout. AI Gateway can still fail over across eligible providers for the selected model. The website pipeline does not spend half a 60-second function trying a second model.
3. **Bounded output and reasoning budgets.** Planning uses minimal reasoning; page, stylesheet, and repair stages disable reasoning so output tokens are spent on the actual website. Output caps/timeouts are plan 1,600/45s, page 3,600/50s, stylesheet 3,000/45s, and repair 4,200/52s. The worker remains bounded at 60 seconds.
4. **Stylesheet stage receives the actual generated page markup.** CSS generation now sees the page structure and classes it must style, not only the abstract plan/class-name list. This lets it produce correct rules for the actual navigation, headings, project index and responsive structure.
5. **Private provider routing.** AI Gateway requests are restricted to a curated allowlist of providers currently advertising zero data retention and no prompt training, sort eligible providers by throughput, and disable session affinity. The implementation deliberately avoids the per-request `zeroDataRetention` flag because the Vercel team is on Hobby and that flag requires purchased credits or Token Pass. Instead, it uses the provider allowlist; both configured models are available through Vercel monthly free credits. If no allowlisted provider is available, the request fails closed.
6. **Strict template validation.** A new Mustache binding validator rejects unknown collection names, invalid field aliases, dot variables, unescaped output, partials, and mismatched sections. Page schemas also require exactly one `main#main` and one `h1`, reject inline styles, scripts, event handlers, executable/data URLs, forms and unsupported embeds, and require external links and image sources to use verified Mustache bindings rather than model-invented destinations.
7. **Stronger final website QA.** Static QA checks CSS parsing and allowed properties/at-rules, remote/executable CSS references, responsive width breakpoints, reduced-motion behavior, explicit primary-heading typography, navigation list reset/layout, invalid IDs, broken ARIA references, broken in-page links, unsafe HTML and missing image alternatives.
8. **Content coverage bug fix.** `ensureContentCoverage` previously inspected only the first Mustache loop for a collection. A common navigation loop could therefore hide the complete project loop later in the page and cause a second, duplicate projects section to be appended. It now checks every matching collection loop.
9. **Retry backoff.** Provider rate limits now wait 45 seconds before the alternate-model attempt; provider outages wait 30 seconds. Other retryable failures use the existing 15-second delay.
10. **Spend protection.** Portfolio-generation requests now have a default burst limit of five per workspace per ten minutes. Failed attempts count toward the burst limit even though they do not consume the monthly successful-generation allowance.

No database schema migration is required for these changes. A $5 monthly Vercel AI Gateway project budget is also active, includes BYOK usage, and alerts at 50%, 75% and 100%. This is an enforced soft limit: a request already in flight can cross the threshold, but later requests are rejected until reset.

## Production evidence and model checks

Production runtime logs showed `AI_NoOutputGeneratedError` at the planning stage after the structured-output request. Earlier attempts also returned provider HTTP 400 errors. The 24-hour AI Gateway usage report showed Qwen requests averaging about 37 seconds and the old Flint fallback averaging about 20 seconds. The old fallback's low published throughput made it a poor choice for long HTML/CSS generation.

Live AI Gateway smoke calls confirmed that both the Qwen primary and DeepSeek alternate respond. A generated page/stylesheet fixture was then passed through the local Zod/Mustache/HTML/CSS validation and static renderer. The raw model output exposed exactly the types of issues now rejected by the pipeline (incorrect Mustache aliases, missing heading typography, and default bulleted navigation). After correcting the fixture, browser QA passed at 1440px desktop and 390px mobile: no horizontal overflow, one main landmark and h1, all supplied project/skill/experience/education/social records rendered, no duplicate completeness section, horizontal unbulleted navigation, no scripts, and no browser errors.

This fixture test exercises live model output plus the local validation/renderer/browser stages. It is **not** a substitute for a full authenticated QStash + database job on the deployed preview.

## Verification

- ESLint: passed.
- TypeScript: passed.
- Unit tests: 169 passed.
- GitHub Pages integration tests: 5 passed.
- Authenticated Playwright E2E: 18 passed against an isolated local PostgreSQL database with seeded owner/session and cross-tenant fixtures.
- Standalone TypeScript check: passed.
- Synthetic live-model website render/browser QA: passed after correcting the raw fixture as described above.
- CI run 1121 passed all three jobs (verification, database integration and browser E2E) on the previous branch head, including its production build and dependency audit. The latest privacy-redaction changes require a fresh CI run.

The local Next.js production build after the latest changes was killed by the sandbox memory limit during Next's internal type-check; the standalone TypeScript check passed. A fresh CI build is the release check for the latest head. Local `npm audit` was blocked by the package registry returning HTTP 405 for its advisory endpoint; the previous CI production dependency audit passed. Knip's unused-code scan could not run because its parser exhausted the sandbox's available ArrayBuffer memory. ESLint is clean, but this does not establish that every unused export/file has been removed.

## Remaining release gates

1. Deploy this change to a Vercel preview and run one real authenticated portfolio-generation job through the actual Studio API, QStash worker, database checkpoints, static renderer, and preview UI.
2. Repeat with a forced primary-model failure to verify the durable retry selects DeepSeek and resumes the same stage without losing prior checkpoints.
3. Add a database-backed E2E case for a successful AI generation and for failure preserving the last successful revision.
4. Re-run dependency security scanning when the npm advisory endpoint is available; complete a manual unused-export/dead-file review before public SaaS onboarding.
5. Keep the product owner-only until signup, tenant isolation review, billing/plan enforcement, abuse monitoring and public-SaaS security review are complete.

Do not call the generator production-ready until release gates 1–3 pass on the deployed preview.
