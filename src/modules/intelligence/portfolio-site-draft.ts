import { z } from "zod";

export const portfolioSiteStudioInputSchema = z.object({
  instruction: z.string().trim().max(1200).default(""),
  conversation: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().trim().min(1).max(1200) }).strict()).max(8).default([])
}).strict();

const authoredPageSchema = z.object({
  slug: z.string().trim().min(1).max(64).regex(/^(home|[a-z0-9]+(?:-[a-z0-9]+)*)$/),
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().min(1).max(320),
  markup: z.string().trim().min(100).max(48_000)
}).strict().superRefine((page, ctx) => {
  if (!/<main\\b/i.test(page.markup)) {
    ctx.addIssue({ code: "custom", path: ["markup"], message: "Every generated page must include a semantic main landmark." });
  }
  if (!/<h1\\b/i.test(page.markup)) {
    ctx.addIssue({ code: "custom", path: ["markup"], message: "Every generated page must include a primary heading." });
  }
});

/**
 * The model authors an entire static site. Mustache data loops are the
 * contract for source-backed records; the renderer escapes and sanitizes the
 * resulting HTML and CSS before a revision can be published.
 */
export const portfolioSiteDesignSchema = z.object({
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().min(1).max(320),
  pages: z.array(authoredPageSchema).min(1).max(5),
  css: z.string().trim().min(20).max(32_000),
  missingInformation: z.array(z.string().trim().min(1).max(160)).max(8)
}).strict().superRefine((design, ctx) => {
  if (design.pages[0]?.slug !== "home") {
    ctx.addIssue({ code: "custom", path: ["pages", 0, "slug"], message: "The first generated page must use the home slug." });
  }
  const seen = new Set<string>();
  design.pages.forEach((page, index) => {
    if (seen.has(page.slug)) ctx.addIssue({ code: "custom", path: ["pages", index, "slug"], message: "Generated page slugs must be unique." });
    seen.add(page.slug);
  });
});

export type PortfolioSiteDesign = z.infer<typeof portfolioSiteDesignSchema>;
