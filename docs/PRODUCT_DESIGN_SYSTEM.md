# MorphFolio Product Design System

**Status:** Implementation baseline for the workspace redesign  
**Date:** 27 December 2026  
**Product:** AI-first portfolio builder

## Product experience

MorphFolio is a creative studio, not a repository dashboard or conventional CMS. The primary loop is:

**Describe → Create → Preview → Refine → Approve → Publish**

The interface should make the next useful action obvious and keep implementation details out of the main workflow. GitHub, structured content editing, activity history, and publishing configuration remain available without becoming first-run requirements.

## Reference research

These references were inspected for interaction and visual patterns. MorphFolio should borrow principles, not reproduce another product's screens.

| Reference | Observed patterns worth adapting | MorphFolio application |
|---|---|---|
| [Linear](https://linear.app/) | Restrained chrome, clear active states, compact navigation, deliberate typography, keyboard-first actions. | Quiet workspace navigation, visible command palette, focused creation surface. |
| [Attio](https://attio.com/) | AI embedded in the work surface, contextual actions, layered information, clear separation between primary work and supporting data. | Keep AI conversation next to the website it changes; expose facts and settings only when needed. |
| [Framer](https://www.framer.com/) | Website-building canvas, real-time visual context, direct relationship between design actions and the site being created. | Treat the actual portfolio preview as the product, not a separate static report. |
| [SaaSFrame](https://www.saasframe.io/) | Curated real-world SaaS interface patterns and screen-level references. | Use production patterns as evidence during future component and flow reviews. |

Reference research also surfaced the value of progressive disclosure, semantic status color, responsive empty/loading states, and a single obvious primary action. Avoid dashboard KPI-card clutter and decorative data visualizations that do not help someone create or publish a portfolio.

## Visual direction: The Portfolio Atelier

A distinctive editorial studio: warm paper surfaces, precise typography, restrained technical detail, and a vivid pink signature accent. It should feel like a professional creative workspace rather than a generic admin dashboard.

### Existing brand tokens to preserve

- Primary: `#DF1377`; hover: `#C20E66`
- Light background: `#F7F6F2`; surface: `#ECEAE4`
- Text: `#161614`; muted text: `#5A5854`; border: `#DCD9D0`
- Dark background: `#121210`; dark surface: `#1E1D1B`; accent: `#FF3B9A`

### Proposed component rules

- Use one display treatment for page titles and a highly legible sans-serif for controls and body copy.
- Use a 4/8-point spacing rhythm; 8–12px control radii and 14–18px surface radii.
- Use low-contrast borders to group surfaces; avoid stacks of nested cards.
- Reserve pink for the primary action, selected state, and small moments of emphasis—not every icon or badge.
- Use semantic green/amber/red only for success, warning, and failure.
- Use restrained motion for transitions and progress; honor `prefers-reduced-motion`.
- Make focus, hover, disabled, loading, empty, error, and success states explicit.
- Keep responsive layouts intentional: on small screens, the editor and preview become focused views rather than squeezed desktop columns.
- Make owner sign-in feel like part of the same product: one concise editorial brand panel, one obvious GitHub authentication action, and clear private-workspace reassurance.

## Information architecture

### Public product surface

- `/` — product landing page and clear private-preview access path.
- `/sign-in` — owner authentication.
- `/privacy` and `/terms` — legal disclosures. Keep these pages until complete, accurate operator disclosures are available.

Do not add public signup, pricing, billing, teams, testimonials, newsletter, or custom-domain pages before those capabilities and their legal/operational requirements exist.

### Private workspace

| User-facing destination | Existing route | Responsibility |
|---|---|---|
| Studio | `/owner/cms` | Primary AI creation and conversational refinement; optional structured content editing. |
| Projects | `/owner/repositories` | Optional GitHub connection and repository selection. |
| Review | `/owner/drafts` | Approve or reject AI-prepared project facts. |
| Preview | `/owner/templates` | Inspect the saved website before publication. The label must not imply a template catalogue. |
| Publish | `/owner/publishing` | Connect destination, publish explicitly, inspect deployment state, rollback. |
| Activity & diagnostics | `/owner/activity` | Secondary history, recoverable errors, retries, and technical details. |

Keep `/owner` as a compatibility redirect to Studio. Keep `/owner/migrate` out of primary navigation; it is a controlled maintenance tool, not a normal user destination. Preserve existing API routes and deep links while flows are consolidated.

## Page consolidation strategy

1. Make Studio the single signed-in home and keep the AI prompt as the dominant action.
2. Bring the real website preview into the Studio flow; the dedicated Preview surface must inspect every generated page at desktop and mobile widths, not just the homepage. Do not make users jump between a builder and a separate preview page for every iteration.
3. Treat profile, projects, experience, education, skills, and social links as optional source material in a secondary content drawer/section.
4. Consolidate repository selection and generated-project review into a guided Projects flow over time; keep current routes as compatible entry points until parity is verified.
5. Keep publishing as a focused final step with clear destination, current live URL, last deployment, and rollback—not a technical setup dashboard.
6. Keep Activity available but secondary. Do not put queue internals, provider names, model IDs, or raw error traces in the normal user journey.

## Design quality gates

- The first screen communicates what MorphFolio does and has one primary action.
- A new user can start without GitHub, a complete profile, or technical knowledge.
- Users can understand whether a website is private, ready for review, published, or failed.
- The exact saved revision is previewed; a failed generation never replaces the last-known-good revision.
- All critical flows work by keyboard and touch, with WCAG AA contrast targets and visible focus.
- Mobile navigation, prompt entry, preview, and publish confirmation are designed deliberately.
- Visual QA includes desktop, tablet, and mobile screenshots; empty, loading, error, and success states; and reduced-motion behavior.
