import { timingSafeEqual } from "node:crypto";
import { inflateRawSync } from "node:zlib";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { portfolioSnapshotSchema } from "@/lib/cms/snapshot";
import { getSafeAiErrorCode } from "@/lib/ai/error-code.mjs";
import {
  generatePortfolioPage,
  generatePortfolioPlan,
  generatePortfolioStyles,
  repairPortfolioDesign,
  type PortfolioGenerationSnapshot
} from "@/lib/jobs/portfolio-generation-pipeline";
import { inspectAiAuthoredDesign, validateAiAuthoredDocument } from "@/lib/templates/ai-authored-site";
import { renderFolioEditorial } from "@/lib/templates/folio-editorial";
import { portfolioSiteDesignSchema, portfolioSitePlanSchema } from "@/modules/intelligence/portfolio-site-draft";

export const runtime = "nodejs";
export const maxDuration = 60;

const WORKSPACE_ID = "preview-ai-generation-smoke";\nconst generatedPageSchema = z.object({ slug: z.string(), title: z.string(), description: z.string(), markup: z.string() }).strict();

const snapshot: PortfolioGenerationSnapshot = {
  context: {
    portfolio: { name: "Ada Okafor" },
    profile: {
      displayName: "Ada Okafor",
      headline: "Frontend engineer focused on accessible digital services",
      biography: "Builds clear, inclusive web experiences with React and TypeScript.",
      location: "Lagos, Nigeria",
      avatarUrl: null,
      contactEmail: null,
      availability: "Open to opportunities"
    },
    projects: [{
      title: "Civic Services Dashboard",
      slug: "civic-services-dashboard",
      summary: "An accessible dashboard that helps residents navigate local public services.",
      description: "A responsive interface that organizes service information into clear tasks and status views, with keyboard navigation and accessible interaction patterns.",
      category: "Web application",
      status: "Completed",
      technologies: ["React", "TypeScript", "CSS", "Accessibility"],
      imageUrl: null,
      demoUrl: null,
      sourceUrl: null,
      featured: true
    }],
    skills: [
      { name: "React", category: "Frontend", proficiency: "Advanced" },
      { name: "TypeScript", category: "Languages", proficiency: "Advanced" },
      { name: "Accessibility", category: "Engineering", proficiency: "Advanced" }
    ],
    experiences: [],
    educations: [],
    socialLinks: []
  },
  existingGeneratedDesign: null,
  creativeVariationSeed: "morphfolio-preview-smoke-2026-12-28",
  instruction: "Create a distinctive, professional portfolio for this frontend engineer. Keep the site focused on the verified civic services project, accessibility, and the supplied skills. Do not invent employers, metrics, or extra projects.",
  conversation: []
};

function authorized(request: NextRequest) {
  if (process.env.VERCEL_ENV !== "preview") return false;
  const expected = process.env.AI_SMOKE_TEST_TOKEN ?? "";
  const provided = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? request.nextUrl.searchParams.get("token") ?? "";
  if (!expected || !provided || expected.length !== provided.length) return false;
  return timingSafeEqual(Buffer.from(expected), Buffer.from(provided));
}

function buildPreviewSnapshot(design?: unknown) {
  const context = snapshot.context;
  return portfolioSnapshotSchema.parse({
    schemaVersion: 1,
    locale: "en",
    lastSyncedAt: null,
    portfolio: { name: context.portfolio.name, slug: null },
    ...(design ? { design } : {}),
    profile: context.profile,
    projects: context.projects.map((item, index) => ({ ...item, sortOrder: index })),
    experiences: context.experiences.map((item, index) => ({ ...item, sortOrder: index })),
    educations: context.educations.map((item, index) => ({ ...item, sortOrder: index })),
    skills: context.skills.map((item, index) => ({ ...item, sortOrder: index })),
    socialLinks: context.socialLinks.map((item, index) => ({ ...item, sortOrder: index })),
    pages: []
  });
}

