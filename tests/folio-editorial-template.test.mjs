import test from "node:test";
import assert from "node:assert/strict";
import { escapeCssForStyleElement, renderFolioEditorial } from "../src/lib/templates/folio-editorial.ts";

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
  assert.ok(html.includes("--accent:#0F766E"));
  assert.ok(html.includes("background:#101116"));
  assert.ok(html.includes("font-family:ui-monospace"));
  assert.ok(html.includes("project-grid--showcase"));
  assert.ok(html.includes("hero--banner"));
  assert.ok(html.includes("hero--banner"));
  assert.ok(html.includes("Building dependable developer tools"));
  assert.ok(html.includes("A portfolio shaped around practical software and automation."));
  assert.ok(!html.includes("<script>alert"));
});


test("renders an AI-authored website with every source record and no fixed site chrome", () => {
  const generated = {
    title: "Ada — Systems Engineer",
    description: "A portfolio of systems work.",
    pages: [{ slug: "home", title: "Home", description: "A portfolio of systems work.", markup: '<header><a href="#projects">Work</a></header><main id="main"><h1>{{profile.displayName}}</h1><p>{{profile.headline}}</p><p>{{profile.biography}}</p><section id="projects">{{#projects}}<article><h2>{{title}}</h2><p>{{summary}}</p><p>{{description}}</p><div>{{#technologies}}<span>{{name}}</span>{{/technologies}}</div>{{#hasDemo}}<a href="{{demoUrl}}">Live</a>{{/hasDemo}}{{#hasSource}}<a href="{{sourceUrl}}">Source</a>{{/hasSource}}</article>{{/projects}}</section><section>{{#skills}}<span>{{name}}</span>{{/skills}}</section><footer>{{#socialLinks}}<a href="{{safeUrl}}">{{label}}</a>{{/socialLinks}}</footer><a href="https://evil.example/phishing">Unverified link</a><img src="https://evil.example/tracker.png" alt="tracker" onerror="alert(1)"></main><script>alert(1)</script>' }],
    css: 'body{background:#101116;color:#fff} .hero{animation:rise 1s ease both}@keyframes rise{from{opacity:0;transform:translateY(20px)}to{opacity:1;transform:translateY(0)}} @media(max-width:700px){main{padding:1rem}} body{background-image:url(https://evil.example/x)}'
  };
  const html = renderFolioEditorial({ ...snapshot, design: generated }).files["index.html"];
  assert.ok(html.includes("Ada — Systems Engineer"));
  assert.ok(html.includes("Ada Lovelace"));
  assert.ok(html.includes("A compiler"));
  assert.ok(html.includes("TypeScript"));
  assert.ok(html.includes("Systems Engineer"));
  assert.ok(html.includes("University"));
  assert.ok(html.includes("https://github.com/example"));
  assert.ok(html.includes("@keyframes rise"));
  assert.ok(html.includes("prefers-reduced-motion"));
  assert.ok(!html.includes("<script>alert(1)</script>"));
  assert.ok(!html.includes("https://evil.example/x"));
  assert.ok(!html.includes("https://evil.example/phishing"));
  assert.ok(!html.includes("https://evil.example/tracker.png"));
  assert.ok(!html.includes('class="wrap nav"'));
  assert.ok(html.includes('href="#projects"'));
});

test("adds a completeness section when generated markup omits source-backed records", () => {
  const html = renderFolioEditorial({
    ...snapshot,
    design: { title: "Minimal", description: "Minimal portfolio", pages: [{ slug: "home", title: "Home", description: "Minimal portfolio", markup: '<main id="main"><h1>Welcome</h1></main>' }], css: "main{display:block}", missingInformation: [] }
  }).files["index.html"];
  assert.ok(html.includes("Ada Lovelace"));
  assert.ok(html.includes("A compiler"));
  assert.ok(html.includes("TypeScript"));
  assert.ok(html.includes("Analytical Engines"));
  assert.ok(html.includes("University"));
});


