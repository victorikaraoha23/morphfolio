# Portfolio generation pipeline

MorphFolio generates original static portfolio websites. The AI owns positioning, information architecture, art direction, page composition, copy and CSS. The application owns verified source data, job lifecycle, output safety, validation, browser review, revisions and publication safety.

## Request and durable job

1. The authenticated owner submits a natural-language brief and optional conversation history.
2. The Studio API loads the verified profile, projects, experience, education, skills and social links. For a redesign, it also loads the existing generated website.
3. The API reserves AI usage, snapshots the input, creates an idempotent workspace-scoped generation job and dispatches it through QStash.
4. A database lease prevents concurrent worker deliveries from advancing the same job. The worker checkpoints completed stages and schedules a delayed watchdog for crash recovery.

## AI authoring stages

1. **Plan:** the planning model receives a compact source-data index, existing-design summary, recent design conversation and latest owner request. It returns positioning, audience, primary goal, sitemap and original art direction. The plan defaults to one page and permits up to five. The design-system `avoid` list is capped at six concise entries of at most 120 characters each.
2. **Pages:** each planned page is authored as raw semantic HTML. Missing pages are generated concurrently; successful page outputs are checkpointed so a failed sibling does not discard them.
3. **Stylesheet:** the model receives the actual generated page markup and produces one responsive stylesheet. CSS is parsed, sanitized and validated locally.
4. **Deterministic quality repair:** MorphFolio inspects the assembled markup and CSS. It repairs resolvable navigation defects locally first, then permits one bounded static repair if findings remain. The sitemap must not change.
5. **Static render:** the candidate is rendered through the same static renderer used for portfolio export. Static QA checks page count, document shell, title, description, viewport, main landmark, image alt attributes, internal destinations and accessible link names.

## Chromium visual quality gate

After static QA passes, src/lib/templates/portfolio-visual-qa.ts launches bundled Chromium using @sparticuz/chromium and puppeteer-core inside the Node.js Vercel Function.

- JavaScript execution is disabled; generated scripts are never run.
- Requests are intercepted. Only HTTPS image requests resolving exclusively to public IP addresses, plus data/blob images, are allowed. Other resource types and unsafe destinations are blocked.
- Every generated page (up to the five-page plan limit) is captured at desktop size. The homepage is also captured at tablet (768px) and mobile (390px) widths.
- Screenshots capture the page from the top through a bounded 5,000 CSS-pixel height to include more than the initial viewport without unbounded image/memory growth.
- Chromium collects horizontal overflow, document dimensions, broken images, missing alt text, empty links and invalid same-page fragments. Console and runtime errors are also supplied to the vision reviewer.
- Screenshots and diagnostics are sent to the configured primary multimodal model. It scores art direction, hierarchy, typography, responsive design, content presentation and accessibility.
- A pass requires a weighted score of at least 80, every dimension at least 70, no critical/major findings and no objective browser failures.

If visual review returns actionable defects, MorphFolio allows up to three bounded repair rounds. The repair agent returns exact, unique HTML section replacements and/or appended CSS overrides—not a complete design rewrite. MorphFolio validates every anchor, parses and sanitizes the result, rerenders it, and independently reviews the new desktop/tablet/mobile screenshots after each round. A patch that cannot be applied unambiguously or fails validation is rejected. The sitemap and source-backed content remain unchanged.

**Visual review is a hard readiness gate.** If the review is unavailable, or the website still does not pass after three bounded repair rounds or earlier when the repair loop stops making measurable progress, the job fails and no new revision is created. The previous saved revision remains untouched. A visual infrastructure failure is not retried against another text-generation model because changing the authoring model cannot repair a Chromium/vision infrastructure outage.

## Retries, checkpoints and preservation

- Plan, page, stylesheet and repair outputs are checkpointed.
- The generation job has five total failed-worker attempts (the fifth failure is terminal; there are at most four requeues). Each stage tracks its own attempt count and fallback selection independently.
- Malformed structured output and model access denial switch that stage to the configured fallback immediately. Timeouts, rate limits, outages and request failures get one primary-model retry before stage-local fallback.
- Retry delays use bounded exponential backoff (capped at 120 seconds); a fallback access denial or a second malformed response is terminal rather than repeatedly calling a known-bad model.
- Successful page outputs are preserved when another page in a concurrent batch fails.
- Visual QA failure is terminal for that generation attempt; it is not misrepresented as a successful revision.
- Revision creation is idempotent and tied to the generation job.
- A generation only creates a private revision. Publishing to GitHub Pages remains a separate, explicit owner action.

## Security boundaries

Portfolio source data, repository content, previous generated markup and owner instructions are treated as untrusted input to the model. Generated JavaScript is not executed. HTML and CSS are sanitized and validated before rendering. Chromium network access is restricted to approved public HTTPS image destinations to reduce SSRF risk. The generation worker has no authority to publish.

## Verification boundary

Unit, integration, type, lint and production-build checks validate deterministic behavior. Tests that assert Chromium integration do not prove that the production Vercel binary, model credentials, timeouts and real authenticated generation work together. Production readiness still requires an authenticated Studio-to-QStash-to-database generation, inspection of the saved visual QA result and a separate explicit GitHub Pages publish smoke test.
