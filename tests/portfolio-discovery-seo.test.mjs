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
  }, {
    title: "About",
    slug: "about",
    pageType: "about",
    description: "About Ada.",
    sortOrder: 1,
    sections: []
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

test("GitHub Pages publishing output includes canonical URLs, sitemap, and robots rules", () => {
  const rendered = renderFolioEditorial(snapshot, { siteUrl: "https://example.github.io/portfolio/" });
  const html = rendered.files["index.html"];
  assert.match(html, /rel="canonical" href="https:\/\/example\.github\.io\/portfolio\//);
  assert.match(html, /property="og:url"/);
  assert.match(rendered.files["sitemap.xml"], /<loc>https:\/\/example\.github\.io\/portfolio\/about\.html<\/loc>/);
  assert.match(rendered.files["robots.txt"], /Sitemap: https:\/\/example\.github\.io\/portfolio\/sitemap\.xml/);
  assert.ok(rendered.files["sitemap.xml"].includes("\n"));
  assert.ok(rendered.files["robots.txt"].includes("\n"));
});

test("canonical metadata and sitemap are omitted when no public origin is known", () => {
  const rendered = renderFolioEditorial(snapshot);
  assert.equal(rendered.files["sitemap.xml"], undefined);
  assert.equal(rendered.files["robots.txt"], undefined);
  assert.doesNotMatch(rendered.files["index.html"], /rel="canonical"/);
});

test("static portfolio uses the selected supported locale for generated controls", () => {
  const html = renderFolioEditorial({ ...snapshot, locale: "fr" }).files["index.html"];
  assert.match(html, /<html lang="fr">/);
  assert.match(html, /placeholder="Rechercher des projets, technologies ou sujets"/);
  assert.match(html, /aria-label="Filtrer les projets par catégorie"/);
  assert.match(html, />Tous<\/button>/);
  assert.match(html, /Aucun projet ne correspond/);
  assert.match(html, /Aller au contenu/);
});

test("static portfolio displays only a real repository sync timestamp", () => {
  const timestamp = "2026-12-20T10:30:00.000Z";
  const html = renderFolioEditorial({ ...snapshot, locale: "es", lastSyncedAt: timestamp }).files["index.html"];
  assert.match(html, /<html lang="es">/);
  assert.match(html, /Última sincronización/);
  assert.match(html, /datetime="2026-12-20T10:30:00.000Z"/);
  assert.match(html, /"dateModified":"2026-12-20T10:30:00.000Z"/);
  const withoutSync = renderFolioEditorial(snapshot).files["index.html"];
  assert.doesNotMatch(withoutSync, /Last synced|Última sincronización|dateModified/);
});
