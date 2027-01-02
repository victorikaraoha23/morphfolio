import test from "node:test";
import assert from "node:assert/strict";
import postcss from "postcss";
import { parseJsonObjectResponse } from "../src/lib/ai/parse-json-output.mjs";
import { parseCssOutput } from "../src/lib/ai/parse-css-output.mjs";
import { parseHtmlPageStageOutput, parseStructuredStageOutput, parseStylesheetStageOutput } from "../src/lib/ai/stage-output.mjs";
import { getPortfolioGenerationRetryDecision } from "../src/lib/jobs/portfolio-generation-retry.mjs";
import {
  normalizePortfolioPlanOutput,
  portfolioSitePlanSchema,
  portfolioSitePageSchema,
  portfolioSiteCssSchema,
  portfolioSiteDesignSchema,
  portfolioVisualRepairPatchSchema,
  applyPortfolioVisualRepairPatch
} from "../src/modules/intelligence/portfolio-site-draft.ts";
import {
  renderAiAuthoredDocument,
  validateAiAuthoredDocument,
  inspectAiAuthoredDesign
} from "../src/lib/templates/ai-authored-site.ts";
import { inspectRenderedPortfolio } from "../src/lib/templates/portfolio-render-qa.ts";
import { renderFolioEditorial } from "../src/lib/templates/folio-editorial.ts";

const archetypes = [
  { role: "Software Engineer", name: "Ari Morgan", headline: "Backend Software Engineer", project: "Signal Ledger", summary: "A reliable event processing service", skill: "TypeScript", experience: "Platform Engineer", education: "Computer Science", expected: ["Ari Morgan", "Signal Ledger", "TypeScript", "Platform Engineer", "Computer Science"] },
  { role: "Product Designer", name: "Nia Okafor", headline: "Product Designer", project: "Care Pathways", summary: "A patient onboarding redesign", skill: "Figma", experience: "Product Designer", education: "Interaction Design", expected: ["Nia Okafor", "Care Pathways", "Figma", "Product Designer", "Interaction Design"] },
  { role: "Researcher", name: "Sam Rivera", headline: "Human-Computer Interaction Researcher", project: "Accessible Interfaces Study", summary: "A study of accessible interaction patterns", skill: "Qualitative Research", experience: "Research Assistant", education: "Human-Computer Interaction", expected: ["Sam Rivera", "Accessible Interfaces Study", "Qualitative Research", "Research Assistant", "Human-Computer Interaction"] },
  { role: "Visual Creative", name: "Mina Chen", headline: "Illustrator and Visual Artist", project: "Field Notes Series", summary: "An original editorial illustration series", skill: "Illustration", experience: "Independent Illustrator", education: "Visual Communication", expected: ["Mina Chen", "Field Notes Series", "Illustration", "Independent Illustrator", "Visual Communication"] },
  { role: "Product Builder", name: "Leo Mensah", headline: "Indie Product Builder", project: "Quiet Metrics", summary: "A lightweight analytics product", skill: "Product Strategy", experience: "Founder", education: "Information Systems", expected: ["Leo Mensah", "Quiet Metrics", "Product Strategy", "Founder", "Information Systems"] }
];

const css = `:root{color-scheme:light;font-family:system-ui;color:#171717;background:#f8f7f4}body{margin:0;line-height:1.6}main{max-width:72rem;margin:auto;padding:4rem}h1{font-size:clamp(2.5rem,7vw,6rem)}a:focus-visible{outline:2px solid currentColor}@media(max-width:700px){main{padding:1rem}}@media(prefers-reduced-motion:reduce){*{scroll-behavior:auto!important;transition:none!important}}`;

