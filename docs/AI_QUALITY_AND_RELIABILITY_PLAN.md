# MorphFolio AI Quality, Reliability and Cost Programme

**Principle:** Portfolio quality first; bounded, observable and recoverable AI execution.

## AI surfaces and contracts

| Service | Output | Quality contract | Recovery |
|---|---|---|---|
| GitHub repository analyst | Concise project profile | Valid evidence references, purpose-focused summary, no README copying or unsupported claims | Bounded quality retry; retain previous draft on failure |
| Professional profile writer | Headline and biography | Audience-aware, source-grounded, no invented seniority/outcomes, valid project references | Schema/evidence validation and bounded retry |
| Portfolio design/generation | Design spec, HTML and CSS | Distinctive art direction, complete content, valid static output, coherent responsive design | Per-stage budgets, checkpoints, stage-aware retry and targeted repair |
| Visual reviewer | Scores and actionable defects | Independent desktop/tablet/mobile review of actual rendering | Separate multimodal policy; infrastructure retry never becomes a pass |

## Delivery phases

### Phase 1 — Foundations
- Document portfolio-specific design intelligence and reviewer rubric.
- Add a structured design specification to planning.
- Remove contradictory character-count instructions that force tiny stylesheets.
- Introduce adaptive page/CSS output budgets within provider, schema, worker and cost ceilings.
- Make summaries concise and detect substantial verbatim README reuse.
- Add regression tests for content quality and output budgets.

### Phase 2 — Design director
- Make the design specification a required, versioned planning artifact.
- Add profession-aware reasoning without fixed templates.
- Check visual consistency across pages.
- Benchmark first-generation designs across representative portfolios.

### Phase 3 — Targeted visual repair
- Replace complete-design rewrites with a narrow patch contract.
- Return only affected page markup and/or CSS overrides.
- Validate target page, patch size, selectors, syntax and safety.
- Run bounded review → repair → render → review cycles.
- Stop on pass, no measurable improvement, repeated defect or budget exhaustion.

### Phase 4 — Recovery orchestration
- Classify timeouts, rate limits, outages, auth errors, truncation, invalid JSON/HTML/CSS, browser failures and visual defects separately.
- Use a five-attempt ceiling for the complete generation job; successful stage checkpoints survive every retry.
- Retry a transient primary-provider failure once, then escalate only the affected stage to the configured fallback model. Malformed structured output and model access denial escalate immediately.
- Treat fallback access denial or a second malformed response as terminal; do not spend remaining attempts repeating a known-invalid model/output combination.
- Apply bounded exponential backoff (15–120 seconds; longer bases for rate limits and provider outages) and resume from checkpoints instead of regenerating successful pages.
- Enforce per-stage attempt tracking plus the job-wide attempt, worker-time and output-size ceilings.
- Preserve leases, idempotency and last-known-good revisions.

### Phase 5 — Content intelligence
- Benchmark project summaries, profile headlines and biographies separately.
- Extract contribution/features only when evidence supports them.
- Detect README copying, generic boilerplate, repetition and unsupported claims.
- Preserve all approved projects, skills, experience, education and social records.
- Keep human review and owner overrides authoritative.

### Phase 6 — Cost and observability
- Record stage/model/prompt/schema versions, duration, queue delay, attempts, token usage, estimated cost, output length, fallback and QA outcome.
- Enforce per-stage and per-job token, output-size, time, concurrency and monetary limits.
- Use cheaper models for easy bounded tasks and stronger models only when benchmark evidence justifies escalation.
- Maintain the monthly AI spend ceiling; no model switch without measured quality/cost comparison.

### Phase 7 — Production validation
- Maintain benchmark data across professions, source completeness, repository sizes and redesign intents.
- Run deterministic tests and browser screenshot comparisons.
- Run authenticated production generation and inspect actual artifacts.
- Track publish-without-edit acceptance as the primary quality metric.
- Never claim production readiness from mocks, unit tests or a successful build alone.

## Initial targets (not current measured performance)

- Visual score ≥85/100; every dimension ≥75.
- Zero critical visual/browser/accessibility defects.
- 100% required approved-content coverage.
- Zero unsupported factual claims.
- Zero replacement of the previous revision after failed generation.
- Track first-generation publish acceptance and reduce correction effort over time.

## Model and cost policy

Keep current AI Gateway environment configuration unchanged during initial milestones. Benchmark models per task. Visual review needs a genuinely multimodal model; summaries need concise factual writing; page generation needs sufficient output capacity and design reasoning.

Use stage-specific output budgets, not one global cap. Budgets remain finite and respect model output limits, Vercel deadlines, schema limits and monthly spend controls.

## Security

All source text and generated artifacts are untrusted. Preserve prompt-injection boundaries, redact sensitive data, validate evidence references, sanitize HTML/CSS, restrict external assets, never execute generated scripts in the application server, and keep publishing separate from generation. Larger output budgets do not replace output-size, sanitization or isolated-rendering controls.
