# AGENTS.md — MorphFolio Engineering Rules

## Mission
Build MorphFolio as an AI portfolio builder. Users describe the professional website they want, provide or connect verified information and assets, receive an original working website, refine it conversationally, and explicitly publish it. The website is the product. GitHub is optional source evidence and an existing publishing integration.

The current product direction is defined by [Product Vision](docs/PRODUCT_VISION.md) and [AI Builder Architecture](docs/AI_BUILDER_ARCHITECTURE.md). These documents supersede older GitHub-first product assumptions where they conflict.

## Product rules
1. AI-first: the signed-in entry experience must make creating or continuing a portfolio the primary action.
2. No fixed templates, preset themes, mandatory layouts, or predetermined section order. AI chooses an original design appropriate to the user's brief and verified evidence.
3. Users direct design, content, interaction, and motion through natural language; attachments and optional GitHub connection enrich the brief.
4. GitHub is optional for creation. Source synchronization is read-only.
5. Normalized portfolio records are the source of truth for verified facts. A website revision is the source of truth for presentation in that revision.
6. AI must not invent employers, credentials, dates, achievements, customers, metrics, capabilities, or URLs.
7. Users must review the actual built website and explicitly approve publishing.
8. Preserve the last known-good revision when generation, build, or publishing fails.
9. Public output is static and must not require a MorphFolio runtime.
10. Keep onboarding progressive and use plain language; technical controls are secondary.

## Mandatory architecture rules
1. Use a modular monolith. Do not introduce microservices without measured need.
2. Keep route handlers short. Long-running AI generation and builds must use durable, resumable jobs.
3. Reuse the existing PostgreSQL-backed queue and QStash integration where their semantics meet the requirement; do not add a second queue by default.
4. Make every job stage idempotent, checkpoint outputs, enforce bounded retries/deadlines, and preserve successful artifacts.
5. Keep authorization, state transitions, budgets, revisions, and publishing policy in application services—not in model prompts.
6. Treat model output as untrusted. Validate structured boundaries and generated artifacts deterministically.
7. Never execute generated code in the application server or a process containing production secrets. Build and preview in an isolated environment with strict resource/network/dependency controls.
8. Keep server-only integration modules outside client bundles.
9. Use PostgreSQL for relational metadata and state. Introduce object storage for large artifacts only with a measured need and a documented retention model.
10. Do not introduce billing, teams, marketplaces, a drag-and-drop editor, or generic agent frameworks before the core create/refine/publish loop is reliable.

## AI, evidence, and asset rules
- Separate system instructions from untrusted user/source content; defend against prompt injection in repository content and uploads.
- Use only user-provided, approved, or explicitly connected facts. Keep provenance for claims where practical.
- Never treat arbitrary model-generated URLs as approved images or dependencies.
- Validate uploaded files by signature, media type, size, dimensions, and safe processing.
- Record asset source and attribution/license metadata. Do not assume arbitrary web images are reusable.
- Apply per-job token, cost, time, output-size, and concurrency limits.
- Log stage, duration, usage metadata, and safe error codes; do not log secrets or raw private prompts/documents.

## GitHub and publishing boundaries
- Source repository discovery and synchronization use read-only GitHub permissions.
- Publishing uses a separate, narrowly scoped authorization path to the user-selected destination repository.
- Never modify a source repository or default branch as a side effect of source synchronization or generation.
- Publish only after explicit owner approval to the dedicated publishing destination/branch.
- Revalidate destination authorization and current state immediately before publishing.

## Engineering workflow
- Read the product vision, architecture, security model, data model, and relevant implementation before changing boundaries.
- Work on feature branches targeting `main`; `main` is the production source of truth. Do not use `update-dev`.
- Prefer small, reviewable changes and additive/expand-contract database migrations.
- Add/update tests for every behavior change. Run lint, typecheck, tests, production build, and relevant DB/browser integration checks when available.
- Never claim a check passed unless it was run. Never claim production success based only on a preview or mocked AI test.
- Never run destructive production SQL or change production secrets without explicit authorization.
- Never merge a PR without explicit user approval.
- Never force-push or rewrite shared history without explicit approval.

## Portfolio identity and localization
- Do not invent seniority, employment, education, expertise, or project outcomes.
- Distinguish live products, work in progress, and experiments.
- Product locale requirement remains English, French, and Spanish. Do not introduce Hausa as a supported product locale. Keep locale dictionaries aligned; do not claim incomplete translations are complete.
- Preserve accessibility, responsive behavior, and approved brand tokens in the MorphFolio application UI. Generated customer websites choose their own art direction within platform safety and quality requirements.