function createSnapshot(person) {
  return {
    schemaVersion: 1,
    portfolio: { name: `${person.name} Portfolio`, slug: null },
    profile: { displayName: person.name, headline: person.headline, biography: `I work on ${person.project.toLowerCase()} and related professional challenges.`, location: "Remote", avatarUrl: null, contactEmail: `${person.name.split(" ")[0].toLowerCase()}@example.test`, availability: "Available for selected projects" },
    projects: [{ title: person.project, summary: person.summary, description: `${person.summary} built by ${person.name}.`, category: person.role, status: "Completed", technologies: [person.skill], demoUrl: "https://example.test/demo", sourceUrl: "https://github.com/example/project", imageUrl: null }],
    skills: [{ name: person.skill, category: "Core", proficiency: "Advanced" }],
    experiences: [{ role: person.experience, organization: "Studio North", description: `Worked on ${person.project}.`, location: "Remote", startDate: "2022", endDate: "2024", isCurrent: false }],
    educations: [{ institution: "North Institute", qualification: "Bachelor's Degree", fieldOfStudy: person.education, description: "Completed professional study.", startDate: "2018", endDate: "2022", credentialUrl: null }],
    socialLinks: [{ platform: "LinkedIn", label: "LinkedIn", url: "https://linkedin.com/in/example" }],
    pages: []
  };
}

function createMarkup(person) {
  return `<main id="main"><header><p>${person.role}</p><h1>${person.name}</h1><p>${person.headline}</p></header><section><h2>Selected work</h2><article><h3>${person.project}</h3><p>${person.summary}</p><p>${person.summary} built by ${person.name}.</p><p>${person.role}</p><p>Completed</p><p>${person.skill}</p><a href="https://example.test/demo">Live project</a><a href="https://github.com/example/project">Source code</a></article></section><section><h2>Skills</h2><p>${person.skill}</p><p>Core · Advanced</p></section><section><h2>Experience</h2><h3>${person.experience} · Studio North</h3><p>Worked on ${person.project}.</p><p>Remote</p><p>2022 — 2024</p></section><section><h2>Education</h2><h3>Bachelor's Degree</h3><p>North Institute · ${person.education}</p><p>Completed professional study.</p><p>2018 — 2022</p></section><footer><p>Remote · Available for selected projects</p><p>I work on ${person.project.toLowerCase()} and related professional challenges.</p><a href="mailto:${person.name.split(" ")[0].toLowerCase()}@example.test">Contact</a><a href="https://linkedin.com/in/example">LinkedIn</a></footer></main>`;
}

function createPlan(person) {
  return normalizePortfolioPlanOutput({
    title: `${person.name} — Portfolio`,
    description: `Selected work and professional experience of ${person.name}.`,
    audience: `People evaluating ${person.role.toLowerCase()} work.`,
    primaryGoal: "Help visitors understand verified work and make contact.",
    contentStrategy: "Lead with the strongest verified project, then supporting skills and experience.",
    designPrinciples: ["Evidence-led hierarchy", "Distinctive editorial pacing"],
    designSystem: {
      visualConcept: `A role-specific editorial identity for ${person.name}, grounded in verified work.`,
      typography: "Expressive display type paired with a readable neutral sans-serif.",
      palette: "Warm neutral foundation with a restrained high-contrast accent.",
      composition: "An asymmetric project-led composition with deliberate whitespace.",
      spacing: "A generous spacing rhythm with clear content groupings.",
      imagery: "Use only approved project imagery; do not invent visual assets.",
      motion: "Restrained transitions with reduced-motion alternatives.",
      responsive: "Recompose layouts for narrow screens rather than shrinking columns.",
      signatureDetail: "A typographic project index that reinforces the professional identity.",
      avoid: ["Generic SaaS hero", "Repeated identical cards"]
    },
    artDirection: `Create a distinctive ${person.role.toLowerCase()} portfolio centered on the supplied work and evidence.`,
    pages: [{ slug: "home", title: "Home", description: "Main portfolio page.", designBrief: "An editorial introduction with a prominent featured project and supporting evidence." }],
    missingInformation: []
  });
}

