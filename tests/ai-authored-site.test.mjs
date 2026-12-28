import test from "node:test";
import assert from "node:assert/strict";
import { renderAiAuthoredDocument } from "../src/lib/templates/ai-authored-site.ts";

const snapshot = {
  profile: {
    displayName: "Ari Morgan",
    headline: "Independent Product Designer & Frontend Developer",
    biography: "I design clear digital products and build accessible interfaces.",
    location: "London",
    avatarUrl: null,
    contactEmail: null,
    availability: null
  },
  projects: [],
  experiences: [],
  educations: [],
  skills: [],
  socialLinks: [],
  pages: []
};

const css = "body{margin:0;color:#171717;background:#f8f7f4}h1{font-size:3rem}@media(max-width:700px){h1{font-size:2rem}}@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}";

test("does not append a duplicate profile block when the generated page already contains profile values", () => {
  const result = renderAiAuthoredDocument(snapshot, {
    pages: [{
      slug: "home",
      title: "Ari Morgan",
      description: "Portfolio",
      markup: '<main id="main"><h1>Ari Morgan</h1><p>Independent Product Designer &amp; Frontend Developer</p><p>I design clear digital products and build accessible interfaces.</p><p>London</p></main>'
    }],
    css
  });
  const html = result.pages[0].markup;
  assert.equal((html.match(/Ari Morgan/g) ?? []).length, 1);
  assert.equal(html.includes("mf-complete-profile"), false);
  assert.equal(html.includes("mf-source-completeness"), false);
});

test("profile completeness fallback appends only the missing fields", () => {
  const result = renderAiAuthoredDocument(snapshot, {
    pages: [{
      slug: "home",
      title: "Ari Morgan",
      description: "Portfolio",
      markup: '<main id="main"><h1>Ari Morgan</h1><p>Independent Product Designer &amp; Frontend Developer</p></main>'
    }],
    css
  });
  const html = result.pages[0].markup;
  assert.equal((html.match(/Ari Morgan/g) ?? []).length, 1);
  assert.equal((html.match(/Independent Product Designer/g) ?? []).length, 1);
  assert.equal((html.match(/I design clear digital products/g) ?? []).length, 1);
  assert.equal((html.match(/London/g) ?? []).length, 1);
  assert.match(html, /mf-complete-profile/);
});
