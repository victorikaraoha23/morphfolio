import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { portfolioSiteDesignSchema, portfolioSiteStudioInputSchema } from "../src/modules/intelligence/portfolio-site-draft.ts";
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
  assert.equal(portfolioSiteStudioInputSchema.safeParse({ instruction: "Move projects to the top", conversation: [{ role: "user", content: "Keep the type style." }] }).success, true);
  assert.equal(portfolioSiteDesignSchema.safeParse(validDesign).success, true);
  assert.equal(portfolioSiteDesignSchema.safeParse({ ...validDesign, theme: "editorial" }).success, false);
  assert.equal(portfolioSiteDesignSchema.safeParse({ ...validDesign, pages: [{ ...validDesign.pages[0], markup: "<main>tiny</main>" }] }).success, false);
  assert.equal(portfolioSiteDesignSchema.safeParse({ ...validDesign, pages: [{ ...validDesign.pages[0], markup: "<section><h1>Portfolio</h1><p>Enough content to pass the minimum markup size for this test case.</p></section>" }] }).success, false);
  assert.equal(portfolioSiteDesignSchema.safeParse({ ...validDesign, pages: [{ ...validDesign.pages[0], markup: "<main><p>Enough content to pass the minimum markup size for this test case.</p></main>" }] }).success, false);
  assert.equal(portfolioSiteDesignSchema.safeParse({ ...validDesign, pages: [{ ...validDesign.pages[0], slug: "about" }] }).success, false);
  assert.equal(portfolioSiteDesignSchema.safeParse({ ...validDesign, pages: [validDesign.pages[0], { ...validDesign.pages[0], slug: "home" }] }).success, false);
  assert.equal(portfolioSiteDesignSchema.safeParse({ ...validDesign, css: "" }).success, false);
  assert.throws(() => validateAiAuthoredDocument([{ markup: "{{#projects}}<p>{{title}}</p>" }], "body{color:red}"), /invalid data template/);
  assert.doesNotThrow(() => validateAiAuthoredDocument(validDesign.pages, validDesign.css));
});

test("studio is authenticated, evidence-grounded, usage-limited and revisioned", () => {
  assert.match(route, /getOwnerSession\(\)/);
  assert.match(route, /isSameOriginRequest/);
  assert.match(route, /reserveAiGeneration/);
  assert.match(route, /createPortfolioRevision/);
  assert.match(route, /MorphFolioOriginalStaticWebsite/);
  assert.match(route, /randomUUID\(\)/);
  assert.match(route, /temperature: 0\.86/);
  assert.match(route, /getAnalysisFallbackModelId/);
  assert.match(route, /primary_attempt_failed/);
  assert.match(route, /ai_invalid_structured_output/);
  assert.match(route, /AbortSignal\.timeout\(25_000\)/);
  assert.match(route, /maxOutputTokens: 12_000/);
  assert.match(route, /maxDuration = 60/);
  assert.match(route, /retryable: true/);
  assert.doesNotMatch(route, /portfolioSections\.sectionType/);
  assert.match(route, /validateAiAuthoredDocument/);
  assert.match(route, /Mustache loops/);
  assert.match(route, /Every supplied project must appear/);
  assert.match(route, /Every supplied skill must appear/);
  assert.match(route, /Never fabricate employers, credentials/);
  assert.match(route, /Do not use scripts, event-handler attributes/);
  assert.match(route, /existingDesign:/);
  assert.match(route, /Conversation so far/);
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
  assert.match(component, /setConversation\(nextConversation\.slice\(-8\)\)/);
  assert.match(cms, /"pages" in portfolio\.settings\.siteDesign/);
});
