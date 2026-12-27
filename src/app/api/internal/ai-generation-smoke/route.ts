import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAnalysisFallbackModelId, getAnalysisModelId } from "@/lib/ai/openrouter";
import { getSafeAiErrorCode } from "@/lib/ai/error-code.mjs";
import {
  generatePortfolioPage,
  generatePortfolioPlan,
  generatePortfolioStyles,
  repairPortfolioDesign,
  type PortfolioGenerationSnapshot
} from "@/lib/jobs/portfolio-generation-pipeline";
import { inspectAiAuthoredDesign, renderAiAuthoredDocument } from "@/lib/templates/ai-authored-site";
import { portfolioSnapshotSchema } from "@/lib/cms/snapshot";
import { portfolioSiteDesignSchema, portfolioSitePlanSchema } from "@/modules/intelligence/portfolio-site-draft";

export const runtime = "nodejs";
export const maxDuration = 60;

const requestSchema = z.object({
  stage: z.enum(["plan", "page", "css", "qa", "repair"]),
  attempt: z.number().int().min(1).max(2).default(1),
  plan: z.unknown().optional(),
  pageSlug: z.string().optional(),
  pages: z.array(z.unknown()).optional(),
  css: z.string().optional(),
  design: z.unknown().optional(),
  diagnostics: z.array(z.string()).max(40).optional()
}).strict();

const context: PortfolioGenerationSnapshot["context"] = {
  portfolio: { name: "MorphFolio Generation QA" },
  profile: {
    displayName: "Alex Morgan",
    headline: "Frontend engineer focused on civic technology",
    biography: "I build accessible interfaces that make complex public information easier to use.",
    location: "London, UK",
    avatarUrl: null,
    contactEmail: "alex@example.test",
    availability: "Available for selected collaborations"
  },
  projects: [
    {
      title: "Civic Map", slug: "civic-map", summary: "An open-data map for local communities.",
      description: "A responsive map interface that helps residents explore public datasets.",
      category: "Civic technology", status: "Completed", technologies: ["React", "TypeScript"],
      imageUrl: null, demoUrl: "https://example.test/civic-map", sourceUrl: "https://github.com/alexmorgan/civic-map", featured: true
    },
    {
      title: "Signal UI", slug: "signal-ui", summary: "A reusable accessible component library.",
      description: "A small design system focused on keyboard interaction and clear states.",
      category: "Design systems", status: "In progress", technologies: ["TypeScript", "CSS"],
      imageUrl: null, demoUrl: null, sourceUrl: "https://github.com/alexmorgan/signal-ui", featured: false
    }
  ],
  skills: [
    { name: "React", category: "Frontend", proficiency: "Advanced" },
    { name: "TypeScript", category: "Language", proficiency: "Advanced" },
    { name: "Accessibility", category: "Practice", proficiency: "Strong" }
  ],
  experiences: [{
    role: "Frontend Engineer", organization: "Northstar Studio",
    description: "Built accessible interfaces for public-interest products.", location: "London",
    startDate: "2023-01", endDate: "2025-06", isCurrent: false
  }],
  educations: [{
    institution: "University of Leeds", qualification: "BSc", fieldOfStudy: "Computer Science",
    description: "Focused on software engineering and human-computer interaction.",
    credentialUrl: null, startDate: "2019", endDate: "2022"
  }],
  socialLinks: [
    { platform: "GitHub", label: "Code", url: "https://github.com/alexmorgan" },
    { platform: "LinkedIn", label: "Profile", url: "https://linkedin.com/in/alexmorgan" }
  ]
};

const snapshot: PortfolioGenerationSnapshot = {
  context,
  existingGeneratedDesign: null,
  creativeVariationSeed: "morphfolio-preview-smoke-20261227",
  instruction: "Create a polished, original one-page portfolio. Preserve every supplied fact and use a distinctive editorial design.",
  conversation: []
};

function authorized(request: NextRequest) {
  if (process.env.VERCEL_ENV !== "preview") return false;
  const expected = process.env.AI_SMOKE_TEST_TOKEN ?? "";
  const provided = request.headers.get("x-ai-smoke-token") ?? "";
  if (expected.length < 32 || provided.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(expected), Buffer.from(provided));
}

