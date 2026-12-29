import test from "node:test";
import assert from "node:assert/strict";
import { portfolioSiteDesignSchema, portfolioSitePageSchema, toPortfolioSiteDesignPage } from "../src/modules/intelligence/portfolio-site-draft.ts";
import { normalizeGeneratedPortfolioMarkup } from "../src/lib/templates/mustache-validation.ts";

const page = (markup) => ({ markup });

test("projects generated pages onto the strict persisted design contract", () => {
  const generatedPage = {
    slug: "home",
    title: "Home",
    description: "A portfolio home page",
    designBrief: "Planning-only art direction that must not reach persistence.",
    markup: `<main>${"<section><h2>Work</h2><p>Verified content.</p></section>".repeat(3)}</main>`
  };
  const normalizedPage = toPortfolioSiteDesignPage(generatedPage);

  assert.deepEqual(Object.keys(normalizedPage), ["slug", "title", "description", "markup"]);
  assert.doesNotThrow(() => portfolioSiteDesignSchema.parse({
    title: "Portfolio",
    description: "A complete portfolio",
    pages: [normalizedPage],
    css: "body { display: block; }",
    missingInformation: []
  }));
});

test("allows late-bound verified project links and image URLs", () => {
  const markup = '<main id="main"><h1>{{profile.displayName}}</h1><p>{{profile.headline}}</p>{{#projects}}<article><a href="{{demoUrl}}">{{title}}</a>{{#hasImage}}<img src="{{imageUrl}}" alt="{{title}}">{{/hasImage}}<p>{{description}}</p></article>{{/projects}}</main>';
  assert.doesNotThrow(() => portfolioSitePageSchema.parse(page(markup)));
});

test("keeps external link validation strict without making image URLs an authoring blocker", () => {
  const markup = '<main id="main"><h1>{{profile.displayName}}</h1><p>{{profile.headline}}</p>{{#projects}}<article><a href="https://unverified.example">{{title}}</a><img src="https://unverified.example/image.png" alt="{{title}}"><p>{{description}}</p></article>{{/projects}}</main>';
  assert.throws(() => portfolioSitePageSchema.parse(page(markup)), /External links must use verified source-data bindings/);
  const imageOnly = markup.replace('<a href="https://unverified.example">{{title}}</a>', '{{title}}');
  assert.doesNotThrow(() => portfolioSitePageSchema.parse(page(imageOnly)));
});test("allows optional scalar Mustache sections for known collection fields", () => {
  const markup = '<main id="main"><h1>{{profile.displayName}}</h1>{{#experiences}}<article><h2>{{role}}</h2>{{#endDate}}<time>{{endDate}}</time>{{/endDate}}</article>{{/experiences}}{{#socialLinks}}<a href="{{safeUrl}}">{{#label}}{{label}}{{/label}}</a>{{/socialLinks}}</main>';
  assert.doesNotThrow(() => portfolioSitePageSchema.parse(page(markup)));
});

test("tolerates unknown simple fields inside known record collections", () => {
  const markup = '<main id="main"><h1>{{profile.displayName}}</h1>{{#experiences}}<article>{{company}}{{#inventedField}}Optional{{/inventedField}}</article>{{/experiences}}</main>';
  assert.doesNotThrow(() => portfolioSitePageSchema.parse(page(markup)));
});

test("rejects unknown dotted profile sections as well as unknown collection fields", () => {
  const markup = '<main id="main"><h1>{{profile.displayName}}</h1>{{#profile.inventedField}}Not allowed{{/profile.inventedField}}</main>';
  assert.throws(() => portfolioSitePageSchema.parse(page(markup)));
});

