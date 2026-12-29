const COLLECTION_FIELDS: Record<string, Set<string>> = {
  projects: new Set(["title", "slug", "summary", "description", "category", "status", "imageUrl", "demoUrl", "sourceUrl"]),
  technologies: new Set(["name"]),
  skills: new Set(["name", "category", "proficiency"]),
  experiences: new Set(["role", "organization", "description", "location", "startDate", "endDate"]),
  educations: new Set(["institution", "qualification", "fieldOfStudy", "description", "credentialUrl", "startDate", "endDate"]),
  socialLinks: new Set(["platform", "label", "safeUrl"])
};

const PROFILE_FIELDS = new Set([
  "profile.displayName", "profile.headline", "profile.biography", "profile.location",
  "profile.avatarUrl", "profile.contactEmail", "profile.contactUrl", "profile.availability"
]);

const TOP_LEVEL_SECTIONS = new Set([
  "projects", "skills", "experiences", "educations", "socialLinks",
  "hasProjects", "hasSkills", "hasExperiences", "hasEducations", "hasSocialLinks",
  "profile.hasAvatar", "profile.hasContact", "profile.location", "profile.availability",
  "profile.avatarUrl", "profile.contactUrl"
]);

// Mustache.js resolves properties through the prototype chain. Never let an
// AI-authored binding invoke or inspect built-in object properties.
const BLOCKED_PROPERTY_NAMES = new Set([
  "constructor", "prototype", "toString", "toLocaleString", "valueOf",
  "hasOwnProperty", "isPrototypeOf", "propertyIsEnumerable"
]);

function isSafeSimpleBindingName(name: string): boolean {
  return /^[A-Za-z][A-Za-z0-9_-]*$/.test(name) && !BLOCKED_PROPERTY_NAMES.has(name);
}

function nearestCollection(stack: string[]): string | undefined {
  return [...stack].reverse().find((section) => section in COLLECTION_FIELDS);
}

function isAllowedSection(name: string, stack: string[]): boolean {
  if (PROFILE_FIELDS.has(name) || name === "profile.hasAvatar" || name === "profile.hasContact") return true;
  if (TOP_LEVEL_SECTIONS.has(name)) return !nearestCollection(stack);
  const collection = nearestCollection(stack);
  // A top-level collection may only be opened at the root. All other simple
  // names are safe optional Mustache sections: missing values render nothing.
  // This tolerates model-authored scalar guards such as {{#label}} and
  // {{#endDate}} even when the model places them outside a record loop.
  if (["profile", "portfolio"].includes(name)) return false;
  if (TOP_LEVEL_SECTIONS.has(name)) return !collection;
  if (["experience", "education"].includes(name)) return false;
  if (collection && COLLECTION_FIELDS[collection]?.has(name)) return true;
  if (collection === "projects" && ["technologies", "hasImage", "hasDemo", "hasSource"].includes(name)) return true;
  if (collection === "experiences" && name === "isCurrent") return true;
  if (collection === "educations" && ["credentialUrl", "hasCredential"].includes(name)) return true;
  if (collection === "socialLinks" && ["safeUrl", "hasUrl"].includes(name)) return true;
  // Unknown simple sections are harmless lookups. Missing values render
  // empty; blocked prototype properties, helpers, and dotted paths stay denied.
  return isSafeSimpleBindingName(name);
}

function isAllowedVariable(name: string): boolean {
  if (PROFILE_FIELDS.has(name) || name === "portfolio.name") return true;
  if (["profile", "portfolio", "projects", "skills", "experiences", "educations", "socialLinks"].includes(name)) return false;
  if (!name || name === "." || name.includes(".") || name.includes("[") || name.includes("]")) return false;
  // Unknown simple fields render as empty strings rather than invalidating
  // the entire generation. This applies both inside records and at the root:
  // the view model is a closed, server-built object with no dynamic getters.
  // Dotted paths and prototype properties remain blocked above.
  return isSafeSimpleBindingName(name);
}

