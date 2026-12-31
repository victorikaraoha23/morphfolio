import test from "node:test";
import assert from "node:assert/strict";
import { inspectRenderedPortfolio } from "../src/lib/templates/portfolio-render-qa.ts";

const validHome = `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="A portfolio"><title>Portfolio</title></head><body><main id="main"><img src="portrait.webp" alt="Portrait"><a href="projects.html">Projects</a><a href="#main">Top</a></main></body></html>`;
const validProjects = `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="Projects"><title>Projects</title></head><body><main id="work"><h1>Work</h1><a href="index.html">Home</a></main></body></html>`;

test("passes static render QA for complete pages and valid internal navigation", () => {
  const result = inspectRenderedPortfolio({ "index.html": validHome, "projects.html": validProjects }, 2);
  assert.equal(result.status, "passed");
  assert.equal(result.static.status, "passed");
  assert.equal(result.browser.status, "not_run");
  assert.ok(result.static.checks.every((check) => check.status === "passed"));
});

test("fails when required document structure or internal links are missing", () => {
  const result = inspectRenderedPortfolio({
    "index.html": validHome.replace("projects.html", "missing.html").replace('alt="Portrait"', ""),
    "projects.html": "<html><head><title></title></head><body>Broken</body></html>"
  }, 2);
  assert.equal(result.status, "failed");
  assert.ok(result.static.checks.some((check) => check.name.endsWith("images_have_alt") && check.status === "failed"));
  assert.ok(result.static.checks.some((check) => check.name.endsWith("internal_links") && check.status === "failed"));
  assert.ok(result.static.checks.some((check) => check.name.endsWith("main_landmark") && check.status === "failed"));
});

test("fails page-count mismatches rather than silently accepting incomplete output", () => {
  const result = inspectRenderedPortfolio({ "index.html": validHome }, 2);
  assert.equal(result.status, "failed");
  assert.equal(result.static.checks[0].name, "page_count");
});

test("rejects placeholder links and broken same-page or cross-page fragments", () => {
  const home = validHome
    .replace('href="projects.html"', 'href="#"')
    .replace('href="#main"', 'href="#missing-section"');
  const result = inspectRenderedPortfolio({ "index.html": home, "projects.html": validProjects }, 2);
  const linkCheck = result.static.checks.find((check) => check.name === "page:index.html:internal_links");
  assert.equal(linkCheck?.status, "failed");
  assert.match(linkCheck?.detail ?? "", /#/);
});

test("rejects links without an accessible name", () => {
  const home = validHome.replace('<a href="projects.html">Projects</a>', '<a href="projects.html"><span></span></a>');
  const result = inspectRenderedPortfolio({ "index.html": home, "projects.html": validProjects }, 2);
  const nameCheck = result.static.checks.find((check) => check.name === "page:index.html:named_links");
  assert.equal(nameCheck?.status, "failed");
});

test("accepts accessible icon links and valid fragment destinations on another page", () => {
  const home = validHome.replace('<a href="projects.html">Projects</a>', '<a href="projects.html#work" aria-label="View projects"><svg></svg></a>');
  const result = inspectRenderedPortfolio({ "index.html": home, "projects.html": validProjects }, 2);
  assert.equal(result.static.checks.find((check) => check.name === "page:index.html:internal_links")?.status, "passed");
  assert.equal(result.static.checks.find((check) => check.name === "page:index.html:named_links")?.status, "passed");
});

test("accepts root-relative and dot-relative internal pages with query strings and fragments", () => {
  const home = validHome
    .replace('href="projects.html"', 'href="/projects.html?view=grid#work"')
    .replace('href="#main"', 'href="./index.html?source=nav#main"');
  const result = inspectRenderedPortfolio({ "index.html": home, "projects.html": validProjects }, 2);
  assert.equal(result.static.checks.find((check) => check.name === "page:index.html:internal_links")?.status, "passed");
});

test("rejects traversal paths even when the destination filename exists", () => {
  const home = validHome.replace('href="projects.html"', 'href="../projects.html"');
  const result = inspectRenderedPortfolio({ "index.html": home, "projects.html": validProjects }, 2);
  assert.equal(result.static.checks.find((check) => check.name === "page:index.html:internal_links")?.status, "failed");
});

test("decodes HTML entities in IDs when validating encoded fragment links", () => {
  const home = validHome
    .replace('id="main"', 'id="work&amp;research"')
    .replace('href="#main"', 'href="#work%26research"');
  const result = inspectRenderedPortfolio({ "index.html": home, "projects.html": validProjects }, 2);
  assert.equal(result.static.checks.find((check) => check.name === "page:index.html:internal_links")?.status, "passed");
});


test("decodes HTML entities in href attributes as well as IDs", () => {
  const home = validHome
    .replace('id="main"', 'id="work&amp;research"')
    .replace('href="#main"', 'href="#work&amp;research"');
  const result = inspectRenderedPortfolio({ "index.html": home, "projects.html": validProjects }, 2);
  assert.equal(result.static.checks.find((check) => check.name === "page:index.html:internal_links")?.status, "passed");
});


test("treats a root-relative slash as the home page from secondary pages", () => {
  const projects = validProjects.replace('href="index.html"', 'href="/"');
  const result = inspectRenderedPortfolio({ "index.html": validHome, "projects.html": projects }, 2);
  assert.equal(result.static.checks.find((check) => check.name === "page:projects.html:internal_links")?.status, "passed");
});