async function runStage(body: Record<string, unknown>) {
  try {
    const retryAttempt = body.retryAttempt === 2 ? 2 : 1;

    if (body.stage === "plan") {
      const plan = await generatePortfolioPlan(snapshot, WORKSPACE_ID, retryAttempt);
      return NextResponse.json({ plan }, { headers: { "Cache-Control": "no-store" } });
    }

    if (body.stage === "page") {
      const plan = portfolioSitePlanSchema.parse(body.plan);
      const pageSlug = typeof body.pageSlug === "string" ? body.pageSlug : "home";
      const page = await generatePortfolioPage(snapshot, plan, pageSlug, WORKSPACE_ID, retryAttempt);
      return NextResponse.json({ page }, { headers: { "Cache-Control": "no-store" } });
    }

    if (body.stage === "css") {
      const plan = portfolioSitePlanSchema.parse(body.plan);
      const pages = z.array(generatedPageSchema).parse(body.pages);
      const css = await generatePortfolioStyles(snapshot, plan, pages, WORKSPACE_ID, retryAttempt);
      return NextResponse.json({ css }, { headers: { "Cache-Control": "no-store" } });
    }

    if (body.stage === "repair") {
      const design = portfolioSiteDesignSchema.parse(body.design);
      const diagnostics = Array.isArray(body.diagnostics)
        ? body.diagnostics.filter((item): item is string => typeof item === "string").slice(0, 20)
        : [];
      const repairedDesign = await repairPortfolioDesign(snapshot, design, diagnostics, WORKSPACE_ID, retryAttempt);
      return NextResponse.json({ design: repairedDesign }, { headers: { "Cache-Control": "no-store" } });
    }

    if (body.stage === "validate") {
      const design = portfolioSiteDesignSchema.parse(body.design);
      const classNames = Array.isArray(body.classNames)
        ? body.classNames.filter((item): item is string => typeof item === "string")
        : [];
      const qualityFindings = inspectAiAuthoredDesign(design, { classNames });
      validateAiAuthoredDocument(design.pages, design.css);
      const rendered = renderFolioEditorial(buildPreviewSnapshot(design));
      const htmlFiles = Object.entries(rendered.files).filter(([filename]) => filename.endsWith(".html"));
      const checks = htmlFiles.map(([filename, html]) => ({
        filename,
        bytes: html.length,
        hasDoctype: /<!doctype html/i.test(html),
        hasMain: /<main\b/i.test(html),
        hasH1: /<h1\b/i.test(html)
      }));
      const passed = qualityFindings.length === 0
        && htmlFiles.length === design.pages.length
        && checks.every((item) => item.bytes > 800 && item.hasDoctype && item.hasMain && item.hasH1);
      return NextResponse.json({
        ok: passed,
        title: design.title,
        pageCount: design.pages.length,
        pages: design.pages.map(({ slug, title, markup }) => ({ slug, title, markupBytes: markup.length })),
        cssBytes: design.css.length,
        qualityFindings,
        renderedFiles: checks
      }, { status: passed ? 200 : 422, headers: { "Cache-Control": "no-store" } });
    }

    return NextResponse.json({ error: "Unknown smoke stage." }, { status: 400 });
  } catch (error) {
    const code = getSafeAiErrorCode(error);
    console.error("[preview-ai-smoke] failed", { code, errorName: error instanceof Error ? error.name : "UnknownError" });
    return NextResponse.json({ error: "Preview AI smoke stage failed.", code }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}

function parseObject(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

export async function GET(request: NextRequest) {
  if (!authorized(request)) return new NextResponse(null, { status: 404 });
  const encoded = request.nextUrl.searchParams.get("payload");
  if (!encoded) return NextResponse.json({ error: "Missing smoke payload." }, { status: 400 });
  try {
    const parsed = parseObject(JSON.parse(inflateRawSync(Buffer.from(encoded, "base64url")).toString("utf8")));
    if (!parsed) return NextResponse.json({ error: "Invalid smoke payload." }, { status: 400 });
    return await runStage(parsed);
  } catch {
    return NextResponse.json({ error: "Invalid compressed smoke payload." }, { status: 400 });
  }
}

export async function POST(request: NextRequest) {
  if (!authorized(request)) return new NextResponse(null, { status: 404 });
  try {
    const parsed = parseObject(await request.json());
    if (!parsed) return NextResponse.json({ error: "Invalid smoke request." }, { status: 400 });
    return await runStage(parsed);
  } catch {
    return NextResponse.json({ error: "Invalid smoke request." }, { status: 400 });
  }
}
