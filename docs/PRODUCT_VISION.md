# MorphFolio — Product Vision and Requirements

**Status:** New product baseline. **Version:** 2.0.  
This document supersedes the earlier GitHub-first personal portfolio requirements where they conflict.

## 1. Product definition

MorphFolio is an AI portfolio builder. A person describes the professional website they want, provides or connects the information and assets they want included, and receives an original, working portfolio website that they can refine through conversation and publish.

The website—not repository synchronization, a conventional CMS, or a template catalogue—is the product.

**Core loop:** describe → understand → create → preview → refine → approve → publish.

GitHub is an optional source of verified professional/project information and the existing publishing destination. It must not be a prerequisite for starting a portfolio.

## 2. Product principles

1. AI-first: the first meaningful action after sign-in is creating or continuing a portfolio with AI.
2. User-directed creativity: no fixed templates, mandatory layouts, preset themes, or predetermined section order. AI chooses an original visual direction based on the brief and evidence.
3. Conversational control: users can describe visual, structural, content, interaction, and motion changes in ordinary language.
4. Complete websites: output must be a functional, responsive static website, not merely a design description or isolated introduction.
5. Evidence integrity: professional facts come from user input, approved uploads, or explicitly connected sources. AI must not invent credentials, employers, achievements, dates, metrics, customers, or URLs.
6. User ownership: source facts, design preferences, assets, revisions, and publication approval remain under the user's control.
7. Safe execution: generated code is untrusted. It must never execute with application credentials or inside the MorphFolio application process.
8. Recoverability: generation is a durable, checkpointed workflow. A failed stage must not discard successful work or the last good revision.
9. Static delivery: published portfolios should be static files and must not require a MorphFolio runtime for ordinary viewing.
10. Progressive disclosure: GitHub, structured content editing, publishing configuration, and technical diagnostics are available when needed, not imposed on first use.

## 3. Primary user journey

### First session
- User signs in and lands directly in the AI builder.
- A large natural-language brief is the primary input.
- User may attach images, a CV, project screenshots, brand references, or other relevant files.
- User may connect GitHub or skip it and add information later.
- AI interprets the brief and available evidence, asks only essential questions, and explains missing information.
- User starts generation without selecting a template or learning technical terminology.

### Creation workspace
- Persistent AI conversation and brief.
- Actual website preview with desktop, tablet, and mobile viewports.
- Attachments and approved assets.
- Optional structured profile/project editing.
- Revision history, compare, undo/restore.
- Clear generation stage, progress, and recoverable failure state.
- Explicit preview and publish states; publishing never happens implicitly.

### Iteration
Users can request complete redesigns or focused edits: colors, typography, composition, section order, project storytelling, navigation, responsive behavior, motion, imagery, and interactions. A revision must preserve verified content unless the user explicitly edits or removes it.

### Publishing
Publishing remains an explicit owner action. Existing GitHub Pages publishing should be preserved while its UX is simplified. The destination branch must remain separate from the source/default branch.

## 4. Creative capability

AI should choose information architecture, layout, typography, palette, visual hierarchy, page count, navigation, and implementation appropriate to the brief. Do not force a component library, fixed section sequence, or theme system onto generated output.

The website authoring target should support semantic HTML, custom CSS, JavaScript interactions, SVG, responsive behavior, accessible navigation, custom headers, rich project presentations, and original motion. Prefer static, self-contained output.

"Anything the user can imagine" is a creative objective, not permission to execute arbitrary code unsafely or guarantee every browser capability. Platform boundaries are security, accessibility, performance, static hosting compatibility, dependency policy, and build resource limits—not a predefined visual style.

Motion should include appropriate reduced-motion behavior. AI chooses the implementation; users should not need to select animation libraries or edit code.

## 5. Images and assets

Support user uploads; existing approved profile/project images; curated image sources with clear usage terms and attribution; and AI-generated graphics where supported.

Persist asset ownership, storage key, media type, dimensions, alt text, source, license/attribution, and processing status. Validate file signatures, size, dimensions, and media type. Never trust model-supplied URLs. Do not scrape arbitrary sites or imply search results are licensed for reuse. Keep uploaded source documents private unless the user explicitly adds derived content to the public portfolio.

## 6. Product architecture

