import test from "node:test";
import assert from "node:assert/strict";
import { portfolioSitePageSchema } from "../src/modules/intelligence/portfolio-site-draft.ts";

const page = (markup) => ({ markup });

test("allows late-bound verified project links and image URLs", () => {
  const markup = '<main id="main"><h1>{{profile.displayName}}</h1><p>{{profile.headline}}</p>{{#projects}}<article><a href="{{demoUrl}}">{{title}}</a>{{#hasImage}}<img src="{{imageUrl}}" alt="{{title}}">{{/hasImage}}<p>{{description}}</p></article>{{/projects}}</main>';
  assert.doesNotThrow(() => portfolioSitePageSchema.parse(page(markup)));
});

test("rejects hardcoded external destinations and remote image URLs", () => {
  const markup = '<main id="main"><h1>{{profile.displayName}}</h1><p>{{profile.headline}}</p>{{#projects}}<article><a href="https://unverified.example">{{title}}</a><img src="https://unverified.example/image.png" alt="{{title}}"><p>{{description}}</p></article>{{/projects}}</main>';
  assert.throws(() => portfolioSitePageSchema.parse(page(markup)));
});