test("renders every AI-authored page and resolves only generated page links", () => {
  const design = {
    title: "Ada Lovelace",
    description: "A portfolio of work and ideas.",
    pages: [
      { slug: "home", title: "Home", description: "Introduction", markup: '<header><a href="projects.html">Projects</a></header><main id="main"><h1>Ada Lovelace</h1><p>Mathematician and writer.</p></main>' },
      { slug: "projects", title: "Projects", description: "Selected work", markup: '<header><a href="index.html">Home</a></header><main id="main"><h1>Selected work</h1><article><h2>Analytical Engines</h2><p>A compiler</p><p>Rust · completed</p></article></main>' }
    ],
    css: 'body{font-family:system-ui} .project{display:grid;grid-template-columns:1fr 1fr}',
    missingInformation: []
  };
  const output = renderFolioEditorial({ ...snapshot, design });
  assert.ok(output.files["index.html"].includes('href="projects.html"'));
  assert.ok(output.files["projects.html"].includes('href="index.html"'));
  assert.ok(output.files["projects.html"].includes("A compiler"));
  assert.equal(output.templateId, "ai-authored");
});


test("content coverage preserves every verified record in freeform static markup", () => {
  const minimal = {
    ...snapshot,
    profile: { displayName: "Ada Lovelace", headline: null, biography: null, location: null, avatarUrl: null, contactEmail: null, availability: null },
    projects: [{ title: "Compiler", slug: "compiler", summary: "A compiler", description: null, category: null, status: "completed", technologies: ["Rust"], imageUrl: null, demoUrl: null, sourceUrl: null, featured: false, sortOrder: 0 }],
    experiences: [], educations: [], skills: [], socialLinks: [],
    pages: [{ title: "Home", slug: "home", pageType: "home", description: "Home", sortOrder: 0, sections: [] }]
  };
  const design = {
    title: "Ada", description: "Portfolio",
    pages: [{ slug: "home", title: "Home", description: "Portfolio", markup: '<header><a href="#project-compiler">Compiler</a></header><main id="main"><h1>Ada Lovelace</h1><section><article id="project-compiler"><h2>Compiler</h2><p>A compiler</p><p>completed</p><span>Rust</span></article></section></main>' }],
    css: "main{display:block}", missingInformation: []
  };
  const html = renderFolioEditorial({ ...minimal, design }).files["index.html"];
  assert.ok(html.includes("Compiler"));
  assert.ok(!html.includes("<section class=\"mf-source-completeness\""));
  assert.ok(!html.includes("<section class=\"mf-complete-projects\""));
});


test("production renderer output passes the same static QA used before generation completion", async () => {
  const { inspectRenderedPortfolio } = await import("../src/lib/templates/portfolio-render-qa.ts");
  const design = {
    title: "Ada Lovelace", description: "A portfolio of work and ideas.",
    pages: [
      { slug: "home", title: "Home", description: "Introduction", markup: '<header><a href="projects.html">Projects</a></header><main id="main"><h1>Ada Lovelace</h1><p>Mathematician and writer.</p></main>' },
      { slug: "projects", title: "Projects", description: "Selected work", markup: '<header><a href="index.html">Home</a></header><main id="main"><h1>Selected work</h1>{{#projects}}<article><h2>{{title}}</h2></article>{{/projects}}</main>' }
    ],
    css: "body{font-family:system-ui}", missingInformation: []
  };
  const rendered = renderFolioEditorial({ ...snapshot, design });
  const qa = inspectRenderedPortfolio(rendered.files, design.pages.length);
  assert.equal(qa.status, "passed", JSON.stringify(qa.static.checks.filter((check) => check.status === "failed")));
});