Keep the existing Next.js modular monolith, Neon PostgreSQL, Drizzle, Vercel, GitHub integration, and static publishing unless measurements show a concrete reason to replace them. Do not introduce microservices or a generic agent framework.

Separate domain responsibilities: identity/workspace authorization; portfolio facts and source evidence; user brief and design preferences; asset lifecycle; generation jobs, attempts, and artifacts; immutable website revisions; preview builds and QA; publishing and deployment history.

AI proposes portfolio content and website files. Application services enforce ownership, validation, state transitions, spending limits, revision creation, and publishing authorization.

## 7. Generation lifecycle

Generation must not depend on one long browser-to-API request completing every model call and build.

Use durable job records, idempotent stage execution, bounded attempts, stage deadlines, cancellation, and persisted artifacts. Reuse existing PostgreSQL-backed job infrastructure and QStash integration where suitable; do not add another queue without evidence.

Suggested lifecycle: `queued → understanding → assets → planning → generating → building → reviewing → ready`. Exception states: `failed`, `cancelled`. Persist stage, progress, attempts, safe error code, timestamps, and retry eligibility.

Checkpoint successful outputs. Retry only the failed stage or affected file group. Keep the last successful revision available throughout. Set explicit per-job token, time, and monetary budgets. Fallback is bounded and must not silently double spend.

## 8. Website artifacts and data ownership

- Normalized portfolio records are the source of truth for verified professional facts.
- A website revision is the source of truth for how those facts are presented in that revision.
- Generated website files are immutable revision artifacts, not an unversioned blob in portfolio settings.
- Each revision records its parent, source-content version/hash, brief/conversation snapshot, asset references, prompt/schema version, build result, QA result, and metadata.
- AI must not silently overwrite canonical profile, project, education, skill, or experience records.
- Keep metadata and searchable state in PostgreSQL. Store large source/build bundles in object storage only when required by measured size/retention; do not introduce storage infrastructure prematurely.

## 9. Safe build and runtime boundary

Generated code is untrusted. Never execute it in the Next.js server, a Vercel route handler, or a process containing production secrets.

The build/preview process must run in an isolated, short-lived environment with no application credentials, strict CPU/memory/disk/process/wall-clock limits, network disabled by default during execution, controlled asset retrieval, an explicit dependency policy, safe output-path validation, and static output inspection.

Use a constrained static toolchain first. Expand framework/dependency freedom only when isolation and supply-chain controls are proven.

## 10. Quality gates

A revision is not ready merely because the model returned valid JSON. Before preview-ready:
- Build completes.
- Supplied facts and selected projects are preserved.
- Unsupported professional claims are absent.
- Internal navigation and links resolve.
- Images load and have meaningful alt text where needed.
- Mobile/tablet/desktop layouts have no critical overflow.
- Keyboard navigation, focus, semantic landmarks, contrast, and reduced-motion behavior meet baseline checks.
- No critical browser console errors or missing assets.
- Static export works without a MorphFolio runtime.

Capture browser screenshots at representative viewport sizes. Use automated checks first; use bounded AI critique/repair for visual defects. No unbounded self-repair loops.

## 11. Security and privacy

Enforce workspace ownership in every query and mutation. Treat prompts, uploads, CVs, repository data, generated code, and external assets as untrusted. Keep provider credentials and GitHub tokens server-side. Source synchronization remains read-only. Publishing uses separate, narrowly scoped authorization to the selected destination repository. Require explicit approval to publish. Never write to a source repository or default branch as a side effect of generation. Log safe stage/usage diagnostics without raw private prompts, documents, secrets, or repository evidence.

## 12. Non-goals until the core loop is reliable

Do not prioritize a template marketplace, drag-and-drop visual editor, animation timeline editor, team collaboration, billing, multiple publishing providers, plugin marketplace, or a generic agent platform.

## 13. Acceptance criteria

A new user can enter the product and immediately understand how to create a portfolio; start without GitHub; describe a unique design and attach assets; receive a complete responsive website with original design and appropriate motion; see progress and recover from failures; request conversational redesigns while preserving facts; preview the actual build across viewports; compare/restore revisions; and publish only after an explicit action.

Release acceptance requires real-provider generation, browser QA, redesign, failure-recovery, and publishing tests—not just unit tests or mocked AI responses.