test("normalizes common model aliases and removes unverified destinations before validation", () => {
  const raw = '<main id="main"><h1>{{profile.displayName}}</h1><p style="color:red" onclick="alert(1)">Intro</p>{{#projects}}<article><h2>{{title}}</h2>{{#technologies}}<span>{{.}}</span>{{/technologies}}<a href="https://invented.example">Live demo</a><img src="https://invented.example/photo.png" alt="Invented image" srcset="https://invented.example/large.png 2x"><svg><use href="https://invented.example/icon.svg#mark"></use></svg></article>{{/projects}}{{#skills}}<span>{{label}}</span>{{/skills}}{{#experience}}<article>{{company}}</article>{{/experience}}{{#education}}<article>{{degree}}</article>{{/education}}{{#socialLinks}}<a href="{{url}}">{{platform}}</a>{{/socialLinks}}</main>';
  const normalized = normalizeGeneratedPortfolioMarkup(raw);
  assert.match(normalized, /{{#experiences}}/);
  assert.match(normalized, /{{organization}}/);
  assert.match(normalized, /{{#educations}}/);
  assert.match(normalized, /{{qualification}}/);
  assert.match(normalized, /{{name}}/);
  assert.match(normalized, /href="{{safeUrl}}"/);
  assert.doesNotMatch(normalized, /style=|onclick=|https:\/\/invented\.example|srcset=|href="https:\/\/invented|{{\.}}|{{label}}|{{company}}|{{degree}}|{{url}}/);
  assert.equal(portfolioSitePageSchema.safeParse({ markup: normalized }).success, true);
});

test("preserves project content when the model invents an unsupported featured wrapper", () => {
  const raw = '<main id="main"><h1>{{profile.displayName}}</h1>{{#projects}}{{#featured}}<article><h2>{{title}}</h2><p>{{summary}}</p></article>{{/featured}}{{/projects}}</main>';
  const normalized = normalizeGeneratedPortfolioMarkup(raw);
  assert.doesNotMatch(normalized, /featured/);
  assert.ok(normalized.indexOf("{{#projects}}") < normalized.indexOf("<article>"));
  assert.match(normalized, /{{title}}/);
  assert.match(normalized, /{{summary}}/);
  assert.doesNotThrow(() => portfolioSitePageSchema.parse(page(normalized)));
});

test("repairs nested optional project sections closed out of order without losing bindings", () => {
  const raw = '<main id="main"><h1>{{profile.displayName}}</h1>{{#projects}}<article>{{#hasSource}}<a href="{{sourceUrl}}">Source</a>{{/projects}}{{/hasSource}}</article>';
  const normalized = normalizeGeneratedPortfolioMarkup(raw);
  assert.ok(normalized.indexOf("{{#projects}}") < normalized.indexOf("{{#hasSource}}"));
  assert.ok(normalized.indexOf("{{#hasSource}}") < normalized.indexOf("{{sourceUrl}}"));
  assert.ok(normalized.indexOf("{{sourceUrl}}") < normalized.indexOf("{{/hasSource}}"));
  assert.ok(normalized.indexOf("{{/hasSource}}") < normalized.indexOf("{{/projects}}"));
  assert.doesNotThrow(() => portfolioSitePageSchema.parse(page(normalized)));
});

test("does not hide unmatched or unknown Mustache closing tags", () => {
  const raw = '<main id="main"><h1>{{profile.displayName}}</h1>{{/invented}}</main>';
  const normalized = normalizeGeneratedPortfolioMarkup(raw);
  assert.throws(() => portfolioSitePageSchema.parse(page(normalized)));
});

test("repairs category equality helpers into safe native Mustache flags", () => {
  const raw = '<main id="main"><h1>{{profile.displayName}}</h1>{{#skills}}<span>{{name}}</span>{{#ifEquals category "Languages"}}<b>Language</b>{{/ifEquals}}{{/skills}}</main>';
  const normalized = normalizeGeneratedPortfolioMarkup(raw);
  assert.match(normalized, /{{#categoryLanguages}}/);
  assert.match(normalized, /{{\/categoryLanguages}}/);
  assert.doesNotMatch(normalized, /ifEquals|categoryInvalid/);
  assert.doesNotThrow(() => portfolioSitePageSchema.parse(page(normalized)));
});

test("removes unsupported embedded markup while preserving safe visible content", () => {
  const raw = '<main id="main"><h1>{{profile.displayName}}</h1><style>.x{color:red}</style><script>alert(1)</script><form><input name="x"><button type="button">Contact</button></form><iframe src="https://bad.example"></iframe><p>Safe content remains here.</p></main>';
  const normalized = normalizeGeneratedPortfolioMarkup(raw);
  assert.doesNotMatch(normalized, /<style|<script|<form|<input|<button|<iframe/);
  assert.match(normalized, /<span>Contact<\/span>/);
  assert.match(normalized, /Safe content remains here/);
  assert.doesNotThrow(() => portfolioSitePageSchema.parse(page(normalized)));
});
