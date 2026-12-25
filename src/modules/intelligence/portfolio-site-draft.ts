import { z } from "zod";

export const portfolioSiteStudioInputSchema = z.object({
  instruction: z.string().trim().max(1200).default(""),
  conversation: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().trim().min(1).max(1200) }).strict()).max(8).default([])
}).strict();

/**
 * The model authors a complete static website. Mustache data loops are the
 * contract for source-backed records; the renderer escapes and sanitizes the
 * resulting HTML and CSS before a revision can be published.
 */
export const portfolioSiteDesignSchema = z.object({
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().min(1).max(320),
  markup: z.string().trim().min(100).max(48_000),
  css: z.string().trim().min(20).max(32_000),
  missingInformation: z.array(z.string().trim().min(1).max(160)).max(8)
}).strict();

export type PortfolioSiteDesign = z.infer<typeof portfolioSiteDesignSchema>;