test("evaluation corpus covers five professional archetypes with complete verified content", () => {
  assert.equal(archetypes.length, 5);
  for (const person of archetypes) {
    const snapshot = createSnapshot(person);
    const plan = createPlan(person);
    assert.equal(portfolioSitePlanSchema.safeParse(plan).success, true, `${person.role}: plan contract`);
    const markup = createMarkup(person);
    assert.equal(portfolioSitePageSchema.safeParse({ markup }).success, true, `${person.role}: page contract`);
    assert.equal(portfolioSiteCssSchema.safeParse({ css }).success, true, `${person.role}: CSS contract`);
    const candidate = portfolioSiteDesignSchema.parse({
      title: plan.title,
      description: plan.description,
      pages: [{ slug: "home", title: "Home", description: plan.description, markup }],
      css,
      missingInformation: []
    });
    validateAiAuthoredDocument(candidate.pages, candidate.css);
    assert.deepEqual(inspectAiAuthoredDesign(candidate), [], `${person.role}: deterministic source QA`);
    const rendered = renderAiAuthoredDocument(snapshot, candidate);
    const html = rendered.pages[0].markup;
    for (const expected of person.expected) assert.ok(html.includes(expected), `${person.role}: missing ${expected}`);
    assert.ok(html.includes('id="main"'), `${person.role}: main landmark`);
    assert.ok(html.includes("mailto:"), `${person.role}: contact link`);
    assert.ok(!html.includes("<script"), `${person.role}: script must not survive sanitization`);
    assert.ok(!rendered.css.includes("url("), `${person.role}: external CSS resources must not survive`);
  }
});

test("JSON stage contracts reject malformed, truncated, array and primitive provider output", () => {
  const valid = parseJsonObjectResponse('Preamble\n```json\n{"title":"Portfolio","pages":[]}\n```');
  assert.deepEqual(valid, { title: "Portfolio", pages: [] });
  for (const output of ["", "{\"title\":", "[1,2]", "null", "true", "{title: 'bad'}"]) {
    assert.throws(() => parseJsonObjectResponse(output));
  }
});

test("stylesheet contract rejects truncated or syntactically invalid provider output", () => {
  const parsed = parseCssOutput("```css\nbody{color:#111}\n```");
  assert.equal(postcss.parse(parsed).nodes.length, 1);
  assert.throws(() => postcss.parse("body { color: red;"));
  assert.throws(() => parseCssOutput("```css"));
});

test("production stage-output adapters enforce JSON, HTML and CSS contracts", () => {
  const objectSchema = { parse: (value) => {
    if (!value || typeof value.title !== "string") throw new TypeError("title must be a string");
    return value;
  } };
  assert.deepEqual(parseStructuredStageOutput({ text: '{"title":"A portfolio"}', schema: objectSchema, finishReason: "stop" }), { title: "A portfolio" });
  assert.throws(() => parseStructuredStageOutput({ text: "{\"title\":", schema: objectSchema, finishReason: "stop" }), (error) => error.name === "AIInvalidStructuredOutputError" && error.diagnostic.reason === "invalid_json");
  assert.throws(() => parseStructuredStageOutput({ text: '{"title":1}', schema: objectSchema, finishReason: "stop" }), (error) => error.name === "AIInvalidStructuredOutputError" && error.diagnostic.reason === "schema_validation_failed");
  assert.throws(() => parseStructuredStageOutput({ text: '{"title":"cut"}', schema: objectSchema, finishReason: "length" }), (error) => error.diagnostic.reason === "output_truncated");

  const stylesheetSchema = { parse: (value) => {
    if (typeof value.css !== "string" || value.css.length < 20) throw new TypeError("css too short");
    return value;
  } };
  assert.match(parseStylesheetStageOutput({ text: "body{color:#171717;background:#fff}", schema: stylesheetSchema, finishReason: "stop" }), /background/);
  assert.throws(() => parseStylesheetStageOutput({ text: "body { color: red;", schema: stylesheetSchema, finishReason: "stop" }), (error) => error.diagnostic.reason === "invalid_css_syntax");
  assert.throws(() => parseStylesheetStageOutput({ text: "body{color:#111}", schema: stylesheetSchema, finishReason: "length" }), (error) => error.diagnostic.reason === "output_truncated");

  const markup = `<main><h1>${"A portfolio with a complete professional introduction and meaningful work evidence."}</h1><p>${"Enough content to form a valid static HTML page fragment for this evaluation."}</p></main>`;
  assert.equal(parseHtmlPageStageOutput({ text: markup, finishReason: "stop" }), markup);
  assert.equal(parseHtmlPageStageOutput({ text: JSON.stringify({ markup }), finishReason: "stop" }), markup);
  assert.throws(() => parseHtmlPageStageOutput({ text: markup, finishReason: "length" }), (error) => error.diagnostic.reason === "output_truncated");
  assert.throws(() => parseHtmlPageStageOutput({ text: "<p>short</p>", finishReason: "stop" }), (error) => error.diagnostic.reason === "html_markup_missing");
});

