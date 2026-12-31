import { z } from "zod";

const safeOwnerBrief = z.string()
  .transform((value) => value.normalize("NFKC").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ""))
  .pipe(z.string().trim());

export const portfolioSiteStudioInputSchema = z.object({
  idempotencyKey: z.string().uuid(),
  instruction: safeOwnerBrief.pipe(z.string().max(6_000)).default(""),
  conversation: z.array(z.object({ role: z.enum(["user", "assistant"]), content: safeOwnerBrief.pipe(z.string().min(1).max(2_000)) }).strict()).max(10).default([])
}).strict();

/**
 * Providers sometimes encode prose fields as small objects instead of strings.
 * Normalize only known prose fields; keep structured fields and validation strict.
 */
function collectPlanText(value: unknown, depth = 0): string[] {
  if (depth > 4 || value == null) return [];
  if (typeof value === "string") return value.trim() ? [value.trim()] : [];
  if (typeof value === "number" || typeof value === "boolean") return [String(value)];
  if (Array.isArray(value)) return value.flatMap((item) => collectPlanText(item, depth + 1));
  if (typeof value !== "object") return [];
  return Object.entries(value as Record<string, unknown>).flatMap(([key, child]) =>
    collectPlanText(child, depth + 1).map((part) => `${key}: ${part}`)
  );
}

function normalizePlanProse(value: unknown, maxLength: number): unknown {
  const text = typeof value === "string" ? value : value == null ? null : collectPlanText(value).join("; ");
  if (text == null) return value;
  const compact = text.replace(/\s+/g, " ").trim();
  if (compact.length <= maxLength) return compact;
  // Planning prose is guidance, not source evidence. Bound verbose provider
  // output before Zod validation while preserving a complete sentence boundary.
  const bounded = compact.slice(0, maxLength - 1);
  const sentenceBoundary = Math.max(bounded.lastIndexOf(". "), bounded.lastIndexOf("; "), bounded.lastIndexOf(" "));
  return `${bounded.slice(0, sentenceBoundary > maxLength * 0.65 ? sentenceBoundary : bounded.length).trimEnd()}…`;
}

export function normalizePortfolioPlanOutput(output: Record<string, unknown>): Record<string, unknown> {
  const normalized: Record<string, unknown> = { ...output };
  const proseLimits: Record<string, number> = {
    title: 120, description: 320, audience: 240, primaryGoal: 240,
    contentStrategy: 1_000, artDirection: 2_000
  };
  for (const [field, maxLength] of Object.entries(proseLimits)) {
    if (field in normalized) normalized[field] = normalizePlanProse(normalized[field], maxLength);
  }
  if (normalized.designSystem && typeof normalized.designSystem === "object" && !Array.isArray(normalized.designSystem)) {
    const designSystem = { ...(normalized.designSystem as Record<string, unknown>) };
    const limits: Record<string, number> = {
      visualConcept: 320, typography: 360, palette: 320, composition: 420,
      spacing: 260, imagery: 260, motion: 260, responsive: 320, signatureDetail: 260
    };
    for (const [field, maxLength] of Object.entries(limits)) {
      if (field in designSystem) designSystem[field] = normalizePlanProse(designSystem[field], maxLength);
    }
    // Providers sometimes serialize the list field as one prose string.
    // Normalize that recoverable shape instead of rejecting an otherwise
    // complete design plan. Keep the persisted contract strictly an array.
    const avoidItems = Array.isArray(designSystem.avoid)
      ? designSystem.avoid
      : typeof designSystem.avoid === "string"
        ? designSystem.avoid.split(/\n|;|\s+[•·]\s+/).map((item) => item.trim()).filter(Boolean)
        : [];
    designSystem.avoid = avoidItems
      .filter((item): item is string => typeof item === "string" && Boolean(item.trim()))
      .slice(0, 6)
      .map((item) => normalizePlanProse(item, 120) as string);
    normalized.designSystem = designSystem;
  }
  if (Array.isArray(normalized.pages)) {
    normalized.pages = normalized.pages.map((page) => {
      if (!page || typeof page !== "object" || Array.isArray(page)) return page;
      const normalizedPage = { ...(page as Record<string, unknown>) };
      const pageProseLimits: Record<string, number> = { title: 120, description: 320, designBrief: 1_200 };
      for (const [field, maxLength] of Object.entries(pageProseLimits)) {
        if (field in normalizedPage) normalizedPage[field] = normalizePlanProse(normalizedPage[field], maxLength);
      }
      return normalizedPage;
    });
  }
  return normalized;
}

