import Mustache from "mustache";
import sanitizeHtml from "sanitize-html";
import postcss from "postcss";
import type { PortfolioSnapshot } from "./types";
import { validateMustacheBindings } from "./mustache-validation.ts";

const HTML_TAGS = [
  "a", "abbr", "address", "article", "aside", "b", "blockquote", "br", "caption", "code", "dd", "del", "details", "div", "dl", "dt", "em", "figcaption", "figure", "footer", "h1", "h2", "h3", "h4", "h5", "h6", "header", "hr", "i", "img", "ins", "kbd", "li", "main", "mark", "nav", "ol", "p", "picture", "pre", "s", "section", "small", "source", "span", "strong", "sub", "summary", "sup", "table", "tbody", "td", "th", "thead", "time", "tr", "u", "ul",
  "svg", "g", "path", "circle", "ellipse", "line", "polyline", "polygon", "rect", "defs", "lineargradient", "radialgradient", "stop", "clippath", "mask", "title", "desc", "text", "tspan", "use"
];
const GLOBAL_ATTRIBUTES = ["class", "id", "title", "role", "tabindex", "aria-*", "data-*"];
const SVG_ATTRIBUTES = ["xmlns", "viewBox", "width", "height", "fill", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin", "d", "cx", "cy", "r", "rx", "ry", "x", "y", "x1", "x2", "y1", "y2", "points", "offset", "stop-color", "stop-opacity", "clip-path", "mask", "transform", "opacity", "preserveAspectRatio"];

function createHtmlOptions(snapshot: PortfolioSnapshot, generatedPageSlugs: string[] = []): sanitizeHtml.IOptions {
  const allowedLinks = new Set<string>([
    ...(snapshot.projects.flatMap((item) => [safeUrl(item.demoUrl), safeUrl(item.sourceUrl)])),
    ...snapshot.socialLinks.map((item) => safeUrl(item.url)),
    ...snapshot.educations.map((item) => safeUrl(item.credentialUrl)),
    ...(snapshot.profile?.contactEmail ? [`mailto:${snapshot.profile.contactEmail}`] : [])
  ].filter((value): value is string => Boolean(value)));
  const allowedImages = new Set<string>([
    safeUrl(snapshot.profile?.avatarUrl),
    ...snapshot.projects.map((item) => safeUrl(item.imageUrl))
  ].filter((value): value is string => Boolean(value)));
  const pagePaths = [
    ...snapshot.pages.map((page) => page.slug === "home" ? "index.html" : `${page.slug}.html`),
    ...generatedPageSlugs.map((slug) => slug === "home" ? "index.html" : `${slug}.html`),
    "index.html"
  ];
  const allowedPagePaths = new Set(pagePaths.flatMap((path) => [path, `./${path}`]));
  return {
    allowedTags: HTML_TAGS,
    allowedAttributes: {
      "*": GLOBAL_ATTRIBUTES,
      a: ["href", "target", "rel", "download"],
      img: ["src", "alt", "width", "height", "loading", "decoding"],
      source: ["src", "type", "media"],
      time: ["datetime"],
      svg: SVG_ATTRIBUTES,
      g: SVG_ATTRIBUTES,
      path: SVG_ATTRIBUTES,
      circle: SVG_ATTRIBUTES,
      ellipse: SVG_ATTRIBUTES,
      line: SVG_ATTRIBUTES,
      polyline: SVG_ATTRIBUTES,
      polygon: SVG_ATTRIBUTES,
      rect: SVG_ATTRIBUTES,
      lineargradient: ["id", "x1", "x2", "y1", "y2", "gradientunits"],
      radialgradient: ["id", "cx", "cy", "r"],
      stop: ["offset", "stop-color", "stop-opacity"],
      clippath: ["id"],
      mask: ["id"],
      use: ["href", "x", "y", "width", "height"]
    },
    allowedSchemes: ["http", "https", "mailto"],
    allowProtocolRelative: false,
    enforceHtmlBoundary: true,
    transformTags: {
      a: (_tagName, attribs) => {
        const href = attribs.href || "";
        const allowed = href.startsWith("#") || allowedLinks.has(href) || allowedPagePaths.has(href);
        const withoutHref = { ...attribs };
        delete withoutHref.href;
        return { tagName: "a", attribs: { ...(allowed ? attribs : withoutHref), ...(attribs.target === "_blank" ? { rel: "noopener noreferrer" } : {}) } };
      },
      img: (_tagName, attribs) => {
        const { src, ...withoutSrc } = attribs;
        return { tagName: "img", attribs: allowedImages.has(src || "") ? attribs : withoutSrc };
      },
      source: (_tagName, attribs) => {
        const { src, ...withoutSrc } = attribs;
        return { tagName: "source", attribs: allowedImages.has(src || "") ? attribs : withoutSrc };
      },
      use: (_tagName, attribs) => {
        const { href, ...withoutHref } = attribs;
        return { tagName: "use", attribs: /^#[A-Za-z0-9_.:-]+$/.test(href || "") ? attribs : withoutHref };
      }
    }
  };
}

const CSS_PROPERTIES = new Set((`accent-color align-content align-items align-self all animation animation-delay animation-direction animation-duration animation-fill-mode animation-iteration-count animation-name animation-play-state animation-timing-function appearance aspect-ratio backdrop-filter backface-visibility background background-attachment background-clip background-color background-image background-position background-repeat background-size block-size border border-block border-block-color border-block-end border-block-start border-bottom border-bottom-color border-bottom-left-radius border-bottom-right-radius border-color border-left border-radius border-right border-style border-top border-top-color border-width bottom box-shadow box-sizing color column-gap columns contain container container-name container-type content cursor direction display fill filter flex flex-basis flex-direction flex-flow flex-grow flex-shrink flex-wrap float font font-family font-feature-settings font-kerning font-size font-style font-variant font-weight gap grid grid-area grid-auto-columns grid-auto-flow grid-auto-rows grid-column grid-column-end grid-column-gap grid-column-start grid-row grid-row-end grid-row-gap grid-row-start grid-template grid-template-areas grid-template-columns grid-template-rows height hyphens inset inset-block inset-inline isolation justify-content justify-items justify-self left letter-spacing line-break line-height list-style margin margin-block margin-bottom margin-inline margin-left margin-right margin-top max-height max-width min-height min-width object-fit object-position opacity order outline outline-color outline-offset outline-style outline-width overflow overflow-wrap overflow-x overflow-y padding padding-block padding-bottom padding-inline padding-left padding-right padding-top perspective place-content place-items pointer-events position right rotate row-gap scale scroll-behavior scroll-margin scroll-padding shape-outside tab-size text-align text-wrap text-decoration text-decoration-color text-decoration-line text-decoration-thickness text-underline-offset text-indent text-overflow text-shadow text-transform top transform transform-origin transform-style transition transition-delay transition-duration transition-property transition-timing-function translate user-select mask mask-image clip-path background-blend-mode mix-blend-mode vertical-align visibility white-space width word-break word-spacing writing-mode z-index`).split(/\s+/));

function sanitizeCss(input: string): string {
  let root: postcss.Root;
  try { root = postcss.parse(input, { from: undefined }); } catch { return ""; }
  root.walkAtRules((rule) => {
    const name = rule.name.toLowerCase();
    if (!["media", "supports", "container", "keyframes", "-webkit-keyframes"].includes(name) || /(?:url\s*\(|image-set\s*\(|expression\s*\(|javascript\s*:)/i.test(rule.params)) rule.remove();
  });
  root.walkDecls((decl) => {
    const property = decl.prop.toLowerCase();
    const value = decl.value;
    if (!(CSS_PROPERTIES.has(property) || property.startsWith("--")) || /(?:javascript\s*:|expression\s*\(|url\s*\(|-moz-binding|behavior\s*:)/i.test(value) || /[<>]/.test(value)) {
      decl.remove();
      return;
    }
    if (property === "position" && !["static", "relative", "absolute", "fixed", "sticky"].includes(value.trim())) decl.remove();
  });
  root.walkRules((rule) => {
    if (!rule.selector || rule.selector.length > 1200 || /</.test(rule.selector) || /(?:javascript|expression|url\s*\()/i.test(rule.selector)) rule.remove();
  });
  return root.toString();
}

function safeUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const parsed = new URL(value);
    return ["https:", "http:"].includes(parsed.protocol) ? parsed.toString() : null;
  } catch { return null; }
}

function buildMustacheView(snapshot: PortfolioSnapshot) {
  return {
    profile: snapshot.profile ? {
      ...snapshot.profile,
      avatarUrl: safeUrl(snapshot.profile.avatarUrl),
      contactUrl: snapshot.profile.contactEmail ? `mailto:${snapshot.profile.contactEmail}` : "",
      hasAvatar: Boolean(safeUrl(snapshot.profile.avatarUrl)),
      hasContact: Boolean(snapshot.profile.contactEmail)
    } : {},
    portfolio: snapshot.portfolio,
    projects: snapshot.projects.map((item) => ({
      ...item,
      imageUrl: safeUrl(item.imageUrl), demoUrl: safeUrl(item.demoUrl), sourceUrl: safeUrl(item.sourceUrl),
      hasImage: Boolean(safeUrl(item.imageUrl)), hasDemo: Boolean(safeUrl(item.demoUrl)), hasSource: Boolean(safeUrl(item.sourceUrl)),
      technologies: item.technologies.map((name) => ({ name }))
    })),
    experiences: snapshot.experiences,
    educations: snapshot.educations.map((item) => ({ ...item, credentialUrl: safeUrl(item.credentialUrl), hasCredential: Boolean(safeUrl(item.credentialUrl)) })),
    skills: snapshot.skills,
    socialLinks: snapshot.socialLinks.map((item) => ({ ...item, label: item.label || item.platform, safeUrl: safeUrl(item.url), hasUrl: Boolean(safeUrl(item.url)) })).filter((item) => item.safeUrl),
    hasProjects: snapshot.projects.length > 0,
    hasSkills: snapshot.skills.length > 0,
    hasExperiences: snapshot.experiences.length > 0,
    hasEducations: snapshot.educations.length > 0,
    hasSocialLinks: snapshot.socialLinks.length > 0
  };
}

function hasLoop(markup: string, name: string, field: string) {
  const matches = markup.matchAll(new RegExp(`{{#${name}}}([\\s\\S]*?){{\\/${name}}}`, "g"));
  return [...matches].some((match) => match[1].includes(`{{${field}}}`) || match[1].includes(`{{#${field}}}`));
}

function ensureContentCoverage(markup: string, snapshot: PortfolioSnapshot): string {
  const fallbacks: string[] = [];
  const requiredProfileFields = [
    "displayName",
    ...(snapshot.profile?.headline ? ["headline"] : []),
    ...(snapshot.profile?.biography ? ["biography"] : []),
    ...(snapshot.profile?.location ? ["location"] : []),
    ...(snapshot.profile?.availability ? ["availability"] : []),
    ...(snapshot.profile?.contactEmail ? ["contactEmail"] : []),
    ...(snapshot.profile?.avatarUrl ? ["avatarUrl"] : [])
  ];
  if (snapshot.profile) {
    const profileValues: Record<string, string | null> = {
      displayName: snapshot.profile.displayName,
      headline: snapshot.profile.headline,
      biography: snapshot.profile.biography,
      location: snapshot.profile.location,
      availability: snapshot.profile.availability,
      contactEmail: snapshot.profile.contactEmail,
      avatarUrl: snapshot.profile.avatarUrl
    };
    const containsLiteralValue = (value: string | null) => {
      if (!value?.trim()) return false;
      const escaped = value
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
      return markup.includes(value) || markup.includes(escaped);
    };
    const missingProfileFields = requiredProfileFields.filter((field) =>
      !markup.includes("{{profile." + field + "}}") && !containsLiteralValue(profileValues[field] ?? null)
    );
    const profileFallbacks: Record<string, string> = {
      displayName: "<h2>{{profile.displayName}}</h2>",
      headline: "<p>{{profile.headline}}</p>",
      biography: "<p>{{profile.biography}}</p>",
      location: "<p>{{profile.location}}</p>",
      availability: "<p>{{profile.availability}}</p>",
      contactEmail: "{{#profile.hasContact}}<a href=\"{{profile.contactUrl}}\">{{profile.contactEmail}}</a>{{/profile.hasContact}}",
      avatarUrl: "{{#profile.hasAvatar}}<img src=\"{{profile.avatarUrl}}\" alt=\"Portrait of {{profile.displayName}}\">{{/profile.hasAvatar}}"
    };
    if (missingProfileFields.length) {
      fallbacks.push('<section class="mf-complete-profile">' + missingProfileFields.map((field) => profileFallbacks[field]).join("") + "</section>");
    }
  }
  const projectsCovered = hasLoop(markup, "projects", "title") && hasLoop(markup, "projects", "technologies") && hasLoop(markup, "projects", "status") && (hasLoop(markup, "projects", "summary") || hasLoop(markup, "projects", "description")) && (!snapshot.projects.some((item) => item.category) || hasLoop(markup, "projects", "category")) && (!snapshot.projects.some((item) => item.imageUrl) || hasLoop(markup, "projects", "imageUrl")) && (!snapshot.projects.some((item) => item.demoUrl) || hasLoop(markup, "projects", "demoUrl")) && (!snapshot.projects.some((item) => item.sourceUrl) || hasLoop(markup, "projects", "sourceUrl"));
  if (snapshot.projects.length && !projectsCovered) {
    fallbacks.push(`<section class="mf-complete-projects"><h2>Projects</h2>{{#projects}}<article>{{#hasImage}}<img src="{{imageUrl}}" alt="">{{/hasImage}}<h3>{{title}}</h3><p>{{summary}}</p><p>{{description}}</p><p>{{category}} · {{status}}</p><ul>{{#technologies}}<li>{{name}}</li>{{/technologies}}</ul>{{#hasDemo}}<a href="{{demoUrl}}">Live project</a>{{/hasDemo}}{{#hasSource}}<a href="{{sourceUrl}}">Source code</a>{{/hasSource}}</article>{{/projects}}</section>`);
  }
  if (snapshot.skills.length && (!hasLoop(markup, "skills", "name") || !hasLoop(markup, "skills", "category") || !hasLoop(markup, "skills", "proficiency"))) {
    fallbacks.push(`<section class="mf-complete-skills"><h2>Skills</h2><ul>{{#skills}}<li>{{name}} — {{category}} · {{proficiency}}</li>{{/skills}}</ul></section>`);
  }
  const experienceFields = ["role", "organization", "description", "location", "startDate", "endDate"]
    .filter((field) => snapshot.experiences.some((item) => Boolean(item[field as keyof typeof item])));
  if (snapshot.experiences.length && experienceFields.some((field) => !hasLoop(markup, "experiences", field))) {
    fallbacks.push(`<section class="mf-complete-experience"><h2>Experience</h2>{{#experiences}}<article><h3>{{role}} · {{organization}}</h3><p>{{description}}</p><p>{{location}}</p><p>{{startDate}} — {{endDate}}</p>{{#isCurrent}}<p>Current role</p>{{/isCurrent}}</article>{{/experiences}}</section>`);
  }
  const educationFields = ["qualification", "institution", "fieldOfStudy", "description", "startDate", "endDate", "credentialUrl"]
    .filter((field) => snapshot.educations.some((item) => Boolean(item[field as keyof typeof item])));
  if (snapshot.educations.length && educationFields.some((field) => !hasLoop(markup, "educations", field))) {
    fallbacks.push(`<section class="mf-complete-education"><h2>Education</h2>{{#educations}}<article><h3>{{qualification}}</h3><p>{{institution}} · {{fieldOfStudy}}</p><p>{{description}}</p><p>{{startDate}} — {{endDate}}</p>{{#credentialUrl}}<a href="{{credentialUrl}}">View credential</a>{{/credentialUrl}}</article>{{/educations}}</section>`);
  }
  if (snapshot.socialLinks.length && !hasLoop(markup, "socialLinks", "safeUrl")) {
    fallbacks.push(`<section class="mf-complete-socials"><h2>Elsewhere</h2>{{#socialLinks}}<a href="{{safeUrl}}">{{label}}</a>{{/socialLinks}}</section>`);
  }
  return fallbacks.length ? `${markup}\n<section class="mf-source-completeness">${fallbacks.join("\n")}</section>` : markup;
}

export function renderAiAuthoredMarkup(snapshot: PortfolioSnapshot, markup: string, generatedPageSlugs: string[] = []): string {
  const withMainLandmark = /<main\b[^>]*\bid=["']main["']/i.test(markup)
    ? markup
    : /<main\b/i.test(markup)
      ? markup.replace(/<main\b/i, '<main id="main"')
      : `<main id="main">${markup}</main>`;
  const rendered = Mustache.render(withMainLandmark, buildMustacheView(snapshot));
  return sanitizeHtml(rendered, createHtmlOptions(snapshot, generatedPageSlugs));
}

export function renderAiAuthoredCss(css: string): string {
  return sanitizeCss(css);
}

export type AiAuthoredDesignDiagnosticOptions = {
  classNames?: string[];
};

/** Inspect generated source without executing it. Rendering still sanitizes independently. */
export function inspectAiAuthoredDesign(
  design: { pages: Array<{ slug: string; markup: string }>; css: string },
  options: AiAuthoredDesignDiagnosticOptions = {}
): string[] {
  const issues: string[] = [];
  const pageSlugs = new Set(design.pages.map((page) => page.slug));
  const pageIds = new Map<string, Set<string>>();
  const combinedMarkup = design.pages.map((page) => page.markup).join("\n");

  for (const page of design.pages) {
    if (/<\s*(?:style|script|iframe|object|embed|form|input|button|link|meta|base)\b/i.test(page.markup)) {
      issues.push(`${page.slug}: remove executable or unsupported interactive HTML; use CSS and native links/details instead.`);
    }
    if (/\sstyle\s*=/i.test(page.markup) || /\son[a-z]+\s*=/i.test(page.markup) || /javascript\s*:/i.test(page.markup)) {
      issues.push(`${page.slug}: remove inline event handlers and javascript: URLs.`);
    }
    const ids = new Set<string>();
    for (const match of page.markup.matchAll(/\bid=["']([^"']+)["']/gi)) {
      const id = match[1];
      if (ids.has(id)) issues.push(`${page.slug}: duplicate id "${id}"; IDs must be unique within a page.`);
      const idWithoutBindings = id.replace(/\{\{[^}]+\}\}/g, "slug");
      if (!/^[A-Za-z][A-Za-z0-9_.:-]*$/.test(idWithoutBindings) || (id.includes("{{") && !/\{\{slug\}\}/.test(id))) {
        issues.push(`${page.slug}: id "${id}" is invalid; use a stable slug or a simple static id, never display text.`);
      }
      ids.add(id);
    }
    pageIds.set(page.slug, ids);
    for (const image of page.markup.matchAll(/<img\b([^>]*)>/gi)) {
      if (!/\balt\s*=/i.test(image[1])) issues.push(`${page.slug}: every image needs an alt attribute (use alt="" for decorative images).`);
    }
    for (const reference of page.markup.matchAll(/\baria-labelledby=["']([^"']+)["']/gi)) {
      for (const id of reference[1].split(/\s+/)) {
        if (id && !ids.has(id)) issues.push(`${page.slug}: aria-labelledby references missing id "${id}".`);
      }
    }
    for (const link of page.markup.matchAll(/<a\b[^>]*\bhref=["']([^"']+)["'][^>]*>/gi)) {
      const href = link[1];
      const local = href.match(/^(?:\.\/)?([a-z0-9-]+\.html)(?:#([A-Za-z0-9_.:-]+))?$/i);
      if (!local) continue;
      const targetSlug = local[1].toLowerCase() === "index.html" ? "home" : local[1].replace(/\.html$/i, "");
      if (!pageSlugs.has(targetSlug)) issues.push(`${page.slug}: link "${href}" points to a page that is not in the generated site.`);
    }
  }

  for (const page of design.pages) {
    for (const match of page.markup.matchAll(/\bhref=["']#([A-Za-z0-9_.:-]+)["']/gi)) {
      if (!pageIds.get(page.slug)?.has(match[1])) issues.push(`${page.slug}: in-page link "#${match[1]}" has no matching element id.`);
    }
  }

  for (const className of options.classNames ?? []) {
    if (!new RegExp(`(?:^|[\\s"'])${className}(?:$|[\\s"'])`).test(combinedMarkup)) {
      issues.push(`The planned class "${className}" is not used in any page.`);
    }
    if (!new RegExp(`\\.${className}(?=[\\s.#:[,>+~]|$)`).test(design.css)) {
      issues.push(`The planned class "${className}" has no CSS rule.`);
    }
  }

  try {
    const root = postcss.parse(design.css, { from: undefined });
    let hasResponsiveRule = false;
    let hasReducedMotionRule = false;
    let hasNavigationListReset = false;
    let hasNavigationListLayout = false;
    const navigationUsesList = design.pages.some((page) => /<nav\b[^>]*>[\s\S]*?<ul\b/i.test(page.markup));
    const styledHeadingSelectors = new Set<string>();
    root.walkAtRules((rule) => {
      const name = rule.name.toLowerCase();
      if (!["media", "supports", "container", "keyframes", "-webkit-keyframes"].includes(name)) {
        issues.push(`Stylesheet contains unsupported @${name} rules.`);
      }
      if (name === "media") {
        if (/prefers-reduced-motion\s*:\s*reduce/i.test(rule.params)) hasReducedMotionRule = true;
        else if (/(?:min|max)-width|orientation/i.test(rule.params)) hasResponsiveRule = true;
      }
      if (/(?:url\s*\(|image-set\s*\(|expression\s*\(|javascript\s*:)/i.test(rule.params)) {
        issues.push(`Stylesheet @${name} contains a forbidden external or executable reference.`);
      }
    });
    root.walkRules((rule) => {
      const selector = rule.selector;
      const declarations = new Map((rule.nodes ?? []).filter((node) => node.type === "decl").map((node) => [node.prop.toLowerCase(), node.value.toLowerCase()]));
      if (/(?:^|[,\s>])ul(?:$|[.#:\s>])/.test(selector) && declarations.get("list-style")?.includes("none")) hasNavigationListReset = true;
      if (/(?:nav|\.site-nav|\.nav-list)\s+(?:[^,{]*\s)?ul/.test(selector) && declarations.get("display") === "flex") hasNavigationListLayout = true;
      const hasHeadingTarget = /(?:^|[\s,>])h1(?:$|[\s.#:[,>+~])/.test(selector)
        || design.pages.some((page) => {
          const heading = page.markup.match(/<h1\b[^>]*class=["']([^"']+)["']/i);
          return heading?.[1].split(/\s+/).some((className) => new RegExp(`(?:^|[\\s,>])\\.${className}(?:$|[\\s.#:[,>+~])`).test(selector)) ?? false;
        });
      if (hasHeadingTarget && rule.nodes?.some((node) => node.type === "decl" && node.prop.toLowerCase() === "font-size")) {
        styledHeadingSelectors.add(selector);
      }
    });
    root.walkDecls((decl) => {
      const property = decl.prop.toLowerCase();
      if (!(CSS_PROPERTIES.has(property) || property.startsWith("--")) || /(?:javascript\s*:|expression\s*\(|url\s*\(|-moz-binding|behavior\s*:)/i.test(decl.value)) {
        issues.push(`Stylesheet declaration "${decl.prop}" uses an unsupported property or value.`);
      }
    });
    if (navigationUsesList && (!hasNavigationListReset || !hasNavigationListLayout)) issues.push("Reset navigation list markers and lay navigation items out horizontally; do not leave browser-default bullets.");
    if (!hasResponsiveRule) issues.push("Add at least one responsive width/orientation @media rule for tablet and mobile layouts.");
    if (!hasReducedMotionRule) issues.push("Add a @media (prefers-reduced-motion: reduce) rule to disable or simplify motion.");
    if (!styledHeadingSelectors.size) issues.push("Add an explicit font-size rule for the page's primary h1 heading.");
  } catch {
    issues.push("The stylesheet has invalid CSS syntax; return one complete valid stylesheet.");
  }

  return [...new Set(issues)].slice(0, 24);
}

export function validateAiAuthoredDocument(pages: Array<{ markup: string }>, css: string): void {
  try {
    for (const page of pages) {
      Mustache.parse(page.markup);
      const bindingIssues = validateMustacheBindings(page.markup);
      if (bindingIssues.length) throw new Error(bindingIssues[0]);
    }
  } catch {
    throw new TypeError("The generated website contains an invalid data template.");
  }
  if (!sanitizeCss(css).trim()) {
    throw new TypeError("The generated website stylesheet did not contain safe, usable CSS.");
  }
}

export function renderAiAuthoredDocument(snapshot: PortfolioSnapshot, design: { pages: Array<{ slug: string; title: string; description: string; markup: string }>; css: string }) {
  const combinedMarkup = design.pages.map((page) => page.markup).join("\n");
  const completeMarkup = ensureContentCoverage(combinedMarkup, snapshot);
  const completenessMarkup = completeMarkup.slice(combinedMarkup.length);
  const pageSlugs = design.pages.map((page) => page.slug);
  const pages = design.pages.map((page) => ({
    slug: page.slug,
    title: page.title,
    description: page.description,
    markup: renderAiAuthoredMarkup(snapshot, page.markup + (page.slug === "home" ? completenessMarkup : ""), pageSlugs)
  }));
  return { pages, css: renderAiAuthoredCss(design.css) };
}

export const AI_AUTHORED_BASE_CSS = `
:root{color-scheme:light dark;font-family:Inter,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;font-synthesis:none;text-rendering:optimizeLegibility;-webkit-font-smoothing:antialiased}
*,*::before,*::after{box-sizing:border-box}
html{scroll-behavior:smooth}
body{margin:0;min-width:320px;line-height:1.5}
img,svg,video{display:block;max-width:100%}
a{color:inherit}
button,a,summary{touch-action:manipulation}
a:focus-visible,button:focus-visible,summary:focus-visible{outline:2px solid currentColor;outline-offset:4px}
.mf-skip-link{position:absolute;left:1rem;top:-5rem;z-index:9999;padding:.75rem 1rem;background:#111;color:#fff}
.mf-skip-link:focus{top:1rem}
.mf-source-completeness{padding:2rem;display:grid;gap:1.5rem}
.mf-complete-projects,.mf-complete-skills,.mf-complete-experience,.mf-complete-education,.mf-complete-socials,.mf-complete-profile{display:grid;gap:.75rem}
@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}*,*::before,*::after{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important;scroll-behavior:auto!important}}
`;