test("retry matrix escalates to fallback only when policy says so and stops after fallback exhaustion", () => {
  const cases = [
    { code: "ai_provider_timeout", stageAttempt: 1, fallbackUsed: false, retryable: true, useFallback: false },
    { code: "ai_provider_timeout", stageAttempt: 2, fallbackUsed: false, retryable: true, useFallback: true },
    { code: "ai_provider_rate_limited", stageAttempt: 2, fallbackUsed: false, retryable: true, useFallback: true },
    { code: "ai_invalid_structured_output", stageAttempt: 1, fallbackUsed: false, retryable: true, useFallback: true },
    { code: "ai_invalid_structured_output", stageAttempt: 2, fallbackUsed: true, retryable: false, useFallback: false },
    { code: "ai_provider_access_denied", stageAttempt: 1, fallbackUsed: true, retryable: false, useFallback: false },
    { code: "unknown_error", stageAttempt: 1, fallbackUsed: false, retryable: false, useFallback: false }
  ];
  for (const item of cases) {
    const decision = getPortfolioGenerationRetryDecision(item);
    assert.equal(decision.retryable, item.retryable, JSON.stringify(item));
    assert.equal(decision.useFallback, item.useFallback, JSON.stringify(item));
    assert.ok(decision.retryDelaySeconds >= 1 && decision.retryDelaySeconds <= 120);
  }
});

test("visual patch contract applies exact unique anchors and preserves unrelated portfolio content", () => {
  const person = archetypes[0];
  const markup = createMarkup(person);
  const design = { title: "Portfolio", description: "A portfolio", pages: [{ slug: "home", title: "Home", description: "Home", markup }], css, missingInformation: [] };
  const anchor = `<p>${person.summary}</p>`;
  const patch = portfolioVisualRepairPatchSchema.parse({ htmlPatches: [{ pageSlug: "home", find: anchor, replace: `<p>${person.summary} with clearer editorial emphasis.</p>` }], cssPatch: ".hero{max-width:70rem}", summary: "Clarify project hierarchy" });
  const repaired = applyPortfolioVisualRepairPatch(design, patch);
  assert.ok(repaired.pages[0].markup.includes("with clearer editorial emphasis"));
  assert.ok(repaired.pages[0].markup.includes(person.project));
  assert.ok(repaired.pages[0].markup.includes(person.skill));
  assert.ok(repaired.css.includes(".hero{max-width:70rem}"));
  assert.throws(() => applyPortfolioVisualRepairPatch(design, { ...patch, htmlPatches: [{ ...patch.htmlPatches[0], find: "not an exact anchor" }] }));
});