/** Validate Mustache structure and keep source collections/profile paths within safe boundaries. */
export function validateMustacheBindings(markup: string): string[] {
  const issues: string[] = [];
  const stack: string[] = [];
  const tokens = /{{{?([^{}]+)}}}?/g;
  let match: RegExpExecArray | null;

  while ((match = tokens.exec(markup)) !== null) {
    const raw = match[1].trim();
    const triple = match[0].startsWith("{{{");
    if (raw.startsWith("!")) continue;
    if (triple || raw.startsWith("&") || raw.startsWith(">")) {
      issues.push("Use escaped Mustache variables only; unescaped variables and partials are not supported.");
      continue;
    }

    const marker = raw[0];
    const name = "#^/".includes(marker) ? raw.slice(1).trim() : raw;
    if (marker === "/") {
      const opened = stack.pop();
      if (opened !== name) issues.push(`Mustache section "${name}" closes out of order.`);
      continue;
    }
    if (marker === "#" || marker === "^") {
      if (/^(if|each|unless) +/i.test(name)) {
        issues.push("Use native Mustache sections, not Handlebars helpers: write {{#projects}}...{{/projects}}, never {{#if ...}} or {{#each ...}}.");
      } else if (name.includes(".") && !name.startsWith("profile.")) {
        issues.push("Collection records cannot use dotted paths or numeric indexes. Open {{#projects}} first, then use {{summary}}, {{title}} and nested {{#technologies}}.");
      } else if (!isAllowedSection(name, stack)) {
        issues.push('Unknown or misplaced Mustache section "' + name + '".');
      }
      stack.push(name);
      continue;
    }
    if (!isAllowedVariable(name)) {
      if (name === ".") {
        issues.push('Unknown or misplaced Mustache variable ".".');
      } else if (name.includes(".") && !PROFILE_FIELDS.has(name) && name !== "portfolio.name") {
        issues.push("Only profile.* and portfolio.name use dotted variables. Inside {{#projects}}, use {{summary}}, not {{projects.0.summary}}.");
      } else {
        issues.push('Unknown or misplaced Mustache variable "' + name + '".');
      }
    }
  }

  if (stack.length) issues.push(`Mustache section "${stack[stack.length - 1]}" is not closed.`);
  return [...new Set(issues)];
}



/**
 * Repair mechanical section-boundary mistakes without inventing data:
 * close nested Mustache sections before an ancestor closes. Unmatched
 * closing tags remain untouched so strict validation still rejects them.
 */
