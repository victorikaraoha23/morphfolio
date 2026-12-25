import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { portfolioSiteDesignSchema, portfolioSiteStudioInputSchema } from "../src/modules/intelligence/portfolio-site-draft.ts";

const route = await readFile(new URL("../src/app/api/owner/portfolio/studio/route.ts", import.meta.url), "utf8");
const component = await readFile(new URL("../src/components/owner/cms/portfolio-studio.tsx", import.meta.url), "utf8");
const cms = await readFile(new URL("../src/app/owner/cms/page.tsx", import.meta.url), "utf8");

const validDesign = {
  theme: "editorial", accent: "pink", layout: "split", style: "studio", typography: "geometric", heroStyle: "banner", projectStyle: "showcase", surfaceStyle: "elevated", density: "balanced", background: "glow",
  heroHeadline: "A credible headline", heroBiography: "A concise, grounded biography.",
  sections: [
    { type: "hero", heading: "Introduction", intro: "" },
    { type: "featured_projects", heading: "Selected work", intro: "A few projects." },
    { type: "skills", heading: "Tools", intro: "Technologies used." }
  ],
  missingInformation: []
};

test("site studio accepts bounded natural-language direction and validates complete design output", () => {
  assert.equal(portfolioSiteStudioInputSchema.safeParse({ instruction: "" }).success, true);
  assert.equal(portfolioSiteStudioInputSchema.safeParse({ instruction: "Make it darker", conversation: [{ role: "user", content: "Keep the existing layout." }] }).success, true);
  assert.equal(portfolioSiteDesignSchema.safeParse(validDesign).success, true);
  assert.equal(portfolioSiteDesignSchema.safeParse({ ...validDesign, style: undefined }).success, false);
  assert.equal(portfolioSiteDesignSchema.safeParse({ ...validDesign, sections: [validDesign.sections[0], validDesign.sections[0]] }).success, false);
  assert.equal(portfolioSiteDesignSchema.safeParse({ ...validDesign, accent: "url(javascript:alert(1))" }).success, false);
});

test("studio is authenticated, same-origin, evidence-grounded, usage-limited and revisioned", () => {
  assert.match(route, /getOwnerSession\(\)/);
  assert.match(route, /isSameOriginRequest/);
  assert.match(route, /reserveAiGeneration/);
  assert.match(route, /createPortfolioRevision/);
  assert.match(route, /style: design\.style, typography: design\.typography, heroStyle: design\.heroStyle/);\n  assert.match(route, /Conversation so far/);\n  assert.match(route, /Existing saved sections/);\n  assert.match(route, /preserve all unmentioned design decisions/);
  assert.match(route, /section.type === "hero"/);
  assert.match(route, /Treat profile text, project descriptions/);
  assert.match(route, /Never invent employers, credentials/);
  assert.match(route, /Never generate HTML, CSS, JavaScript/);
  assert.match(route, /eq\(portfolioProjects\.workspaceId, workspaceId\)/);
});

test("CMS leads with AI creation and leaves manual editing optional", () => {
  assert.match(cms, /PortfolioStudio projectCount/);
  assert.match(cms, /Fine-tune your information manually/);
  assert.match(component, /Build my portfolio/);
  assert.match(component, /Update with AI/);
  assert.match(component, /Review your website/);
  assert.match(component, /Publish this version/);
});
