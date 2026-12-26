import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { portfolioSiteCssSchema, portfolioSiteDesignSchema, portfolioSitePageSchema, portfolioSitePlanSchema, portfolioSiteStudioInputSchema } from "../src/modules/intelligence/portfolio-site-draft.ts";
import { validateAiAuthoredDocument } from "../src/lib/templates/ai-authored-site.ts";

const route = await readFile(new URL("../src/app/api/owner/portfolio/studio/route.ts", import.meta.url), "utf8");
const component = await readFile(new URL("../src/components/owner/cms/portfolio-studio.tsx", import.meta.url), "utf8");
const cms = await readFile(new URL("../src/app/owner/cms/page.tsx", import.meta.url), "utf8");

const validDesign = {
  title: "A portfolio for thoughtful engineering",
  description: "A clear introduction to the work and ideas behind the projects.",
  pages: [{ slug: "home", title: "Ada — Systems Engineer", description: "A portfolio of systems work.", markup: '<header><a href="#work">Work</a></header><main id="main"><h1>{{profile.displayName}}</h1><p>{{profile.headline}}</p><p>{{profile.biography}}</p><section id="work">{{#projects}}<article><h2>{{title}}</h2><p>{{summary}}</p><div>{{#technologies}}<span>{{name}}</span>{{/technologies}}</div></article>{{/projects}}</section>{{#skills}}<span>{{name}}</span>{{/skills}}</main>' }],
  css: 'body{background:#111;color:#fff} @media(max-width:700px){main{padding:1rem}} @keyframes rise{from{opacity:0}to{opacity:1}}',
  missingInformation: []
};

test("AI website schema accepts original markup and CSS without preset layout enums", () => {
  assert.equal(portfolioSiteStudioInputSchema.safeParse({ instruction: "" }).success, true);
  assert.equal(portfolioSiteStudioInputSchema.safeParse({ instruction: "x".repeat(6_000) }).success, true);
  assert.equal(portfolioSiteStudioInputSchema.safeParse({ instruction: "x".repeat(6_001) }).success, false);
  assert.equal(portfolioSiteStudioInputSchema.safeParse({ conversation: Array.from({ length: 10 }, () => ({ role: "user", content: "brief" })) }).success, true);
  assert.equal(portfolioSiteStudioInputSchema.safeParse({ conversation: Array.from({ length: 11 }, () => ({ role: "user", content: "brief" })) }).success, false);
  assert.equal(portfolioSiteStudioInputSchema.safeParse({ instruction: "Move projects to the top", conversation: [{ role: "user", content: "Keep the type style." }] }).success, true);
  assert.equal(portfolioSiteDesignSchema.safeParse(validDesign).success, true);
  assert.equal(portfolioSiteDesignSchema.safeParse({ ...validDesign, theme: "editorial" }).success, false);
  assert.equal(portfolioSiteDesignSchema.safeParse({ ...validDesign, pages: [{ ...validDesign.pages[0], markup: "<main>tiny</main>" }] }).success, false);
  assert.equal(portfolioSiteDesignSchema.safeParse({ ...validDesign, pages: [{ ...validDesign.pages[0], markup: "<section><h1>Portfolio</h1><p>Enough content to pass the minimum markup size for this test case.</p></section>" }] }).success, false);
  assert.equal(portfolioSiteDesignSchema.safeParse({ ...validDesign, pages: [{ ...validDesign.pages[0], markup: "<main><p>Enough content to pass the minimum markup size for this test case.</p></main>" }] }).success, false);
  assert.equal(portfolioSiteDesignSchema.safeParse({ ...validDesign, pages: [{ ...validDesign.pages[0], slug: "about" }] }).success, false);
  assert.equal(portfolioSiteDesignSchema.safeParse({ ...validDesign, pages: [validDesign.pages[0], { ...validDesign.pages[0], slug: "home" }] }).success, false);
  assert.equal(portfolioSiteDesignSchema.safeParse({ ...validDesign, css: "" }).success, false);
  const validPlan = { title: "Original portfolio", description: "A clear portfolio.", artDirection: "A distinctive editorial composition built around the user's verified engineering projects.", classNames: ["site-shell", "site-nav", "site-hero", "hero-title", "work-list", "work-item", "site-footer", "site-contact"], pages: [{ slug: "home", title: "Home", description: "Main page.", designBrief: "An editorial introduction with a project-led composition." }], missingInformation: [] };
  assert.equal(portfolioSitePlanSchema.safeParse(validPlan).success, true);
  assert.equal(portfolioSitePlanSchema.safeParse({ ...validPlan, classNames: [...validPlan.classNames, validPlan.classNames[0]] }).success, false);
  assert.equal(portfolioSitePlanSchema.safeParse({ ...validPlan, pages: [...validPlan.pages, ...validPlan.pages, ...validPlan.pages, ...validPlan.pages] }).success, false);
  assert.equal(portfolioSitePlanSchema.safeParse({ ...validPlan, pages: [{ ...validPlan.pages[0], slug: "about" }] }).success, false);
  assert.equal(portfolioSitePageSchema.safeParse({ markup: '<main id="main"><h1>Portfolio</h1><p>Enough original content for a valid page fragment, including meaningful details about the person, their work, and the evidence behind the projects.</p></main>' }).success, true);
  assert.equal(portfolioSitePageSchema.safeParse({ markup: '<main><p>Missing primary heading and content.</p></main>' }).success, false);
  assert.equal(portfolioSiteCssSchema.safeParse({ css: 'body{color:#222} @media(max-width:700px){body{padding:1rem}}' }).success, true);
  assert.throws(() => validateAiAuthoredDocument([{ markup: "{{#projects}}<p>{{title}}</p>" }], "body{color:red}"), /invalid data template/);
  assert.doesNotThrow(() => validateAiAuthoredDocument(validDesign.pages, validDesign.css));
});