function repairMustacheSectionNesting(markup: string): string {
  const stack: string[] = [];
  const autoClosed: string[] = [];
  const output: string[] = [];
  const tokenPattern = /{{([#^/])\s*([^{}]+?)\s*}}/g;
  let cursor = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenPattern.exec(markup)) !== null) {
    output.push(markup.slice(cursor, match.index));
    const marker = match[1];
    const name = match[2].trim();
    if (marker === "#" || marker === "^") {
      stack.push(name);
      output.push(match[0]);
    } else {
      const openIndex = stack.lastIndexOf(name);
      if (openIndex === -1) {
        const repairedIndex = autoClosed.lastIndexOf(name);
        if (repairedIndex === -1) output.push(match[0]);
        else autoClosed.splice(repairedIndex, 1);
      } else {
        while (stack.length - 1 > openIndex) {
          autoClosed.push(stack.pop()!);
          output.push("{{/" + autoClosed[autoClosed.length - 1] + "}}");
        }
        stack.pop();
        output.push(match[0]);
      }
    }
    cursor = tokenPattern.lastIndex;
  }

  output.push(markup.slice(cursor));
  while (stack.length) output.push("{{/" + stack.pop() + "}}");
  return output.join("");
}

function normalizeCollectionBlock(
  markup: string,
  collection: string,
  normalize: (content: string) => string
): string {
  const pattern = new RegExp("{{#" + collection + "}}([\\s\\S]*?){{/" + collection + "}}", "g");
  return markup.replace(pattern, (_match, content: string) =>
    "{{#" + collection + "}}" + normalize(content) + "{{/" + collection + "}}"
  );
}

/**
 * Canonicalize a small set of predictable LLM aliases before strict schema
 * validation. This does not expand the binding allowlist: it rewrites common
 * synonyms to the one canonical view-model field and removes invented URLs.
 */
export function categoryFlagName(category: string): string {
  const parts = category.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").split(/[^A-Za-z0-9]+/).filter(Boolean);
  return "category" + parts.map((part) => part[0].toUpperCase() + part.slice(1)).join("");
}

export function normalizeGeneratedPortfolioMarkup(input: string): string {
  let markup = input
    // A common model mistake is using an equality helper where native
    // Mustache sections are required. Convert category comparisons into
    // per-record boolean fields computed by the trusted renderer.
    .replace(/{{\s*#ifEquals\s+category\s+["']([^"']{1,80})["']\s*}}/gi, (_match, category: string) => "{{#" + categoryFlagName(category) + "}}")
    .replace(/{{\s*\/ifEquals\s*}}/gi, "{{/categoryInvalid}}")
    .replace(/{{([#^/])experience}}/g, "{{$1experiences}}")
    .replace(/{{([#^/])education}}/g, "{{$1educations}}")
    .replace(/{{#[^}]*currentYear}}[\s\S]*?{{\/[^}]*currentYear}}/g, "")
    .replace(/{{currentYear}}/g, "");

  const categorySectionStack: string[] = [];
  markup = markup.replace(/{{#(category[A-Za-z0-9]+)}}|{{\/categoryInvalid}}/g, (token, opened?: string) => {
    if (opened) { categorySectionStack.push(opened); return token; }
    return "{{/" + (categorySectionStack.pop() ?? "categoryInvalid") + "}}";
  });

  markup = normalizeCollectionBlock(markup, "technologies", (content) =>
    content.replace(/{{\.}}/g, "{{name}}")
  );
  markup = normalizeCollectionBlock(markup, "skills", (content) =>
    content.replace(/{{label}}/g, "{{name}}")
  );
  markup = normalizeCollectionBlock(markup, "experiences", (content) =>
    content.replace(/{{company}}/g, "{{organization}}")
  );
  markup = normalizeCollectionBlock(markup, "educations", (content) =>
    content.replace(/{{degree}}/g, "{{qualification}}")
  );
  markup = normalizeCollectionBlock(markup, "socialLinks", (content) =>
    content
      .replace(/{{url}}/g, "{{safeUrl}}")
      .replace(/{{([#^/])platform\.github}}/g, "{{$1platform}}")
  );

  // Remove presentation and event attributes; the generated stylesheet owns
  // presentation and the static output never executes model-authored handlers.
  markup = markup
    .replace(/\sstyle\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/\son[a-z][\w:-]*\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "");

  // A model must never invent destinations. Preserve the visible link text,
  // but downgrade unverified external anchors to spans and remove remote
  // images. Verified URLs are represented by the explicit Mustache bindings.
  markup = markup
    .replace(/<a\b([^>]*?)\bhref\s*=\s*(["'])(?:https?:|mailto:|data:|javascript:)[^"']*\2([^>]*)>([\s\S]*?)<\/a>/gi, "<span$1$3>$4</span>")
    .replace(/<(?:img|source)\b(?=[^>]*\bsrc\s*=\s*(["'])(?:https?:|data:|javascript:)[^"']*\1)[^>]*\/?>/gi, "")
    .replace(/\s(?:href|xlink:href)\s*=\s*(["'])(?:https?:|mailto:|data:|javascript:)[^"']*\1/gi, "")
    .replace(/\ssrcset\s*=\s*(["'])[^"']*\1/gi, "");

  // "featured" is not a source-data field. Preserve its enclosed project
  // content unconditionally so every verified project remains visible.
  markup = markup.replace(/{{[#\^/]\s*featured\s*}}/g, "");

  // Recover predictable model mistakes without executing or retaining them.
  // Active/embedded content is discarded; forms are unwrapped and inert
  // buttons become spans so their visible copy is not lost.
  markup = markup
    .replace(/<(script|style|iframe|object|embed)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, "")
    .replace(/<\/?form\b[^>]*>/gi, "")
    .replace(/<button\b[^>]*>/gi, "<span>")
    .replace(/<\/button\s*>/gi, "</span>")
    .replace(/<(input|link|meta|base)\b[^>]*\/?\s*>/gi, "");

  // Rebalance out-of-order nested section boundaries without changing
  // collection names or accepting unknown fields.
  return repairMustacheSectionNesting(markup);
}