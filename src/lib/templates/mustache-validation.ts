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

function nearestCollection(stack: string[]): string | undefined {
  return [...stack].reverse().find((section) => section in COLLECTION_FIELDS);
}

function isAllowedSection(name: string, stack: string[]): boolean {
  if (name.startsWith("profile.")) return true;
  if (TOP_LEVEL_SECTIONS.has(name)) return !nearestCollection(stack);
  const collection = nearestCollection(stack);
  if (collection === "projects") return ["technologies", "hasImage", "hasDemo", "hasSource"].includes(name);
  if (collection === "experiences") return name === "isCurrent";
  if (collection === "educations") return ["credentialUrl", "hasCredential"].includes(name);
  if (collection === "socialLinks") return ["safeUrl", "hasUrl"].includes(name);
  return false;
}

function isAllowedVariable(name: string, stack: string[]): boolean {
  if (PROFILE_FIELDS.has(name) || name === "portfolio.name") return true;
  if (!name || name === "." || name.includes(".") || name.includes("[") || name.includes("]")) return false;
  const collection = nearestCollection(stack);
  return Boolean(collection && COLLECTION_FIELDS[collection]?.has(name));
}

/** Validate template bindings against the exact view model passed to Mustache. */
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
    if (!isAllowedVariable(name, stack)) {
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