test("preserves generated main IDs and points the skip link at the rendered landmark", async () => {
  const design = {
    title: "Ada Lovelace", description: "A portfolio of work and ideas.",
    pages: [
      { slug: "home", title: "Home", description: "Introduction", markup: '<a class="skip-link" href="#main-content">Skip to content</a><main id="main-content"><h1>Ada Lovelace</h1><p>Mathematician and writer.</p></main>' },
      { slug: "about", title: "About", description: "About Ada", markup: '<a class="skip-link" href="#main-content">Skip to content</a><main id="main-content"><h1>About Ada</h1><p>Researcher and inventor.</p></main>' }
    ],
    css: "body{font-family:system-ui}", missingInformation: []
  };
  const rendered = renderFolioEditorial({ ...snapshot, design });
  for (const filename of ["index.html", "about.html"]) {
    const html = rendered.files[filename];
    assert.match(html, /href="#main-content"/);
    assert.equal((html.match(/id="main-content"/g) ?? []).length, 1);
    assert.equal((html.match(/<main\b/g) ?? []).length, 1);
  }
  const { inspectRenderedPortfolio } = await import("../src/lib/templates/portfolio-render-qa.ts");
  const qa = inspectRenderedPortfolio(rendered.files, design.pages.length);
  assert.equal(qa.status, "passed", JSON.stringify(qa.static.checks.filter((check) => check.status === "failed")));
});

test("adds a main ID only when generated markup has no existing main ID", async () => {
  const design = {
    title: "Ada Lovelace", description: "A portfolio.",
    pages: [{ slug: "home", title: "Home", description: "Home", markup: '<main><h1>Ada Lovelace</h1><p>Mathematician and writer.</p></main>' }],
    css: "body{font-family:system-ui}", missingInformation: []
  };
  const html = renderFolioEditorial({ ...snapshot, design }).files["index.html"];
  assert.match(html, /<main id="main">/);
  assert.match(html, /href="#main"/);
  const { inspectRenderedPortfolio } = await import("../src/lib/templates/portfolio-render-qa.ts");
  assert.equal(inspectRenderedPortfolio({ "index.html": html }, 1).status, "passed");
});

test("matches the id attribute exactly and decodes HTML entities before building the skip link", async () => {
  const cases = [
    { markup: '<main data-id="hero"><h1>Ada Lovelace</h1><p>Mathematician and writer.</p></main>', href: 'href="#main"', id: 'id="main"' },
    { markup: '<main data-id="hero" id="main"><h1>Ada Lovelace</h1><p>Mathematician and writer.</p></main>', href: 'href="#main"', id: 'id="main"' },
    { markup: '<main id="work&amp;research"><h1>Ada Lovelace</h1><p>Mathematician and writer.</p></main>', href: 'href="#work%26research"', id: 'id="work&amp;research"' },
    { markup: '<main id=""><h1>Ada Lovelace</h1><p>Mathematician and writer.</p></main>', href: 'href="#main"', id: 'id="main"' }
  ];
  const { inspectRenderedPortfolio } = await import("../src/lib/templates/portfolio-render-qa.ts");
  for (const [index, item] of cases.entries()) {
    const design = {
      title: "Ada Lovelace", description: "A portfolio.",
      pages: [{ slug: "home", title: "Home", description: "Home", markup: item.markup }],
      css: "body{font-family:system-ui}", missingInformation: []
    };
    const html = renderFolioEditorial({ ...snapshot, design }).files["index.html"];
    assert.ok(html.includes(item.href), `case ${index + 1} skip link`);
    assert.ok(html.includes(item.id), `case ${index + 1} main ID`);
    assert.equal(inspectRenderedPortfolio({ "index.html": html }, 1).status, "passed", `case ${index + 1} QA`);
  }
});


test("CSS style embedding preserves comparison operators and escapes only raw-text end tags", () => {
  const responsive = "@media (width < 700px) { .layout { display: block; } }";
  assert.equal(escapeCssForStyleElement(responsive), responsive);
  assert.equal(escapeCssForStyleElement("/* </style><script> */"), "/* \\3C /style><script> */");
});
