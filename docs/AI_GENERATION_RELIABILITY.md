# AI generation reliability and release evaluation

## Purpose

MorphFolio portfolio generation is a multi-stage, durable workflow. A successful provider response is not sufficient: each stage must satisfy its output contract, preserve verified portfolio evidence, survive retry/recovery, render safely, and pass static and browser quality gates. This document defines the repeatable checks used before shipping pipeline changes.

## Automated offline evaluation

Run:

```sh
npm run test:ai-evaluation
```

The evaluation corpus covers five synthetic professional archetypes (software engineer, product designer, researcher, visual creative, and product builder). It uses no production data, user credentials, provider requests, or paid model calls.

It verifies:

- Planning, HTML page, CSS, and complete-site Zod contracts.
- Provider JSON parsing, including fenced/prefaced valid output and malformed/truncated output rejection.
- CSS fence normalization and PostCSS syntax rejection.
- Retry/fallback decisions for provider timeouts, rate limits, invalid structured output, access denial, and fallback exhaustion.
- Safe application of exact-anchor visual repair patches without losing unrelated portfolio content.
- Preservation of representative profile, project, skill, experience, education, and social-link facts through static rendering.
- Sanitization of executable HTML and unsafe CSS resources.
- Static document shell, page count, internal navigation, image alt text, and accessible link checks.

The normal `npm test` command also runs this evaluation. CI runs it as a separately visible gate before the full regression suite.

## What offline tests do not prove

Offline tests cannot prove that the configured AI Gateway primary or fallback is reachable, that an upstream provider is healthy, or that a model will consistently produce high-quality original design. They intentionally do not call paid models. The visual score gate remains authoritative and is not replaced by these tests.

## Controlled provider verification

Before a release that changes model routing, prompts, output schemas, timeouts, or provider orchestration, run a bounded integration evaluation against the exact configured primary and fallback in an isolated preview environment. Use synthetic fixture data only. Verify at least one request for planning, page authoring, CSS authoring, and structured visual review; exercise one simulated primary failure to verify fallback routing. Record model ID, stage, finish reason, latency, token usage, parsed-contract result, and safe error category. Never log API keys, private GitHub content, or raw personal portfolio data.

Do not trigger repeated full generation jobs in production to validate a code change. Do not reduce visual thresholds or bypass the visual reviewer to make a release pass. If provider verification cannot run because credentials, budget, or provider availability are unavailable, report it as unverified rather than claiming production readiness.

## Release acceptance

A generation-related change is eligible for merge only when:

1. `npm run test:ai-evaluation` passes.
2. `npm test`, `npm run typecheck`, `npm run lint`, and `npm run build` pass.
3. Any affected database/worker recovery paths have regression coverage.
4. The preview deployment runs the controlled provider verification when the change affects model execution or prompts.
5. The generated candidate passes existing deterministic, browser, and visual quality gates; existing score and per-dimension thresholds remain unchanged.
6. Failure preserves the last known-good draft/published revision and records a safe, actionable stage error.

A green offline evaluation is evidence of contract and deterministic-pipeline correctness, not a guarantee that probabilistic model output will always be good. Production readiness requires both deterministic CI and a bounded provider integration check.