export const portfolioSitePlanSchema = z.object({
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().min(1).max(320),
  audience: z.string().trim().min(1).max(240).default("People evaluating this professional's work."),
  primaryGoal: z.string().trim().min(1).max(240).default("Help visitors understand the work and make contact."),
  contentStrategy: z.string().trim().min(1).max(1_000).default("Lead with the strongest verified work and make supporting experience easy to scan."),
  designPrinciples: z.array(z.string().trim().min(1).max(180)).max(6).default([]),
  designSystem: z.object({
    visualConcept: z.string().trim().min(12).max(320),
    typography: z.string().trim().min(12).max(360),
    palette: z.string().trim().min(12).max(320),
    composition: z.string().trim().min(12).max(420),
    spacing: z.string().trim().min(8).max(260),
    imagery: z.string().trim().min(8).max(260),
    motion: z.string().trim().min(8).max(260),
    responsive: z.string().trim().min(12).max(320),
    signatureDetail: z.string().trim().min(8).max(260),
    avoid: z.array(z.string().trim().min(1).max(120)).max(6).default([])
  }).optional(),
  artDirection: z.string().trim().min(20).max(2_000),
  classNames: z.array(z.string().trim().regex(/^[a-z][a-z0-9_-]{1,48}$/)).max(24).default([]),
  pages: z.array(z.object({
    slug: z.string().trim().min(1).max(64).regex(/^(home|[a-z0-9]+(?:-[a-z0-9]+)*)$/),
    title: z.string().trim().min(1).max(120),
    description: z.string().trim().min(1).max(320),
    designBrief: z.string().trim().min(1).max(1200)
  })).min(1).max(5),
  missingInformation: z.array(z.string().trim().min(1).max(160)).max(8).default([])
}).superRefine((plan, ctx) => {
  if (plan.pages[0]?.slug !== "home") ctx.addIssue({ code: "custom", path: ["pages", 0, "slug"], message: "The first planned page must use the home slug." });
  const classNames = new Set<string>();
  plan.classNames.forEach((name, index) => {
    if (classNames.has(name)) ctx.addIssue({ code: "custom", path: ["classNames", index], message: "Generated class names must be unique." });
    classNames.add(name);
  });
  const seen = new Set<string>();
  plan.pages.forEach((page, index) => {
    if (seen.has(page.slug)) ctx.addIssue({ code: "custom", path: ["pages", index, "slug"], message: "Planned page slugs must be unique." });
    seen.add(page.slug);
  });
});


function validatePageMarkup(markup: string, ctx: z.RefinementCtx, path: Array<string | number>) {
  const addIssue = (message: string) => ctx.addIssue({ code: "custom", path, message });
  // AI-authored HTML is intentionally freeform. HTML parsing and sanitization
  // are the security boundary; model-specific syntax is never a schema gate.
  if (!/<[a-z][\s\S]*>/i.test(markup)) addIssue("Page output must contain HTML markup.");
}

export const portfolioSitePageSchema = z.object({
  markup: z.string().trim().min(100).max(80_000)
}).strict().superRefine((page, ctx) => {
  validatePageMarkup(page.markup, ctx, ["markup"]);
});

/** Remove planning-only metadata before a generated page enters the persisted design contract. */
export function toPortfolioSiteDesignPage(page: {
  slug: string;
  title: string;
  description: string;
  markup: string;
}) {
  return {
    slug: page.slug,
    title: page.title,
    description: page.description,
    markup: page.markup
  };
}

export const portfolioSiteCssSchema = z.object({
  css: z.string().trim().min(20).max(64_000)
}).strict();

