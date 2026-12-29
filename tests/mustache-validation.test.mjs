import test from "node:test";
import assert from "node:assert/strict";
import { validateMustacheBindings } from "../src/lib/templates/mustache-validation.ts";
import { portfolioSitePageSchema } from "../src/modules/intelligence/portfolio-site-draft.ts";

test("accepts only the supported nested MorphFolio data bindings", () => {
  const markup = `<main id="main"><h1>{{profile.displayName}}</h1>
    {{#hasProjects}}{{#projects}}<article id="project-{{slug}}"><h2>{{title}}</h2><p>{{summary}}</p>
      {{#technologies}}<span>{{name}}</span>{{/technologies}}
      {{#hasDemo}}<a href="{{demoUrl}}">Demo</a>{{/hasDemo}}
      {{#hasSource}}<a href="{{sourceUrl}}">Source</a>{{/hasSource}}
      {{#hasImage}}<img src="{{imageUrl}}" alt="{{title}} preview">{{/hasImage}}
    </article>{{/projects}}{{/hasProjects}}
    {{#hasExperiences}}{{#experiences}}<p>{{role}} {{organization}} {{description}} {{location}} {{startDate}} {{endDate}} {{#isCurrent}}Current{{/isCurrent}}</p>{{/experiences}}{{/hasExperiences}}
    {{#hasEducations}}{{#educations}}<p>{{institution}} {{qualification}} {{fieldOfStudy}} {{description}} {{startDate}} {{endDate}} {{#credentialUrl}}<a href="{{credentialUrl}}">Credential</a>{{/credentialUrl}}</p>{{/educations}}{{/hasEducations}}
    {{#hasSkills}}{{#skills}}<p>{{name}} {{category}} {{proficiency}}</p>{{/skills}}{{/hasSkills}}
    {{#hasSocialLinks}}{{#socialLinks}}<a href="{{safeUrl}}">{{label}} {{platform}}</a>{{/socialLinks}}{{/hasSocialLinks}}
    {{#profile.hasContact}}<a href="{{profile.contactUrl}}">{{profile.contactEmail}}</a>{{/profile.hasContact}}
  </main>`;
  assert.deepEqual(validateMustacheBindings(markup), []);
  assert.equal(portfolioSitePageSchema.safeParse({ markup }).success, true);
});

test("rejects singular collection names and dot variables while tolerating unknown record fields", () => {
  const markup = `<main id="main"><h1>{{profile.displayName}}</h1>{{#experience}}{{role}}{{/experience}}{{#education}}{{institution}}{{/education}}{{#projects}}{{#demo}}{{demo}}{{/demo}}{{#technologies}}{{.}}{{/technologies}}{{/projects}}</main>`;
  const issues = validateMustacheBindings(markup);
  assert.ok(issues.some((issue) => issue.includes('"experience"')));
  assert.ok(issues.some((issue) => issue.includes('"education"')));
  assert.ok(issues.some((issue) => issue.includes('"."')));
  assert.equal(portfolioSitePageSchema.safeParse({ markup }).success, false);
});

test("rejects Handlebars helpers and numeric collection paths with actionable guidance", () => {
  const issues = validateMustacheBindings('<main id="main">{{#if featured}}Featured{{/if}}{{projects.0.summary}}</main>');
  assert.ok(issues.some((issue) => issue.includes("not Handlebars helpers")));
  assert.ok(issues.some((issue) => issue.includes("Only profile.* and portfolio.name use dotted variables")));
});

test("rejects malformed Mustache delimiters before rendering", () => {
  const markup = '<main id="main"><h1>{{profile.displayName}}</h1>{{#projects}<article>{{title}}</article>{{/projects}}</main>';
  assert.equal(portfolioSitePageSchema.safeParse({ markup }).success, false);
});

test("rejects unescaped Mustache output and mismatched section nesting", () => {
  assert.ok(validateMustacheBindings('<main id="main"><h1>{{{profile.displayName}}}</h1></main>').length > 0);
  assert.ok(validateMustacheBindings('<main id="main"><h1>{{#projects}}{{title}}{{/skills}}</h1></main>').length > 0);
});


test("allows redacted link availability flags with late-bound URL values", () => {
  const markup = '{{#educations}}{{#hasCredential}}{{credentialUrl}}{{/hasCredential}}{{/educations}}{{#socialLinks}}{{#hasUrl}}{{safeUrl}}{{/hasUrl}}{{/socialLinks}}';
  assert.deepEqual(validateMustacheBindings(markup), []);
});


test("blocks inherited object properties while allowing harmless unknown data fields", () => {
  assert.ok(validateMustacheBindings('{{#projects}}{{constructor}}{{/projects}}').length > 0);
  assert.ok(validateMustacheBindings('{{#projects}}{{#toString}}bad{{/toString}}{{/projects}}').length > 0);
  assert.deepEqual(validateMustacheBindings('{{#projects}}{{projectRole}}{{/projects}}'), []);
});

test("tolerates safe optional scalar sections outside record loops", () => {
  assert.deepEqual(validateMustacheBindings('<main>{{#label}}Optional label{{/label}}{{#endDate}}Until {{endDate}}{{/endDate}}</main>'), []);
  assert.deepEqual(validateMustacheBindings('<main>{{#projects}}{{#label}}{{title}}{{/label}}{{/projects}}</main>'), []);
});

test("still rejects misplaced source collections and prototype properties", () => {
  assert.ok(validateMustacheBindings('{{#projects}}{{#skills}}{{name}}{{/skills}}{{/projects}}').length > 0);
  assert.ok(validateMustacheBindings('{{#constructor}}unsafe{{/constructor}}').length > 0);
});

test("does not stringify root objects or collections as scalar variables", () => {
  for (const name of ["profile", "portfolio", "projects", "skills", "experiences", "educations", "socialLinks"]) {
    assert.ok(validateMustacheBindings(`{{${name}}}`).length > 0, name);
  }
});