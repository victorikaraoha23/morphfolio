import { z } from "zod";
import Mustache from "mustache";
import { validateMustacheBindings } from "../../lib/templates/mustache-validation.ts";

export const portfolioSiteStudioInputSchema = z.object({
  idempotencyKey: z.string().uuid(),
  instruction: z.string().trim().max(6_000).default(""),
  conversation: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().trim().min(1).max(2_000) }).strict()).max(10).default([])
}).strict();

export const portfolioSitePlanSchema = z.object({
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().min(1).max(320),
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
  try {
    Mustache.parse(markup);
  } catch {
    addIssue("Mustache template syntax is malformed; close every section and use valid double-brace tags.");
  }
  // The renderer supplies a main landmark when absent; heading hierarchy is not a schema requirement.
  if (/<\s*(?:style|script|iframe|object|embed|form|input|button|link|meta|base)\b/i.test(markup)) {
    addIssue("Page markup must not contain stylesheets, executable code, forms, or unsupported embedded elements.");
  }
  if (/\sstyle\s*=/i.test(markup) || /\son[a-z]+\s*=/i.test(markup) || /javascript\s*:/i.test(markup)) {
    addIssue("Page markup must not contain inline styles, event handlers, or javascript URLs.");
  }
  if (/\bsrcset\s*=/i.test(markup)) addIssue("Responsive image sets are not supported; use verified image bindings.");
  for (const match of markup.matchAll(/\b(href|src)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi)) {
    const attribute = match[1].toLowerCase();
    const value = (match[2] ?? match[3] ?? match[4] ?? "").trim();
    const binding = value.match(/^\{\{([A-Za-z][A-Za-z0-9_.]*)\}\}$/)?.[1];
    if (/^(?:javascript|data|vbscript):|^\/\//i.test(value)) {
      addIssue("Page links and assets must not use executable, data, or protocol-relative URLs.");
    } else if (attribute === "src" && !["imageUrl", "profile.avatarUrl"].includes(binding ?? "")) {
      addIssue("Image sources must use verified image bindings, not hardcoded or remote URLs.");
    } else if (attribute === "href" && /^(?:https?:|mailto:|tel:)/i.test(value) && !["demoUrl", "sourceUrl", "safeUrl", "credentialUrl", "profile.contactUrl"].includes(binding ?? "")) {
      addIssue("External links must use verified source-data bindings, not hardcoded URLs.");
    }
  }
  for (const match of markup.matchAll(/\bid=["']([^"']+)["']/gi)) {
    const id = match[1];
    const normalized = id.replace(/\{\{[^}]+\}\}/g, "slug");
    if (!/^[A-Za-z][A-Za-z0-9_.:-]*$/.test(normalized) || (id.includes("{{") && !/\{\{slug\}\}/.test(id))) {
      addIssue(`ID "${id}" is invalid; use a stable slug or simple static ID, never display text.`);
    }
  }
  for (const issue of validateMustacheBindings(markup)) addIssue(issue);
}

export const portfolioSitePageSchema = z.object({
  markup: z.string().trim().min(100).max(28_000)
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
  css: z.string().trim().min(20).max(32_000)
}).strict();

export const portfolioSiteDesignSchema = z.object({
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().min(1).max(320),
  pages: z.array(z.object({
    slug: z.string().trim().min(1).max(64).regex(/^(home|[a-z0-9]+(?:-[a-z0-9]+)*)$/),
    title: z.string().trim().min(1).max(120),
    description: z.string().trim().min(1).max(320),
    markup: z.string().trim().min(100).max(48_000)
  }).strict()).min(1).max(5),
  css: z.string().trim().min(20).max(32_000),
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
