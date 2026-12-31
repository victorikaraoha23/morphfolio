# AI generation reliability review

**Status:** generation core improved; full authenticated production workflow still requires a fresh smoke test.

## Current production incident

The merged Gemini reliability fix reached production, but the first real owner generation still failed. Vercel runtime logs established the sequence:

- Planning succeeded in 3.1 seconds.
- Home and projects pages succeeded in 1.9 and 2.7 seconds.
- The About page first failed because the validator rejected known optional scalar sections (endDate and label) even though those are valid Mustache sections for fields in their current collection. The alternate model happened to produce a valid page.
- The stylesheet failed on both configured models. The previous CSS output cap was only 3,000 tokens; the failure path did not record finish reason or safe parser diagnostics, so truncation could not be distinguished from invalid CSS.
- The worker advanced one stage per QStash delivery. Runtime timestamps showed roughly five minutes between successful stage logs despite model calls taking seconds. This made the normal path unnecessarily slow.
- The first rendered AI fixture also exposed a duplicate profile fallback block: completeness logic appended the entire profile whenever any one profile binding was missing, even if the model had already rendered the same profile values literally.

## Corrective implementation

The current work branch addresses those failures:

1. Allows truthy Mustache sections for known scalar fields inside their matching collection, while still rejecting unknown collection and profile fields.
2. Canonicalizes a narrow set of predictable model aliases before schema validation (plural collection names, organization/company, qualification/degree, social safeUrl/url, skill name/label, and technology name/dot shorthand).
3. Removes model-authored inline styles and event handlers, downgrades unverified external anchors to inert spans, and removes remote images. The renderer still independently sanitizes all output.
4. Raises the stylesheet output cap to 6,000 tokens and the CSS schema limit to 32 KB.
5. Records safe CSS failure diagnostics: truncation/content-filter reason, finish reason, output length and parser line/column. Raw model output and user data are not logged.
6. Runs planning, parallel page authoring, CSS generation, deterministic QA, optional deterministic repair and up to three targeted visual repair rounds, rendering and revision finalization in one bounded worker invocation. Successful page fragments are checkpointed even if another page fails.
7. Preserves the generation attempt counter across checkpoints so a failed stage retries with the configured fallback model instead of restarting on the primary.
8. Adds a 54-second internal deadline and per-stage timeouts inside the 60-second Vercel function limit.
9. Fixes CSS sanitization so standard child combinators (>) are not rejected.
10. Changes profile completeness fallback to add only fields that are genuinely missing; exact literal values already present in the generated markup count as covered, preventing duplicate profile sections.

## Model selection

The currently verified Vercel AI Gateway configuration remains:
- Primary: google/gemini-2.5-flash-lite
- Fallback: google/gemini-2.5-flash

A direct test of Gemini 3.1 Flash Lite on the connected Free AI Gateway team returned HTTP 403 because paid Gateway credits are required. Keep the verified Gemini 2.5 pair until another candidate is both callable by this team and passes the complete page/CSS contract. The $5 monthly project budget remains unchanged; it is a spend cap, not prepaid credit.

## Direct model fixture results

A real Gemini 2.5 Flash Lite page response passed the strict portfolio page schema after canonicalization. A separate CSS response passed the CSS parser, schema and sanitizer. The combined page and stylesheet were rendered by the production static renderer into index.html.

A Chromium smoke test of that rendered site verified:
- One main landmark and one h1.
- Both projects, all three skills, experience and education visible.
- No horizontal overflow at 390px or 1440px.
- Reduced-motion mode respected.
- No browser console errors or failed requests.
- Verified project and social URLs were rendered from the supplied snapshot.

The measured page-plus-CSS Gateway cost for that small fixture was approximately $0.0024. A full generation also includes planning, context and any retry/repair calls, so do not extrapolate this fixture cost as a guaranteed per-generation price.

## Verification boundary

The current branch passed 183 unit tests plus 5 GitHub Pages integration tests, TypeScript, ESLint (four pre-existing unused-variable warnings in the owner CMS page) and a Next.js production build including the final content-completeness adjustment. The final code state passes all of these checks.

This direct model fixture and browser smoke test do not substitute for a deployed authenticated Studio → QStash → database → renderer → preview workflow. Do not call the builder production-ready until a deployed owner generation creates a revision successfully and a separate GitHub Pages publish smoke test succeeds.
