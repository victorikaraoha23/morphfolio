import { z } from "zod";

export const portfolioSiteStudioInputSchema = z.object({
  idempotencyKey: z.string().uuid(),
  instruction: z.string().trim().max(6_000).default(""),
  conversation: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().trim().min(1).max(2_000) }).strict()).max(10).default([])
}).strict();

export const portfolioSitePlanSchema = z.object({
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().min(1).max(320),
  artDirection: z.string().trim().min(80).max(2_000),
  classNames: z.array(z.string().trim().regex(/^[a-z][a-z0-9_-]{1,48}$/)).min(8).max(40),
  pages: z.array(z.object({
    slug: z.string().trim().min(1).max(64).regex(/^(home|[a-z0-9]+(?:-[a-z0-9]+)*)$/),
    title: z.string().trim().min(1).max(120),
    description: z.string().trim().min(1).max(320),
    designBrief: z.string().trim().min(1).max(1200)
  }).strict()).min(1).max(3),
  missingInformation: z.array(z.string().trim().min(1).max(160)).max(8)
}).strict().superRefine((plan, ctx) => {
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

export const portfolioSitePageSchema = z.object({
  markup: z.string().trim().min(100).max(28_000)
}).strict().superRefine((page, ctx) => {
  if (!/<main\b/i.test(page.markup)) ctx.addIssue({ code: "custom", path: ["markup"], message: "The page must include a semantic main landmark." });
  if (!/<h1\b/i.test(page.markup)) ctx.addIssue({ code: "custom", path: ["markup"], message: "The page must include a primary heading." });
});

export const portfolioSiteCssSchema = z.object({
  css: z.string().trim().min(20).max(22_000)
}).strict();

export const portfolioSiteDesignSchema = z.object({
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().min(1).max(320),
  pages: z.array(z.object({
    slug: z.string().trim().min(1).max(64).regex(/^(home|[a-z0-9]+(?:-[a-z0-9]+)*)$/),
    title: z.string().trim().min(1).max(120),
    description: z.string().trim().min(1).max(320),
    markup: z.string().trim().min(100).max(48_000).refine((markup) => /<main\b/i.test(markup), "Every page must include a semantic main landmark.").refine((markup) => /<h1\b/i.test(markup), "Every page must include a primary heading.")
  }).strict()).min(1).max(5),
  css: z.string().trim().min(20).max(32_000),
  missingInformation: z.array(z.string().trim().min(1).max(160)).max(8)
}).strict().superRefine((design, ctx) => {
  if (design.pages[0]?.slug !== "home") ctx.addIssue({ code: "custom", path: ["pages", 0, "slug"], message: "The first generated page must use the home slug." });
  const seen = new Set<string>();
  design.pages.forEach((page, index) => {
    if (seen.has(page.slug)) ctx.addIssue({ code: "custom", path: ["pages", index, "slug"], message: "Generated page slugs must be unique." });
    seen.add(page.slug);
  });
});

export type PortfolioSiteDesign = z.infer<typeof portfolioSiteDesignSchema>;
