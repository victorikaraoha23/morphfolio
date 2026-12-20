import test from "node:test";
import assert from "node:assert/strict";
import { renderFolioEditorial } from "../src/lib/templates/folio-editorial.ts";

const snapshot = {
  schemaVersion: 1,
  portfolio: { name: "Ada Example", slug: "ada-example" },
  profile: {
    displayName: "Ada Example",
    headline: "Software engineer",
    biography: "I build useful software.",
    location: "Lagos",
    avatarUrl: null,
    contactEmail: null,
    availability: null
  },
  projects: [
    {
      title: "Searchable <Platform>",
      slug: "searchable-platform",
      summary: "A search tool for developers.",
      description: null,
      category: "Developer Tools",
      status: "completed",
      technologies: ["TypeScript", "Next.js"],
      imageUrl: null,
      demoUrl: null,
      sourceUrl: "https://github.com/example/project",
      featured: true,
      sortOrder: 0
    },
    {
      title: "Research Assistant",
      slug: "research-assistant",
      summary: "An AI research experiment.",
      description: null,
      category: "AI",
      status: "experimental",
      technologies: ["Python"],
      imageUrl: null,
      demoUrl: null,
      sourceUrl: null,
      featured: false,
      sortOrder: 1
    }
  ],
  experiences: [],
  educations: [],
  skills: [],
  socialLinks: [{ platform: "GitHub", label: "GitHub", url: "https://github.com/example", sortOrder: 0 }],
  pages: [{
    title: "Home",
    slug: "home",
    pageType: "home",
    description: "A portfolio of software projects.",
    sortOrder: 0,
    sections: [{ sectionKey: "projects", sectionType: "projects_grid", config: {}, sortOrder: 0 }]
  }]
};

test("static portfolio exports include searchable, filterable project cards", () => {
  const html = renderFolioEditorial(snapshot).files["index.html"];
  assert.match(html, /data-project-search/);
  assert.match(html, /data-project-filters/);
  assert.match(html, /data-project-card/);
  assert.match(html, /data-category="Developer Tools"/);
  assert.match(html, /data-category="AI"/);
  assert.match(html, /data-project-empty/);
  assert.match(html, /aria-pressed="true"/);
  assert.match(html, /addEventListener\('input'/);
});

test("static portfolio exports include page metadata and safe Person structured data", () => {
  const html = renderFolioEditorial(snapshot).files["index.html"];
  assert.match(html, /name="description"/);
  assert.match(html, /property="og:title"/);
  assert.match(html, /property="og:description"/);
  assert.match(html, /name="twitter:card"/);
  assert.match(html, /application\/ld\+json/);
  assert.match(html, /"@type":"Person"/);
  assert.match(html, /https:\/\/github.com\/example/);
  assert.match(html, /Searchable &lt;Platform&gt;/);
  assert.doesNotMatch(html, /<Platform>/);
});
