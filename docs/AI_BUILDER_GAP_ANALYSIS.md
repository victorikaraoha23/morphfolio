# MorphFolio — AI Builder Gap Analysis

**Baseline:** source review on `main` after PR #173  
**Purpose:** Separate verified current behavior from the target architecture. This is a code-reading assessment, not a live-provider or production smoke test.

## Confirmed current-state gaps

| Area | Current code evidence | Product impact | Required direction |
|---|---|---|---|
| Signed-in entry | `src/app/owner/page.tsx` renders a four-step GitHub-first setup checklist | AI creation is not the first task users see | Make the builder the default entry; make GitHub optional |
| Builder placement | `src/app/owner/cms/page.tsx` hosts the PortfolioStudio alongside CMS editors | AI is embedded in a conventional CMS workflow | Promote AI workspace to the primary signed-in experience |
| Generation request | `src/app/api/owner/portfolio/studio/route.ts` performs the staged model work in a route with `maxDuration = 60` | Multiple model stages and fallbacks compete for one request deadline | Persist a generation job and execute idempotent stages outside the user request |
| Conversation | `src/components/owner/cms/portfolio-studio.tsx` stores conversation in component state and slices it to the last eight messages | Refresh/navigation loses conversational context; limited redesign history | Persist conversation and brief against a portfolio/job/revision |
| Brief input | Studio instruction is limited to 1,200 characters and has no attachment affordance | Cannot collect a detailed creative brief or visual references | Support longer structured brief and secure asset attachments |
| Website authoring | `src/modules/intelligence/portfolio-site-draft.ts` defines HTML/CSS output contracts; `src/lib/templates/ai-authored-site.ts` sanitizes HTML/CSS | Current contract cannot deliver arbitrary interactive JavaScript behavior | Expand to a controlled static bundle only after isolated execution/build is available |
| Preview | `src/app/owner/templates/page.tsx` loads the latest revision and calls `renderFolioEditorial`; that renderer detects AI-authored `snapshot.design.pages` and delegates to `renderAiAuthoredDocument` | The preview can already render AI-authored HTML/CSS; it still uses an iframe `srcDoc` preview rather than a durable built artifact | Preserve this working AI preview path while migrating to the exact isolated build artifact; do not replace it with the legacy renderer |
| Content/design ownership | AI site design is stored in portfolio settings while normalized portfolio facts and CMS snapshots are persisted separately | Potential stale or conflicting representations | Facts remain canonical in normalized records; design belongs to immutable website revisions |
| Assets | Current AI HTML sanitizer allowlists images from existing profile/project URLs | No complete upload, provenance, license, selection, or image discovery workflow | Add asset records, secure ingestion, metadata and attribution |
| Security | Existing generated markup is sanitized; current output contract is HTML/CSS-oriented | Sanitization is not a safe execution boundary for arbitrary generated JavaScript | Never execute generated code in the app; use isolated builds/previews |
| Quality assurance | Schema checks and tests validate output shape and required landmarks | Valid structured output does not prove visual or functional quality | Add real browser QA, screenshots, responsive checks and bounded repair |

## Priority order

### P0 — User can start
- Make the builder the default signed-in destination.
- Allow a brief to start without GitHub or a completed CMS profile.
- Present a clear first-run empty state and a persistent AI conversation.
- Preserve current routes as compatibility paths during migration.

### P0 — Generation survives failure
- Define and persist generation job/stage records.
- Use existing durable queue infrastructure after confirming idempotency and retry semantics.
- Persist input snapshots and stage artifacts.
- Enforce job-level deadlines, usage budgets, cancellation and bounded retries.
- Return a job ID immediately; frontend reads progress and final state.

### P1 — The preview is the real product
- Establish a versioned website bundle/manifest contract.
- Build and preview the exact generated bundle.
- Keep the previous ready/published revision untouched until the new revision passes checks.
- Add browser checks at desktop/tablet/mobile sizes.

### P1 — Creative and asset support
- Introduce secure uploads and asset provenance.
- Expand authoring to JavaScript interactions only after isolated execution/build controls exist.
- Support motion and responsive behavior while respecting accessibility and reduced motion.

### P2 — Consolidate
- Remove duplicated profile-generation paths after parity tests.
- Retire template-first naming and navigation.
- Reduce dashboard/reporting complexity in the primary user journey.
- Remove compatibility renderers only after existing revision and publishing data is safely migrated.

## Explicitly not proven by this review

- That every production AI generation request currently times out.
- That the live provider can or cannot produce complete websites within the present token limits.
- That a real user can preview the AI-generated `siteDesign` through the current preview route in every state.
- That a generated JavaScript bundle is safe to execute.
- That the current queue guarantees exactly-once processing; distributed delivery must be treated as at-least-once and made idempotent.

These require runtime inspection and real end-to-end tests. Do not claim them as verified until those tests exist.
