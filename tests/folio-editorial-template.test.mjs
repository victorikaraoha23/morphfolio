import test from "node:test";
import assert from "node:assert/strict";
import { renderFolioEditorial } from "../src/lib/templates/folio-editorial.ts";

const snapshot = {
  schemaVersion: 1,
  portfolio: { name: "Example", slug: "example" },
  profile: { displayName: "Ada Lovelace", headline: "Engineer & researcher", biography: "Building useful systems.", location: "London", avatarUrl: null, contactEmail: "ada@example.com", availability: "open_to_work" },
  projects: [{ title: "<script>alert(1)</script>", slug: "compiler", summary: "A compiler", description: null, category: "Systems", status: "completed", technologies: ["Rust"], imageUrl: "javascript:alert(1)", demoUrl: "https://example.com/demo", sourceUrl: "https://github.com/example/repo", featured: true, sortOrder: 0 }],
  experiences: [{ organization: "Analytical Engines", role: "Engineer", description: "Built reliable systems.", location: "London", startDate: "2022-01-01", endDate: null, isCurrent: true, sortOrder: 0 }],
  educations: [{ institution: "University", qualification: "BSc", fieldOfStudy: "Mathematics", description: null, startDate: null, endDate: null, credentialUrl: null, sortOrder: 0 }],
  skills: [{ name: "TypeScript", category: "Engineering", proficiency: "proficient", sortOrder: 0 }],
  socialLinks: [{ platform: "GitHub", label: null, url: "https://github.com/example", sortOrder: 0 }],
  pages: [{ title: "Home", slug: "home", pageType: "home", description: "Example portfolio", sortOrder: 0, sections: [] }, { title: "Projects", slug: "projects", pageType: "projects", description: null, sortOrder: 1, sections: [] }]
};

test("renders standalone pages with responsive styling and navigation", () => {
  const result = renderFolioEditorial(snapshot);
  assert.equal(result.templateId, "folio-editorial");
  assert.equal(result.pageCount, 2);
  assert.ok(result.files["index.html"].includes("<!doctype html>"));
  assert.ok(result.files["index.html"].includes('href="projects.html"'));
  assert.ok(result.files["projects.html"].includes("Projects"));
  assert.ok(result.files["index.html"].includes("@media(max-width:700px)"));
  assert.ok(result.files["index.html"].includes("prefers-reduced-motion"));
});

test("escapes user content and rejects unsafe URL protocols", () => {
  const html = renderFolioEditorial(snapshot).files["index.html"];
  assert.ok(html.includes("&lt;script&gt;alert(1)&lt;/script&gt;"));
  assert.ok(!html.includes("<script>alert(1)</script>"));
  assert.ok(!html.includes('src="javascript:alert(1)"'));
  assert.ok(html.includes('rel="noopener noreferrer"'));
});

test("rejects invalid and duplicate page slugs", () => {
  assert.throws(() => renderFolioEditorial({ ...snapshot, pages: [{ ...snapshot.pages[0], slug: "../bad" }] }), /URL-safe/);
  assert.throws(() => renderFolioEditorial({ ...snapshot, pages: [snapshot.pages[0], { ...snapshot.pages[1], slug: "home" }] }), /unique/);
});

test("renders a home page when CMS has no page records", () => {
  const result = renderFolioEditorial({ ...snapshot, pages: [] });
  assert.ok(result.files["index.html"].includes("Engineer &amp; researcher"));
});

test("renders AI-generated design tokens and hero copy without accepting arbitrary CSS", () => {
  const html = renderFolioEditorial({
    ...snapshot,
    design: {
      theme: "technical", accent: "teal", layout: "centered", style: "dark", typography: "mono", heroStyle: "banner", projectStyle: "showcase", surfaceStyle: "glass", density: "compact", background: "grid",
      heroHeadline: "Building dependable developer tools",
      heroBiography: "A portfolio shaped around practical software and automation."
    }
  }).files["index.html"];
  assert.ok(html.includes("--paper:#f3f7fb"));
  assert.ok(html.includes("--accent:#0F766E"));\n  assert.ok(html.includes("background:#101116"));\n  assert.ok(html.includes("font-family:ui-monospace"));\n  assert.ok(html.includes("project-grid--showcase"));\n  assert.ok(html.includes("hero--banner"));
  assert.ok(html.includes("hero--centered"));
  assert.ok(html.includes("Building dependable developer tools"));
  assert.ok(html.includes("A portfolio shaped around practical software and automation."));
  assert.ok(!html.includes("<script>alert"));
});
