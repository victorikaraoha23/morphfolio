import sanitizeHtml from "sanitize-html";
import postcss from "postcss";
import type { PortfolioSnapshot } from "./types";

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
  const allowedPagePaths = new Set(pagePaths);
  const isAllowedPageHref = (href: string) => {
    if (href.startsWith("#")) return true;
    if (!href || /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(href) || href.includes("\\\\")) return false;
    const [withoutFragment] = href.split("#", 1);
    const [rawPath] = withoutFragment.split("?", 1);
    let path = rawPath || "";
    try { path = decodeURIComponent(path); } catch { return false; }
    path = path.replace(/^\/+/, "").replace(/^(?:\.\/)+/, "");
    if (!path) return true;
    if (path.split("/").some((segment) => segment === ".." || segment === ".")) return false;
    if (path === "home") path = "index.html";
    return allowedPagePaths.has(path) || allowedPagePaths.has(`${path}.html`);
  };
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
        const allowed = allowedLinks.has(href) || isAllowedPageHref(href);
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

function sanitizeCss(input: string): string {
  // CSS is embedded in an HTML raw-text <style> element. Reject any attempt
  // to terminate that element before PostCSS can preserve it in comments or strings.
  if (/<\\?\/\s*style\b/i.test(input)) return "";
  let root: postcss.Root;
  try { root = postcss.parse(input, { from: undefined }); } catch { return ""; }
  root.walkAtRules((rule) => {
    const name = rule.name.toLowerCase();
    if (name === "import" || /(?:url\s*\(|image-set\s*\(|expression\s*\(|javascript\s*:|-moz-binding|behavior\s*:)/i.test(rule.params)) rule.remove();
  });
  root.walkDecls((decl) => {
    const property = decl.prop.toLowerCase();
    if (property === "behavior" || property === "-moz-binding" || /(?:javascript\s*:|expression\s*\(|url\s*\(|image-set\s*\()/i.test(decl.value)) decl.remove();
  });
  root.walkRules((rule) => {
    if (!rule.selector || rule.selector.length > 2000 || /(?:javascript|expression|url\s*\()/i.test(rule.selector)) rule.remove();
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

function escapeHtml(value: unknown): string {
  return String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function normalizedText(value: string): string {
  return value.normalize("NFKC").replace(/\s+/g, " ").trim().toLocaleLowerCase();
}

function ensureContentCoverage(markup: string, snapshot: PortfolioSnapshot): string {
  const visibleText = normalizedText(sanitizeHtml(markup, { allowedTags: [], allowedAttributes: {} })).replace(/&amp;/g, "&");
  const contains = (value: string | null | undefined) => Boolean(value?.trim() && visibleText.includes(normalizedText(value)));
  const missing: string[] = [];
  const profile = snapshot.profile;
  if (profile) {
    const fields: Array<[string, string | null]> = [
      ["Name", profile.displayName], ["Headline", profile.headline], ["Biography", profile.biography],
      ["Location", profile.location], ["Availability", profile.availability]
    ];
    const missingFields = fields.filter(([, value]) => value?.trim() && !contains(value));
    const avatar = safeUrl(profile.avatarUrl);
    const missingAvatar = Boolean(avatar && !markup.includes(avatar));
    const missingContact = Boolean(profile.contactEmail && !contains(profile.contactEmail));
    if (missingFields.length || missingAvatar || missingContact) {
      const values = missingFields.map(([label, value]) => `<p>${label === "Name" ? "<strong>" + escapeHtml(value) + "</strong>" : escapeHtml(value)}</p>`).join("");
      missing.push(`<section class="mf-source-profile"><h2>About</h2>${values}${missingAvatar ? `<img src="${escapeHtml(avatar)}" alt="Portrait of ${escapeHtml(profile.displayName)}" loading="lazy">` : ""}${missingContact ? `<p><a href="mailto:${escapeHtml(profile.contactEmail)}">Contact</a></p>` : ""}</section>`);
    }
  }
  const missingProjects = snapshot.projects.filter((item) => {
    const factualText = [item.title, item.summary || item.description, item.category, item.status, ...item.technologies]
      .filter((value): value is string => Boolean(value?.trim()));
    return !factualText.every(contains);
  });
  if (missingProjects.length) {
    missing.push(`<section class="mf-source-projects"><h2>Projects</h2>${missingProjects.map((item) => {
      const demo = safeUrl(item.demoUrl), source = safeUrl(item.sourceUrl), image = safeUrl(item.imageUrl);
      return `<article><h3>${escapeHtml(item.title)}</h3>${item.summary ? `<p>${escapeHtml(item.summary)}</p>` : ""}${item.description ? `<p>${escapeHtml(item.description)}</p>` : ""}${item.category ? `<p>${escapeHtml(item.category)}</p>` : ""}${item.status ? `<p>${escapeHtml(item.status)}</p>` : ""}${image ? `<img src="${escapeHtml(image)}" alt="${escapeHtml(item.title)}" loading="lazy">` : ""}${item.technologies.length ? `<ul>${item.technologies.map((name) => `<li>${escapeHtml(name)}</li>`).join("")}</ul>` : ""}${demo ? `<a href="${escapeHtml(demo)}" target="_blank" rel="noopener noreferrer">Live project</a>` : ""}${source ? `<a href="${escapeHtml(source)}" target="_blank" rel="noopener noreferrer">Source code</a>` : ""}</article>`;
    }).join("")}</section>`);
  }
  const projectsWithMissingAssets = snapshot.projects.filter((item) =>
    [item.demoUrl, item.sourceUrl, item.imageUrl].map((value) => safeUrl(value))
      .some((url) => Boolean(url && !markup.includes(url)))
  );
  if (projectsWithMissingAssets.length) {
    missing.push(`<section class="mf-source-project-links"><h2>Project links and media</h2>${projectsWithMissingAssets.map((item) => {
      const demo = safeUrl(item.demoUrl), source = safeUrl(item.sourceUrl), image = safeUrl(item.imageUrl);
      return `<article><h3>${escapeHtml(item.title)}</h3>${image && !markup.includes(image) ? `<img src="${escapeHtml(image)}" alt="${escapeHtml(item.title)}" loading="lazy">` : ""}${demo && !markup.includes(demo) ? `<a href="${escapeHtml(demo)}" target="_blank" rel="noopener noreferrer">Live project</a>` : ""}${source && !markup.includes(source) ? `<a href="${escapeHtml(source)}" target="_blank" rel="noopener noreferrer">Source code</a>` : ""}</article>`;
    }).join("")}</section>`);
  }
  const missingSkills = snapshot.skills.filter((item) => ![item.name, item.category, item.proficiency].filter(Boolean).every((value) => contains(value as string)));
  if (missingSkills.length) missing.push(`<section class="mf-source-skills"><h2>Skills</h2><ul>${missingSkills.map((item) => `<li>${escapeHtml(item.name)}${item.category ? ` — ${escapeHtml(item.category)}` : ""}${item.proficiency ? ` · ${escapeHtml(item.proficiency)}` : ""}</li>`).join("")}</ul></section>`);
  const missingExperience = snapshot.experiences.filter((item) =>
    ![item.role, item.organization, item.description, item.location, item.startDate, item.endDate]
      .filter((value): value is string => Boolean(value?.trim())).every(contains)
    || (item.isCurrent && !contains("Present"))
  );
  if (missingExperience.length) missing.push(`<section class="mf-source-experience"><h2>Experience</h2>${missingExperience.map((item) => `<article><h3>${escapeHtml(item.role)} · ${escapeHtml(item.organization)}</h3>${item.description ? `<p>${escapeHtml(item.description)}</p>` : ""}${item.location ? `<p>${escapeHtml(item.location)}</p>` : ""}<p>${escapeHtml(item.startDate)} — ${escapeHtml(item.endDate || (item.isCurrent ? "Present" : ""))}</p></article>`).join("")}</section>`);
  const missingEducation = snapshot.educations.filter((item) => {
    const fields = [item.institution, item.qualification, item.fieldOfStudy, item.description, item.startDate, item.endDate]
      .filter((value): value is string => Boolean(value?.trim()));
    const credential = safeUrl(item.credentialUrl);
    return !fields.every(contains) || Boolean(credential && !markup.includes(credential));
  });
  if (missingEducation.length) missing.push(`<section class="mf-source-education"><h2>Education</h2>${missingEducation.map((item) => `<article><h3>${escapeHtml(item.qualification)}</h3><p>${escapeHtml(item.institution)}${item.fieldOfStudy ? ` · ${escapeHtml(item.fieldOfStudy)}` : ""}</p>${item.description ? `<p>${escapeHtml(item.description)}</p>` : ""}</article>`).join("")}</section>`);
  const missingSocials = snapshot.socialLinks.filter((item) => {
    const url = safeUrl(item.url);
    return !contains(item.label || item.platform) || Boolean(url && !markup.includes(url));
  });
  if (missingSocials.length) missing.push(`<section class="mf-source-social"><h2>Elsewhere</h2>${missingSocials.map((item) => {
    const url = safeUrl(item.url);
    return url ? `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.label || item.platform)}</a>` : `<span>${escapeHtml(item.label || item.platform)}</span>`;
  }).join(" · ")}</section>`);
  return missing.length ? `${markup}\n<section class="mf-source-completeness">${missing.join("\n")}</section>` : markup;
}

export function renderAiAuthoredMarkup(_snapshot: PortfolioSnapshot, markup: string, _generatedPageSlugs: string[] = []): string {
  const mainTag = markup.match(/<main\b[^>]*>/i);
  let withMainLandmark = markup;
  if (!mainTag) {
    withMainLandmark = `<main id="main">${markup}</main>`;
  } else {
    const idMatch = mainTag[0].match(/(?:^|\s)id\s*=\s*(["'])(.*?)\1/i);
    if (!idMatch || !idMatch[2].trim()) {
      const replacement = idMatch
        ? mainTag[0].replace(/(?:^|\s)id\s*=\s*(["'])(.*?)\1/i, ' id="main"')
        : mainTag[0].replace(/<main\b/i, '<main id="main"');
      withMainLandmark = markup.replace(mainTag[0], replacement);
    }
  }
  return sanitizeHtml(withMainLandmark, createHtmlOptions(_snapshot, _generatedPageSlugs));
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
  void options;
  // Visual composition, heading choices, class names, and responsive strategy
  // are creative decisions, not blockers. CSS syntax and sanitization remain gates.
  try { postcss.parse(design.css, { from: undefined }); }
  catch { return ["The stylesheet has invalid CSS syntax; return one complete valid stylesheet."]; }
  if (!sanitizeCss(design.css).trim()) return ["The stylesheet does not contain safe, usable CSS."];

  const availablePages = new Set(design.pages.map((page) => page.slug === "home" ? "index.html" : `${page.slug}.html`));
  const pageIds = new Map(design.pages.map((page) => [
    page.slug === "home" ? "index.html" : `${page.slug}.html`,
    new Set([...page.markup.matchAll(/(?:^|\s)id\s*=\s*(["'])(.*?)\1/gi)].map((match) => match[2]))
  ]));
  const linkFindings: string[] = [];
  for (const page of design.pages) {
    const filename = page.slug === "home" ? "index.html" : `${page.slug}.html`;
    for (const match of page.markup.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a\s*>/gi)) {
      const attributes = match[1] ?? "";
      const body = match[2] ?? "";
      const href = attributes.match(/\bhref\s*=\s*(["'])(.*?)\1/i)?.[2]?.trim();
      if (href === undefined) continue;
      const ariaLabel = attributes.match(/\baria-label\s*=\s*(["'])(.*?)\1/i)?.[2]?.trim();
      const hasAccessibleName = Boolean(body.replace(/<[^>]*>/g, "").trim())
        || /<img\b[^>]*\balt=["'][^"']+/.test(body)
        || /<svg\b[^>]*\b(?:aria-label|role=["']img["'])/i.test(body)
        || Boolean(ariaLabel);
      if (!hasAccessibleName) linkFindings.push(`${filename}: link '${href}' needs visible text or an accessible name.`);
      if (!href || href === "#" || href.endsWith("#")) {
        linkFindings.push(`${filename}: replace placeholder link '${href}' with a real destination.`);
        continue;
      }
      if (/^(?:https?:|mailto:|tel:|\/\/|data:)/i.test(href)) continue;
      const [beforeFragment, fragment] = href.split("#", 2);
      const [rawPath] = beforeFragment.split("?", 1);
      const target = (rawPath || filename).replace(/^\/+/, "").replace(/^(?:\.\/)+/, "");
      if (!availablePages.has(target)) {
        linkFindings.push(`${filename}: link destination '${href}' does not match a planned page.`);
      } else if (fragment && fragment !== "main" && !pageIds.get(target)?.has(fragment)) {
        linkFindings.push(`${filename}: link fragment '${href}' does not match an existing section.`);
      }
    }
  }
  return linkFindings.slice(0, 12);
}

/**
 * Deterministically neutralize invalid navigation before invoking an expensive
 * whole-site AI repair. A broken destination is never guessed: its href is
 * removed, while valid page paths and existing fragments are preserved.
 */
export function repairAiAuthoredNavigation<T extends { pages: Array<{ slug: string; markup: string }> }>(design: T): T {
  const pageFiles = new Set(design.pages.map((page) => page.slug === "home" ? "index.html" : `${page.slug}.html`));
  const pageIds = new Map(design.pages.map((page) => [
    page.slug === "home" ? "index.html" : `${page.slug}.html`,
    new Set([...page.markup.matchAll(/(?:^|\s)id\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)].map((match) => match[1] ?? match[2]))
  ]));
  const pages = design.pages.map((page) => {
    const filename = page.slug === "home" ? "index.html" : `${page.slug}.html`;
    const markup = page.markup.replace(/<a\b([^>]*)>([\s\S]*?)<\/a\s*>/gi, (whole, rawAttributes: string, body: string) => {
      const hrefMatch = rawAttributes.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
      if (!hrefMatch) return whole;
      const href = (hrefMatch[1] ?? hrefMatch[2] ?? "").trim();
      let validHref = href;
      if (!href || href === "#" || href.endsWith("#")) {
        validHref = "";
      } else if (!/^(?:https?:|mailto:|tel:|\/\/|data:)/i.test(href)) {
        const [beforeFragment, fragment] = href.split("#", 2);
        const [rawPath, query] = beforeFragment.split("?", 2);
        const rootRelative = rawPath.startsWith("/");
        let target = rawPath ? rawPath.replace(/^\/+/, "").replace(/^(?:\.\/)+/, "") : filename;
        try { target = decodeURIComponent(target); } catch { validHref = ""; }
        if (target.split("/").some((segment) => segment === ".." || segment === ".")) validHref = "";
        if (!target && rootRelative) target = "index.html";
        if (target === "home" || target === "index") target = "index.html";
        else if (!target.endsWith(".html") && pageFiles.has(`${target}.html`)) target = `${target}.html`;
        if (!pageFiles.has(target)) validHref = "";
        else if (fragment && fragment !== "main" && !pageIds.get(target)?.has(fragment)) {
          validHref = rawPath ? `${target}${query ? `?${query}` : ""}` : "";
        } else if (rawPath) {
          validHref = `${target}${query ? `?${query}` : ""}${fragment ? `#${fragment}` : ""}`;
        }
      }
      const attributes = rawAttributes.replace(/\s+href\s*=\s*(?:"[^"]*"|'[^']*')/i, "");
      const hasAccessibleName = Boolean(body.replace(/<[^>]*>/g, "").trim())
        || /<img\b[^>]*\balt=["'][^"']+/.test(body)
        || /<svg\b[^>]*\b(?:aria-label|role=["']img["'])/i.test(body)
        || /\baria-label\s*=\s*(?:"[^"]*"|'[^']*')/i.test(rawAttributes);
      if (!hasAccessibleName) return `<span${attributes}>${body}</span>`;
      return validHref ? `<a${attributes} href="${validHref}">${body}</a>` : `<a${attributes}>${body}</a>`;
    });
    return { ...page, markup };
  });
  return { ...design, pages };
}

export function validateAiAuthoredDocument(pages: Array<{ markup: string }>, css: string): void {
  for (const page of pages) {
    const safeMarkup = sanitizeHtml(page.markup, createHtmlOptions({
      schemaVersion: 1, profile: null, portfolio: { name: "", slug: null }, projects: [], skills: [], experiences: [], educations: [], socialLinks: [], pages: []
    } as PortfolioSnapshot));
    if (safeMarkup.replace(/<[^>]+>/g, "").trim().length < 20) {
      throw new TypeError("The generated page does not contain enough safe, renderable content.");
    }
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
.mf-source-projects,.mf-source-project-links,.mf-source-skills,.mf-source-experience,.mf-source-education,.mf-source-social,.mf-source-profile{display:grid;gap:.75rem}
@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}*,*::before,*::after{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important;scroll-behavior:auto!important}}
`;

