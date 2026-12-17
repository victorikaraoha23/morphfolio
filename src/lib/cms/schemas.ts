import { z } from "zod";

const httpUrl = z.string().trim().url().max(2048).refine((value) => {
  const protocol = new URL(value).protocol;
  return protocol === "https:" || protocol === "http:";
}, "URL must use HTTP or HTTPS.");

const nullableText = (max: number) => z.string().trim().max(max).nullable().optional();
const optionalUrl = httpUrl.nullable().optional();
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const parsed = new Date(value + "T00:00:00.000Z");
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
}, "Enter a valid calendar date.").nullable().optional();

const slug = z.string().trim().min(1).max(100).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

export const portfolioProfileInputSchema = z.object({
  displayName: z.string().trim().min(1).max(120),
  headline: nullableText(180),
  biography: nullableText(8000),
  location: nullableText(120),
  avatarUrl: optionalUrl,
  contactEmail: z.string().trim().email().max(320).nullable().optional(),
  availability: z.enum(["open_to_work", "open_to_collaboration", "not_available"]).nullable().optional()
}).strict();

export const portfolioProjectInputSchema = z.object({
  sourceProjectId: z.string().uuid().nullable().optional(),
  title: z.string().trim().min(1).max(160),
  slug,
  summary: nullableText(280),
  description: nullableText(20000),
  category: nullableText(80),
  status: z.enum(["in_progress", "completed", "experimental", "archived"]).default("in_progress"),
  technologies: z.array(z.string().trim().min(1).max(60)).max(40).default([])
    .refine((items) => new Set(items.map((item) => item.toLowerCase())).size === items.length, "Technologies must be unique."),
  imageUrl: optionalUrl,
  demoUrl: optionalUrl,
  sourceUrl: optionalUrl,
  featured: z.boolean().default(false),
  sortOrder: z.number().int().min(0).max(10000).default(0)
}).strict();

const portfolioExperienceFieldsSchema = z.object({
  organization: z.string().trim().min(1).max(160),
  role: z.string().trim().min(1).max(160),
  description: nullableText(10000),
  location: nullableText(120),
  startDate: isoDate,
  endDate: isoDate,
  isCurrent: z.boolean().default(false),
  sortOrder: z.number().int().min(0).max(10000).default(0)
}).strict();

function validateExperienceDates(value: {
  startDate?: string | null;
  endDate?: string | null;
  isCurrent?: boolean;
}, context: z.RefinementCtx) {
  if (value.startDate && value.endDate && value.endDate < value.startDate) {
    context.addIssue({ code: "custom", path: ["endDate"], message: "End date cannot be earlier than start date." });
  }
  if (value.isCurrent && value.endDate) {
    context.addIssue({ code: "custom", path: ["endDate"], message: "Current roles must not have an end date." });
  }
}

export const portfolioExperienceInputSchema = portfolioExperienceFieldsSchema.superRefine(validateExperienceDates);
export const updatePortfolioExperienceInputSchema = portfolioExperienceFieldsSchema.partial().strict().superRefine(validateExperienceDates);

const portfolioEducationFieldsSchema = z.object({
  institution: z.string().trim().min(1).max(180),
  qualification: z.string().trim().min(1).max(180),
  fieldOfStudy: nullableText(160),
  description: nullableText(10000),
  startDate: isoDate,
  endDate: isoDate,
  credentialUrl: optionalUrl,
  sortOrder: z.number().int().min(0).max(10000).default(0)
}).strict();

function validateEducationDates(value: {
  startDate?: string | null;
  endDate?: string | null;
}, context: z.RefinementCtx) {
  if (value.startDate && value.endDate && value.endDate < value.startDate) {
    context.addIssue({ code: "custom", path: ["endDate"], message: "End date cannot be earlier than start date." });
  }
}

export const portfolioEducationInputSchema = portfolioEducationFieldsSchema.superRefine(validateEducationDates);
export const updatePortfolioEducationInputSchema = portfolioEducationFieldsSchema.partial().strict().superRefine(validateEducationDates);

export const portfolioSkillInputSchema = z.object({
  name: z.string().trim().min(1).max(100),
  category: z.string().trim().min(1).max(80),
  proficiency: z.enum(["proficient", "working_knowledge", "currently_learning"]).default("working_knowledge"),
  sortOrder: z.number().int().min(0).max(10000).default(0)
}).strict();

export const portfolioSocialLinkInputSchema = z.object({
  platform: z.string().trim().min(1).max(60),
  label: nullableText(80),
  url: httpUrl,
  sortOrder: z.number().int().min(0).max(10000).default(0)
}).strict();

export const portfolioPageInputSchema = z.object({
  title: z.string().trim().min(1).max(120),
  slug,
  pageType: z.enum(["home", "about", "projects", "resume", "contact", "custom"]).default("custom"),
  description: nullableText(320),
  isVisible: z.boolean().default(true),
  sortOrder: z.number().int().min(0).max(10000).default(0)
}).strict();

const portfolioSectionFieldsSchema = z.object({
  pageId: z.string().uuid(),
  sectionKey: z.string().trim().min(1).max(80).regex(/^[a-z][a-z0-9_-]*$/),
  sectionType: z.enum(["hero", "about", "featured_projects", "projects_grid", "experience", "education", "skills", "services", "social_links", "contact_cta", "faq"]),
  config: z.record(z.string(), z.unknown()).default({}),
  isVisible: z.boolean().default(true),
  sortOrder: z.number().int().min(0).max(10000).default(0)
}).strict();

function validateSectionConfig(value: { config?: Record<string, unknown> }, context: z.RefinementCtx) {
  if (value.config && new TextEncoder().encode(JSON.stringify(value.config)).byteLength > 32768) {
    context.addIssue({ code: "custom", path: ["config"], message: "Section configuration exceeds 32 KB." });
  }
}

export const portfolioSectionInputSchema = portfolioSectionFieldsSchema.superRefine(validateSectionConfig);
export const updatePortfolioSectionInputSchema = portfolioSectionFieldsSchema.partial().strict().superRefine(validateSectionConfig);

export const updatePortfolioProfileInputSchema = portfolioProfileInputSchema.partial().strict();
export const updatePortfolioProjectInputSchema = portfolioProjectInputSchema.partial().strict();
export const updatePortfolioSkillInputSchema = portfolioSkillInputSchema.partial().strict();
export const updatePortfolioSocialLinkInputSchema = portfolioSocialLinkInputSchema.partial().strict();
export const updatePortfolioPageInputSchema = portfolioPageInputSchema.partial().strict();