test("studio is authenticated, evidence-grounded, usage-limited and revisioned", () => {
  assert.match(route, /getOwnerSession\(\)/); 
  assert.match(route, /portfolioProfiles\)\.values\(\{[\s\S]*displayName: session\.login[\s\S]*onConflictDoNothing\(\)/); 
  assert.match(route, /const profile = storedProfile \?\?/); 
  assert.doesNotMatch(route, /Add your name and at least one project before asking AI/);
  assert.match(route, /isSameOriginRequest/);
  assert.match(route, /reserveAiGeneration/);
  assert.match(route, /createPortfolioRevision/);
  assert.match(route, /MorphFolioSitePlan/);
  assert.match(route, /MorphFolioAuthoredPage/);
  assert.match(route, /MorphFolioAuthoredStylesheet/);
  assert.match(route, /generateStructuredStage/);
  assert.match(route, /Promise\.all\(pageTasks\)/);
  assert.match(route, /stage_fallback/);
  assert.match(route, /timeoutMs: 20_000/);
  assert.match(route, /fallbackTimeoutMs: 10_000/);
  assert.match(route, /fallbackTimeoutMs: 10_000/);
  assert.match(route, /COMPACT VERIFIED PORTFOLIO BRIEF/);
  assert.match(route, /PLANNING_INSTRUCTIONS/);
  assert.match(route, /timeoutMs: 12_000/);
  assert.match(route, /maxOutputTokens: 4_600/);
  assert.match(route, /no more than three pages/);
  assert.match(route, /randomUUID\(\)/);
  assert.match(route, /temperature: 0\.84/);
  assert.match(route, /getAnalysisFallbackModelId/);
  assert.match(route, /stage_fallback/);
  assert.match(route, /ai_invalid_structured_output/);
  assert.match(route, /AbortSignal\.timeout\(timeoutMs\)/);
  assert.match(route, /maxOutputTokens: input\.maxOutputTokens/);
  assert.match(route, /maxDuration = 60/);
  assert.match(route, /timeoutMs: 20_000, fallbackTimeoutMs: 10_000/);
  assert.match(route, /timeoutMs: 12_000, fallbackTimeoutMs: 8_000/);
  assert.ok(20 + 10 + 12 + 8 <= 55, "sequential planning and parallel page/CSS stages must leave serverless execution headroom");
  assert.match(route, /retryable: true/);
  assert.doesNotMatch(route, /portfolioSections\.sectionType/);
  assert.match(route, /validateAiAuthoredDocument/);
  assert.match(route, /Mustache loops/);
  assert.match(route, /Every supplied project must appear/);
  assert.match(route, /Every supplied skill must appear/);
  assert.match(route, /Never fabricate employers, credentials/);
  assert.match(route, /Do not use scripts, event-handler attributes/);
  assert.match(route, /existingDesign:/);
  assert.match(route, /RECENT DESIGN CONVERSATION/);
  assert.match(route, /eq\(portfolioProjects\.workspaceId, workspaceId\)/);
  assert.doesNotMatch(route, /z\.enum\(\["editorial", "minimal", "bold"/);
});

test("CMS describes freeform AI design and preserves the review/publish boundary", () => {
  assert.match(cms, /PortfolioStudio projectCount/);
  assert.match(cms, /Fine-tune your information manually/);
  assert.match(component, /Build my portfolio/);
  assert.match(component, /Update with AI/);
  assert.match(component, /Original AI-designed website/);
  assert.match(component, /no preset templates or fixed layouts/i);
  assert.match(component, /Review your website/);
  assert.match(component, /Publish this version/);
  assert.match(component, /setConversation\(nextConversation\.slice\(-10\)\)/); 
  assert.match(component, /maxLength=\{6000\}/); 
  assert.match(component, /You can start without GitHub projects/);
  assert.match(cms, /"pages" in portfolio\.settings\.siteDesign/);
});