export const portfolioSiteDesignSchema = z.object({
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().min(1).max(320),
  pages: z.array(z.object({
    slug: z.string().trim().min(1).max(64).regex(/^(home|[a-z0-9]+(?:-[a-z0-9]+)*)$/),
    title: z.string().trim().min(1).max(120),
    description: z.string().trim().min(1).max(320),
    markup: z.string().trim().min(100).max(80_000)
  }).strict()).min(1).max(5),
  css: z.string().trim().min(20).max(64_000),
  missingInformation: z.array(z.string().trim().min(1).max(160)).max(8)
}).strict().superRefine((design, ctx) => {
  if (design.pages[0]?.slug !== "home") ctx.addIssue({ code: "custom", path: ["pages", 0, "slug"], message: "The first generated page must use the home slug." });
  const seen = new Set<string>();
  design.pages.forEach((page, index) => {
    if (seen.has(page.slug)) ctx.addIssue({ code: "custom", path: ["pages", index, "slug"], message: "Generated page slugs must be unique." });
    seen.add(page.slug);
    validatePageMarkup(page.markup, ctx, ["pages", index, "markup"]);
  });
});

export type PortfolioSiteDesign = z.infer<typeof portfolioSiteDesignSchema>;

export const portfolioVisualRepairPatchSchema = z.object({
  htmlPatches: z.array(z.object({
    pageSlug: z.string().trim().min(1).max(64),
    find: z.string().min(20).max(6_000),
    replace: z.string().min(20).max(12_000)
  }).strict()).max(6).default([]),
  cssPatch: z.string().max(24_000).default(""),
  summary: z.string().trim().min(1).max(500)
}).strict().superRefine((patch, ctx) => {
  if (!patch.htmlPatches.length && !patch.cssPatch.trim()) {
    ctx.addIssue({ code: "custom", path: ["htmlPatches"], message: "A visual repair must change page markup or CSS." });
  }
  if (/@import\b|url\s*\(|expression\s*\(|javascript:|<\\?\/\s*style\b/i.test(patch.cssPatch)) {
    ctx.addIssue({ code: "custom", path: ["cssPatch"], message: "Visual CSS patches cannot import or load external resources or executable values." });
  }
});

export type PortfolioVisualRepairPatch = z.infer<typeof portfolioVisualRepairPatchSchema>;

/** Normalize the common provider alias while keeping one canonical persisted contract. */
export function normalizeVisualRepairPatchOutput(output: Record<string, unknown>): Record<string, unknown> {
  const rawPatches = Array.isArray(output.htmlPatches) ? output.htmlPatches : [];
  const htmlPatches = rawPatches.flatMap((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return [];
    const patch = item as Record<string, unknown>;
    const replace = typeof patch.replace === "string" ? patch.replace : patch.replacement;
    // Do not truncate exact-match anchors or replacement markup: that would
    // make an otherwise valid edit unsafe or impossible to apply.
    if (typeof patch.pageSlug !== "string" || patch.pageSlug.length < 1 || patch.pageSlug.length > 64
      || typeof patch.find !== "string" || patch.find.length < 20 || patch.find.length > 6_000
      || typeof replace !== "string" || replace.length < 20 || replace.length > 12_000) return [];
    return [{ pageSlug: patch.pageSlug, find: patch.find, replace }];
  }).slice(0, 6);
  const summary = typeof output.summary === "string" && output.summary.trim()
    ? output.summary.trim().slice(0, 500)
    : "Targeted visual repair";
  return {
    htmlPatches,
    cssPatch: typeof output.cssPatch === "string" ? output.cssPatch : "",
    summary
  };
}

/** Apply exact, bounded section replacements without asking the model to rewrite the complete site. */
export function applyPortfolioVisualRepairPatch(
  design: PortfolioSiteDesign,
  untrustedPatch: PortfolioVisualRepairPatch
): PortfolioSiteDesign {
  const patch = portfolioVisualRepairPatchSchema.parse(untrustedPatch);
  const pages = design.pages.map((page) => ({ ...page }));
  for (const edit of patch.htmlPatches) {
    const target = pages.find((page) => page.slug === edit.pageSlug);
    if (!target) throw new Error("portfolio_visual_repair_unknown_page");
    const occurrences = target.markup.split(edit.find).length - 1;
    if (occurrences !== 1) throw new Error("portfolio_visual_repair_anchor_not_unique");
    target.markup = target.markup.replace(edit.find, () => edit.replace);
  }
  const css = patch.cssPatch.trim()
    ? design.css + "\n\n/* MorphFolio targeted visual repair */\n" + patch.cssPatch.trim()
    : design.css;
  return portfolioSiteDesignSchema.parse({ ...design, pages, css });
}