test("rendered static output must satisfy document, accessibility and navigation checks", () => {
  const validHtml = '<!doctype html><html lang="en"><head><title>Portfolio</title><meta name="description" content="Selected work"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><main id="main"><h1>Portfolio</h1><a href="about.html">About</a><img src="project.webp" alt="Project"></main></body></html>';
  const valid = inspectRenderedPortfolio({ "index.html": validHtml, "about.html": validHtml.replace("href=\"about.html\"", "href=\"index.html\"") }, 2);
  assert.equal(valid.status, "passed");
  const broken = inspectRenderedPortfolio({ "index.html": validHtml.replace('href="about.html"', 'href="missing.html"').replace('alt="Project"', "") }, 1);
  assert.equal(broken.status, "failed");
  assert.ok(broken.static.checks.some((check) => check.name.endsWith("internal_links") && check.status === "failed"));
  assert.ok(broken.static.checks.some((check) => check.name.endsWith("images_have_alt") && check.status === "failed"));

  const person = archetypes[0];
  const source = createSnapshot(person);
  const plan = createPlan(person);
  const design = {
    title: plan.title,
    description: plan.description,
    pages: [{ slug: "home", title: "Home", description: plan.description, markup: createMarkup(person) }],
    css,
    missingInformation: []
  };
  const productionSnapshot = {
    schemaVersion: 1,
    portfolio: { name: source.portfolio.name, slug: "ari-morgan" },
    profile: {
      displayName: source.profile.displayName, headline: source.profile.headline,
      biography: source.profile.biography, location: source.profile.location,
      avatarUrl: null, contactEmail: source.profile.contactEmail, availability: source.profile.availability
    },
    projects: source.projects.map((item, sortOrder) => ({
      title: item.title, slug: "signal-ledger", summary: item.summary, description: item.description,
      category: item.category, status: "completed", technologies: item.technologies,
      imageUrl: null, demoUrl: item.demoUrl, sourceUrl: item.sourceUrl, featured: true, sortOrder
    })),
    experiences: source.experiences.map((item, sortOrder) => ({ ...item, sortOrder })),
    educations: source.educations.map((item, sortOrder) => ({ ...item, sortOrder })),
    skills: source.skills.map((item, sortOrder) => ({ ...item, sortOrder })),
    socialLinks: source.socialLinks.map((item, sortOrder) => ({ ...item, sortOrder })),
    pages: [{ title: "Home", slug: "home", pageType: "home", description: plan.description, sortOrder: 0, sections: [] }],
    design
  };
  const productionRendered = renderFolioEditorial(productionSnapshot);
  const productionQa = inspectRenderedPortfolio(productionRendered.files, design.pages.length);
  assert.equal(productionRendered.pageCount, 1);
  assert.equal(productionQa.status, "passed", JSON.stringify(productionQa.static.checks.filter((check) => check.status === "failed")));
  assert.ok(productionRendered.files["index.html"].includes("Signal Ledger"));
});

test("content coverage restores omitted verified source records and strips unsafe model markup", () => {
  const person = archetypes[1];
  const snapshot = createSnapshot(person);
  const sparseDesign = {
    title: "Portfolio",
    description: "A portfolio",
    pages: [{ slug: "home", title: "Home", description: "Home", markup: `<main><h1>${person.name}</h1><p>${person.headline}</p><script>window.__unsafe = true</script><a href="https://unverified.example">Unverified link</a></main>` }],
    css: "body{color:#171717;background:#fff}"
  };
  const rendered = renderAiAuthoredDocument(snapshot, sparseDesign);
  const html = rendered.pages[0].markup;
  for (const expected of person.expected) assert.ok(html.includes(expected), `missing recovered source fact ${expected}`);
  assert.ok(html.includes(person.project));
  assert.ok(html.includes("mf-source-completeness"));
  assert.doesNotMatch(html, /<script|window\.__unsafe/);
  assert.doesNotMatch(html, /href="https:\/\/unverified\.example"/);
});
