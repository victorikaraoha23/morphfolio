# MorphFolio — AI Builder Architecture

**Status:** Target architecture baseline  
**Pattern:** Modular monolith with durable, resumable generation jobs  
**Primary product:** AI portfolio builder

## 1. Context and decisions

MorphFolio creates original static portfolio websites from a natural-language brief and verified professional information. GitHub is optional input and an existing publishing integration, not the product's entry requirement.

Retain Next.js App Router, React, TypeScript, Neon PostgreSQL, Drizzle, Vercel, the current AI SDK/OpenRouter gateway, GitHub App integration, and GitHub Pages publishing. Keep a modular monolith. Reuse QStash for signed durable wake-ups and reuse proven lease/idempotency patterns where appropriate. The existing `background_jobs` queue is GitHub-specific: its enum and executor assume GitHub inventory/content payloads. Do not insert AI generation into it without a deliberate generic-dispatch refactor. A generation-specific job ledger is justified because it needs its own stage checkpoints, artifacts, budgets, and cancellation semantics; it remains in the same PostgreSQL database and modular monolith.

## 2. Logical components

| Component | Owns | Must not own |
|---|---|---|
| Workspace/auth | Session, identity, tenant authorization | AI output or publishing policy |
| Portfolio domain | Verified profile, projects, skills, experience, education, links | Generated source execution |
| Brief/conversation | User intent, design constraints, conversation history | Canonical professional facts |
| Asset service | Upload validation, metadata, source/attribution, optimization | Arbitrary URL fetching from model output |
| Generation orchestrator | Job lifecycle, stage transitions, idempotency, budgets, cancellation | Direct publication |
| AI adapters | Provider/model calls, structured contracts, usage extraction | Authorization and persistence policy |
| Website authoring | Source bundle creation and file-level artifacts | Production credentials |
| Build/preview runner | Isolated static build, browser rendering and QA | Access to application DB/secrets |
| Revision service | Immutable revision creation, parentage, compare/restore | Mutating source portfolio facts |
| Publishing service | Explicit approval, target checks, deployment and rollback | AI decisions to publish |

## 3. Generation flow

```mermaid
flowchart TD
  U[User brief, attachments, portfolio facts] --> API[Authenticated builder API]
  API --> JOB[Persist generation job + immutable input snapshot]
  JOB --> Q[Existing durable queue / QStash wake-up]
  Q --> ORCH[Idempotent stage orchestrator]
  ORCH --> UNDER[Understand intent and missing facts]
  UNDER --> ASSET[Resolve approved assets]
  ASSET --> PLAN[Create sitemap and art direction]
  PLAN --> GEN[Generate website source files]
  GEN --> BUILD[Isolated static build]
  BUILD --> QA[Browser, content, accessibility and responsive QA]
  QA -->|Pass| REV[Save immutable ready revision]
  QA -->|Bounded repair| GEN
  REV --> PREVIEW[Private preview]
  PREVIEW -->|Explicit owner approval| PUB[Publishing service]
  PUB --> GH[Dedicated GitHub Pages publishing branch]
```

Each stage writes its output and completion state before the next stage is scheduled. Stage handlers must be idempotent. Duplicate queue delivery must not duplicate revisions, spend reservations, or publishing side effects.

## 4. Durable job contract

A generation job needs: ID, workspace and portfolio IDs, requested parent revision, status/current stage, immutable source snapshot/hash, brief/conversation snapshot, asset IDs and validated metadata, requested operation (initial generation, targeted edit, redesign), model/prompt/schema versions, reserved/actual usage, attempt count, stage/total deadlines, cancellation flag, safe error code, retryability, and timestamps.

Keep generation state in a domain-specific `portfolio_generation_jobs` ledger (or equivalent) rather than overloading the GitHub-only `background_jobs` executor. QStash delivers signed wake-ups; the database lease/state is authoritative and workers must tolerate duplicate delivery. Attempts and artifacts are separate records. Persist stage input/output references, duration, provider usage, and safe diagnostics. Do not store sensitive prompt/evidence payloads in ordinary logs.

Suggested states: queued, running, waiting, ready, failed, cancelled. Suggested stages: understanding, assets, planning, authoring, build, QA. A failed stage is retryable only within the job budget. A job must not be ready until build and QA pass.

## 5. Website authoring and artifact model

The authoring target is a static website bundle: HTML, CSS, JavaScript, SVG, and optimized local assets. AI may choose visual composition, page count, navigation, typography, and motion that satisfy the brief and platform constraints.

Do not make a component/template catalogue the source of creative capability. Use a small platform contract for static output, accessibility, responsive behavior, asset references, and safe navigation. Avoid arbitrary third-party package installation in the first release.

A revision owns an immutable manifest and file artifacts. Keep metadata, hashes, ownership, parent revision, source-content version, prompt/schema version, build/QA status, and publication metadata in PostgreSQL. Keep large bundles in object storage only when required by size/retention measurements. The current `siteDesign` setting may remain a compatibility read path during migration; it must not remain the long-term canonical revision store.

## 6. Canonical data and consistency

Normalized portfolio records own professional facts. Website revisions own presentation. Briefs/preferences own creative intent. Assets own media and provenance. Generation jobs own execution history. Publishing records own deployment state.

At job start, create a consistent source snapshot. If source facts change while generation is running, the completed revision records the old snapshot version and is flagged as based on an earlier source version; it must not overwrite newer facts. A user edit creates a new revision, not a mutation of a published revision.

## 7. Isolated build and preview

Generated code is untrusted. Never run it inside a Next.js route handler, application server, or process with database/provider/GitHub secrets.

Use a short-lived isolated runner with no application secrets, strict resource/time limits, default-deny network, controlled dependency policy, validated asset retrieval, safe path handling, and static output inspection. Browser QA runs against the built artifact in a separate isolated browser context.

First implementation supports a constrained, predictable static build contract. Broaden framework or dependency freedom only after sandbox isolation and supply-chain controls are tested. Creative freedom is expressed through generated source, not unbounded privilege.

## 8. Frontend contract

The signed-in default route is the builder, not a setup dashboard. First-run state contains a prominent natural-language prompt, attachment affordance, and optional GitHub connection. The user can start with a brief and add facts later.

The continuing workspace combines persistent AI conversation and brief; actual preview of the built revision; desktop/tablet/mobile viewport controls; assets and source facts; revision history and restore/compare; clear progress, retry, and cancellation; and explicit publishing status/action.

On small screens, conversation and preview become switchable views. Structured CMS controls remain available as optional detail, not a prerequisite.

## 9. Observability and budgets

Track per job and stage: duration, attempt, model route, input/output tokens when provided, estimated/actual cost, queue delay, build duration, QA findings, safe error code, and final outcome. Do not log private source content.

Enforce total time, per-stage deadlines, max attempts, max output size, per-user concurrency, and monetary budgets. A primary/fallback pair is not enough without total spend accounting. Avoid concurrent calls that compete for the same job's limited budget unless measured and intentional.

## 10. Migration approach

1. Reconcile docs and contributor rules before changing runtime architecture.
2. Make builder the default entry and combine existing Studio/preview/revision affordances without breaking routes.
3. Introduce generation-specific durable job records and stage orchestration, reusing QStash delivery but keeping the GitHub-specific queue isolated.
4. Move generated designs from settings-only storage into immutable website revisions with a compatibility reader.
5. Add the isolated build/preview runner and QA gates.
6. Add asset ingestion and provenance.
7. Retire duplicate CMS/legacy paths only after data parity, migration checks, and usage verification.

No destructive schema migration or production data rewrite should be bundled with the first UI/documentation slice.
