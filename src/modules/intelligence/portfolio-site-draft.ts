import { z } from "zod";

export const portfolioSiteStudioInputSchema = z.object({
  instruction: z.string().trim().max(1200).default(""),\n  conversation: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().trim().min(1).max(1200) }).strict()).max(8).default([])
}).strict();

export const portfolioSiteDesignSchema = z.object({
  theme: z.enum(["editorial", "minimal", "bold", "technical", "warm"]),
  accent: z.enum(["pink", "blue", "teal", "violet", "amber", "coral"]),
  layout: z.enum(["editorial", "centered", "split"]),\n  style: z.enum(["editorial", "studio", "brutalist", "minimal", "dark", "technical", "playful", "luxury"]).default("editorial"),\n  typography: z.enum(["modern", "editorial", "geometric", "mono"]).default("modern"),\n  heroStyle: z.enum(["statement", "split", "centered", "banner"]).default("statement"),\n  projectStyle: z.enum(["cards", "feature", "list", "showcase"]).default("cards"),\n  surfaceStyle: z.enum(["flat", "bordered", "elevated", "glass"]).default("bordered"),\n  density: z.enum(["airy", "balanced", "compact"]).default("airy"),\n  background: z.enum(["solid", "gradient", "grid", "glow"]).default("solid"),
  heroHeadline: z.string().trim().min(1).max(180),
  heroBiography: z.string().trim().min(1).max(1800),
  sections: z.array(z.object({
    type: z.enum(["hero", "featured_projects", "projects_grid", "about", "experience", "education", "skills", "social_links", "contact_cta"]),
    heading: z.string().trim().min(1).max(100),
    intro: z.string().trim().max(240)
  }).strict()).min(2).max(8),
  missingInformation: z.array(z.string().trim().min(1).max(160)).max(5)
}).strict().superRefine((value, context) => {
  const types = value.sections.map((section) => section.type);
  if (new Set(types).size !== types.length) {
    context.addIssue({ code: "custom", message: "Section types must be unique.", path: ["sections"] });
  }
});

export type PortfolioSiteDesign = z.infer<typeof portfolioSiteDesignSchema>;