function previewSnapshot(design?: z.infer<typeof portfolioSiteDesignSchema>) {
  return portfolioSnapshotSchema.parse({
    schemaVersion: 1,
    locale: "en",
    lastSyncedAt: null,
    portfolio: { name: context.portfolio.name, slug: null },
    ...(design ? { design } : {}),
    profile: context.profile,
    projects: context.projects.map((item, sortOrder) => ({ ...item, sortOrder })),
    experiences: context.experiences.map((item, sortOrder) => ({ ...item, sortOrder })),
    educations: context.educations.map((item, sortOrder) => ({ ...item, sortOrder })),
    skills: context.skills.map((item, sortOrder) => ({ ...item, sortOrder })),
    socialLinks: context.socialLinks.map((item, sortOrder) => ({ ...item, sortOrder })),
    pages: []
  });
}

export async function POST(request: NextRequest) {
  if (!authorized(request)) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const raw = await request.text();
  if (new TextEncoder().encode(raw).byteLength > 120_000) return NextResponse.json({ error: "Request too large." }, { status: 413 });
  let body: unknown;
  try { body = JSON.parse(raw); } catch { return NextResponse.json({ error: "Invalid smoke-test request." }, { status: 400 }); }
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid smoke-test request." }, { status: 400 });
  const input = parsed.data;
  const workspaceId = "preview-ai-generation-smoke";
  const model = input.attempt === 1 ? getAnalysisModelId() : getAnalysisFallbackModelId();

  try {
    if (input.stage === "plan") {
      const plan = await generatePortfolioPlan(snapshot, workspaceId, input.attempt);
      return NextResponse.json({ ok: true, stage: input.stage, attempt: input.attempt, model, plan });
    }
    const plan = portfolioSitePlanSchema.parse(input.plan);
    if (input.stage === "page") {
      if (!input.pageSlug) return NextResponse.json({ error: "Missing page slug." }, { status: 400 });
      const page = await generatePortfolioPage(snapshot, plan, input.pageSlug, workspaceId, input.attempt);
      return NextResponse.json({ ok: true, stage: input.stage, attempt: input.attempt, model, page });
    }
    if (input.stage === "css") {
      const pages = z.array(z.object({ slug: z.string(), title: z.string(), description: z.string(), markup: z.string() })).parse(input.pages);
      const css = await generatePortfolioStyles(snapshot, plan, pages, workspaceId, input.attempt);
      return NextResponse.json({ ok: true, stage: input.stage, attempt: input.attempt, model, css });
    }
    if (input.stage === "repair") {
      const design = portfolioSiteDesignSchema.parse(input.design);
      const diagnostics = z.array(z.string()).max(40).parse(input.diagnostics);
      const repaired = await repairPortfolioDesign(snapshot, design, diagnostics, workspaceId, input.attempt);
      return NextResponse.json({ ok: true, stage: "repair", attempt: input.attempt, model, design: repaired });
    }
    const pages = z.array(z.object({ slug: z.string(), title: z.string(), description: z.string(), markup: z.string() })).parse(input.pages);
    const design = portfolioSiteDesignSchema.parse({ title: plan.title, description: plan.description, pages, css: input.css, missingInformation: plan.missingInformation });
    const findings = inspectAiAuthoredDesign(design, { classNames: plan.classNames });
    if (findings.length) return NextResponse.json({ ok: false, stage: "qa", findings }, { status: 422 });
    const rendered = renderAiAuthoredDocument(previewSnapshot(design), design);
    return NextResponse.json({
      ok: true, stage: "qa", model, pageCount: rendered.pages.length,
      htmlBytes: rendered.pages.reduce((sum, page) => sum + page.markup.length, 0),
      cssBytes: rendered.css.length, findings
    });
  } catch (error) {
    return NextResponse.json({ ok: false, stage: input.stage, attempt: input.attempt, model, errorCode: getSafeAiErrorCode(error) }, { status: 502 });
  }
}
