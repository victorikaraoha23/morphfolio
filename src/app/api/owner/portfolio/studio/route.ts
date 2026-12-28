import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, inArray, or } from "drizzle-orm";

import { getOwnerSession } from "@/lib/auth/session";
import { getDatabase } from "@/lib/db";
import {
  portfolioEducations, portfolioExperiences, portfolioProfiles,
  portfolioProjects, portfolioRevisions, portfolioSkills, portfolioSocialLinks
} from "@/lib/db/cms-schema";
import { projectContentVersions, projects as githubProjects, repositories } from "@/lib/db/schema";
import { getPortfolioForWorkspace } from "@/lib/cms/access";
import { createAiInputHash, reserveAiGeneration, completeAiGeneration } from "@/lib/ai/usage";
import { getSafeAiErrorCode } from "@/lib/ai/error-code.mjs";
import { isSameOriginRequest } from "@/lib/security/request-origin.mjs";
import { portfolioSiteStudioInputSchema } from "@/modules/intelligence/portfolio-site-draft";
import { createPortfolioGenerationJob, getLatestActivePortfolioGenerationJob, getPortfolioGenerationJobByIdempotencyKey, attachPortfolioGenerationUsageEvent, failQueuedPortfolioGenerationJob, enqueuePortfolioGenerationJob } from "@/lib/jobs/portfolio-generation";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: NextRequest) {
  const session = await getOwnerSession();
  if (!session?.workspaceId) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const workspaceId = session.workspaceId;
  if (!isSameOriginRequest(request.headers.get("origin"), request.nextUrl.origin)) {
    return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  }
  const parsed = portfolioSiteStudioInputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Your design request is too long or invalid." }, { status: 400 });

  const portfolio = await getPortfolioForWorkspace(workspaceId);
  if (!portfolio) return NextResponse.json({ error: "Portfolio is not configured." }, { status: 404 });
  const db = getDatabase();
  let usageEventId: string | undefined;
  let generationJobId: string | undefined;

  try {
    const [profileRecord] = await db.select({
      displayName: portfolioProfiles.displayName, headline: portfolioProfiles.headline,
      biography: portfolioProfiles.biography, location: portfolioProfiles.location, avatarUrl: portfolioProfiles.avatarUrl,
      contactEmail: portfolioProfiles.contactEmail, availability: portfolioProfiles.availability
    }).from(portfolioProfiles).where(and(
      eq(portfolioProfiles.portfolioId, portfolio.id), eq(portfolioProfiles.workspaceId, workspaceId)
    )).limit(1);
    const projects = await db.select({
      sourceProjectId: portfolioProjects.sourceProjectId,
      title: portfolioProjects.title, slug: portfolioProjects.slug, summary: portfolioProjects.summary,
      description: portfolioProjects.description, category: portfolioProjects.category,
      status: portfolioProjects.status, technologies: portfolioProjects.technologies, imageUrl: portfolioProjects.imageUrl,
      demoUrl: portfolioProjects.demoUrl, sourceUrl: portfolioProjects.sourceUrl, featured: portfolioProjects.featured
    }).from(portfolioProjects).where(and(
      eq(portfolioProjects.portfolioId, portfolio.id), eq(portfolioProjects.workspaceId, workspaceId)
    )).orderBy(asc(portfolioProjects.sortOrder));
    const sourceProjectIds = projects.map((project) => project.sourceProjectId).filter((id): id is string => Boolean(id));
    const repositoryProfiles = sourceProjectIds.length ? await db.select({
      projectId: githubProjects.id,
      repositoryFullName: repositories.fullName,
      repositoryUrl: repositories.htmlUrl,
      repositoryDescription: repositories.description,
      repositoryHomepage: repositories.homepage,
      defaultBranch: repositories.defaultBranch,
      repositoryVisibility: repositories.visibility,
      projectProfile: projectContentVersions.content,
      evidenceReferences: projectContentVersions.evidenceReferences,
      sourceCommitSha: projectContentVersions.sourceCommitSha,
      versionNumber: projectContentVersions.versionNumber
    }).from(githubProjects)
      .innerJoin(repositories, and(
        eq(repositories.id, githubProjects.repositoryId),
        eq(repositories.workspaceId, workspaceId),
        or(eq(repositories.visibility, "public"), eq(repositories.privateAnalysisOptIn, true)),
        eq(repositories.isAccessible, true), eq(repositories.isDeleted, false), eq(repositories.isDisabled, false),
        eq(repositories.ownerExcluded, false), eq(repositories.analysisEnabled, true)
      ))
      .leftJoin(projectContentVersions, and(
        eq(projectContentVersions.id, githubProjects.currentPublishedVersionId),
        eq(projectContentVersions.projectId, githubProjects.id),
        eq(projectContentVersions.workspaceId, workspaceId),
        eq(projectContentVersions.status, "published")
      ))
      .where(and(eq(githubProjects.workspaceId, workspaceId), inArray(githubProjects.id, sourceProjectIds))) : [];
    const evidenceByProjectId = new Map<string, (typeof repositoryProfiles)[number]>();
    for (const evidence of repositoryProfiles) {
      if (!evidenceByProjectId.has(evidence.projectId)) evidenceByProjectId.set(evidence.projectId, evidence);
    }
    const projectContext = projects.map(({ sourceProjectId, ...project }) => {
      const evidence = sourceProjectId ? evidenceByProjectId.get(sourceProjectId) : undefined;
      return {
        ...project,
        githubSource: evidence ? {
          repository: {
            fullName: evidence.repositoryFullName,
            url: evidence.repositoryUrl,
            description: evidence.repositoryDescription,
            homepage: evidence.repositoryHomepage,
            defaultBranch: evidence.defaultBranch,
            visibility: evidence.repositoryVisibility
          },
          approvedProjectProfile: evidence.projectProfile,
          selectedEvidenceReferences: evidence.evidenceReferences,
          sourceCommitSha: evidence.sourceCommitSha
        } : null
      };
    });
    const [experiences, educations, skills, socialLinks] = await Promise.all([
      db.select({ role: portfolioExperiences.role, organization: portfolioExperiences.organization, description: portfolioExperiences.description, location: portfolioExperiences.location, startDate: portfolioExperiences.startDate, endDate: portfolioExperiences.endDate, isCurrent: portfolioExperiences.isCurrent }).from(portfolioExperiences).where(and(eq(portfolioExperiences.portfolioId, portfolio.id), eq(portfolioExperiences.workspaceId, workspaceId))).orderBy(asc(portfolioExperiences.sortOrder)),
      db.select({ institution: portfolioEducations.institution, qualification: portfolioEducations.qualification, fieldOfStudy: portfolioEducations.fieldOfStudy, description: portfolioEducations.description, credentialUrl: portfolioEducations.credentialUrl, startDate: portfolioEducations.startDate, endDate: portfolioEducations.endDate }).from(portfolioEducations).where(and(eq(portfolioEducations.portfolioId, portfolio.id), eq(portfolioEducations.workspaceId, workspaceId))).orderBy(asc(portfolioEducations.sortOrder)),
      db.select({ name: portfolioSkills.name, category: portfolioSkills.category, proficiency: portfolioSkills.proficiency }).from(portfolioSkills).where(and(eq(portfolioSkills.portfolioId, portfolio.id), eq(portfolioSkills.workspaceId, workspaceId))).orderBy(asc(portfolioSkills.sortOrder)),
      db.select({ platform: portfolioSocialLinks.platform, label: portfolioSocialLinks.label, url: portfolioSocialLinks.url }).from(portfolioSocialLinks).where(and(eq(portfolioSocialLinks.portfolioId, portfolio.id), eq(portfolioSocialLinks.workspaceId, workspaceId))).orderBy(asc(portfolioSocialLinks.sortOrder))
    ]);
    // A first-time user can start from a brief alone. Seed only the verified
    // GitHub login as an editable display-name default so the saved revision
    // can render it; do not invent any other profile facts.
    if (!profileRecord) {
      await db.insert(portfolioProfiles).values({
        portfolioId: portfolio.id,
        workspaceId,
        displayName: session.login
      }).onConflictDoNothing();
    }
    const [storedProfile] = profileRecord ? [profileRecord] : await db.select({
      displayName: portfolioProfiles.displayName, headline: portfolioProfiles.headline,
      biography: portfolioProfiles.biography, location: portfolioProfiles.location, avatarUrl: portfolioProfiles.avatarUrl,
      contactEmail: portfolioProfiles.contactEmail, availability: portfolioProfiles.availability
    }).from(portfolioProfiles).where(and(
      eq(portfolioProfiles.portfolioId, portfolio.id), eq(portfolioProfiles.workspaceId, workspaceId)
    )).limit(1);
    const profile = storedProfile ?? {
      displayName: session.login,
      headline: null,
      biography: null,
      location: null,
      avatarUrl: null,
      contactEmail: null,
      availability: null
    };

    const context = {
      portfolio: { name: portfolio.name },
      profile: profile ? {
        ...profile,
        contactUrl: profile.contactEmail ? `mailto:${profile.contactEmail}` : null
      } : null,
      projects: projectContext, experiences, educations, skills, socialLinks
    };
    const storedSiteDesign = (portfolio.settings as Record<string, unknown> | null)?.siteDesign;
    const existingGeneratedDesign = storedSiteDesign && typeof storedSiteDesign === "object" && "pages" in storedSiteDesign ? storedSiteDesign : null;
    const creativeVariationSeed = existingGeneratedDesign ? null : randomUUID();
    const existingJob = await getPortfolioGenerationJobByIdempotencyKey(parsed.data.idempotencyKey, workspaceId);
    if (existingJob) {
      if (existingJob.portfolioId !== portfolio.id) return NextResponse.json({ error: "This request key is already in use." }, { status: 409 });
      return NextResponse.json({ jobId: existingJob.id, status: existingJob.status }, { status: 202, headers: { "Cache-Control": "private, no-store" } });
    }
    const activeJob = await getLatestActivePortfolioGenerationJob(workspaceId, portfolio.id);
    if (activeJob) {
      return NextResponse.json({ error: "A portfolio generation is already running. Refresh the studio to follow its progress." }, { status: 409, headers: { "Cache-Control": "private, no-store" } });
    }

    const reservation = await reserveAiGeneration({
      workspaceId,
      feature: "portfolio_profile",
      inputHash: createAiInputHash({ instruction: parsed.data.instruction, conversation: parsed.data.conversation, context, existingDesign: storedSiteDesign })
    });
    if (!reservation.allowed) {
      return NextResponse.json({
        error: reservation.reason === "monthly_limit"
          ? "Your monthly AI limit has been reached. Try again next month."
          : reservation.reason === "rate_limit"
            ? "Too many portfolio generations were started recently. Wait a few minutes before trying again."
            : "This portfolio was generated recently. Wait a few minutes before trying again.",
        code: reservation.reason === "monthly_limit" ? "ai_monthly_limit_reached" : reservation.reason === "rate_limit" ? "ai_generation_rate_limited" : "ai_generation_cooldown"
      }, { status: 429, headers: { "Cache-Control": "private, no-store" } });
    }
    usageEventId = reservation.eventId;

    const [latestRevision] = await db.select({ revisionNumber: portfolioRevisions.revisionNumber })
      .from(portfolioRevisions).where(and(eq(portfolioRevisions.portfolioId, portfolio.id), eq(portfolioRevisions.workspaceId, workspaceId)))
      .orderBy(desc(portfolioRevisions.revisionNumber)).limit(1);
    const snapshot = {
      expectedRevisionNumber: latestRevision?.revisionNumber ?? 0,
      context,
      existingGeneratedDesign: existingGeneratedDesign as Record<string, unknown> | null,
      creativeVariationSeed,
      instruction: parsed.data.instruction,
      usageEventId
    };
    if (new TextEncoder().encode(JSON.stringify(snapshot)).byteLength > 450_000) {
      await completeAiGeneration(usageEventId, workspaceId, "failed", "portfolio_generation_input_too_large");
      return NextResponse.json({ error: "Your portfolio source data is too large to process in one generation. Reduce the number of imported records and try again." }, { status: 413 });
    }

    const created = await createPortfolioGenerationJob({
      portfolioId: portfolio.id,
      workspaceId,
      idempotencyKey: parsed.data.idempotencyKey,
      inputSnapshot: snapshot,
      conversation: parsed.data.conversation
    });
    if (!created.created) {
      await completeAiGeneration(usageEventId, workspaceId, "failed", "portfolio_generation_duplicate_request");
      return NextResponse.json({ jobId: created.job.id, status: created.job.status }, { status: 202, headers: { "Cache-Control": "private, no-store" } });
    }
    generationJobId = created.job.id;
    if (!await attachPortfolioGenerationUsageEvent(created.job.id, workspaceId, usageEventId)) {
      await failQueuedPortfolioGenerationJob(created.job.id, workspaceId, "portfolio_generation_reservation_failed");
      await completeAiGeneration(usageEventId, workspaceId, "failed", "portfolio_generation_reservation_failed");
      return NextResponse.json({ error: "MorphFolio could not reserve this generation. Please try again." }, { status: 503 });
    }
    await enqueuePortfolioGenerationJob(created.job.id);
    return NextResponse.json({ jobId: created.job.id, status: "queued" }, { status: 202, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof Error && error.message === "portfolio_generation_already_active") {
      if (usageEventId) await completeAiGeneration(usageEventId, workspaceId, "failed", "portfolio_generation_duplicate_request").catch(() => undefined);
      return NextResponse.json(
        { error: "A portfolio generation is already running. Refresh the studio to follow its progress." },
        { status: 409, headers: { "Cache-Control": "private, no-store" } }
      );
    }
    const code = getSafeAiErrorCode(error);
    if (generationJobId) await failQueuedPortfolioGenerationJob(generationJobId, workspaceId, code).catch(() => false);
    if (usageEventId) await completeAiGeneration(usageEventId, workspaceId, "failed", code).catch(() => undefined);
    console.error("[portfolio-site-studio]", { code, workspaceId: workspaceId });
    const message = code === "ai_invalid_structured_output"
      ? "The AI returned an incomplete website. Your previous version is safe. Try again; if this keeps happening, use a shorter design instruction."
      : code === "ai_provider_timeout"
        ? "The AI took too long to finish. Your previous version is safe. Try again in a moment."
        : code === "ai_provider_rate_limited"
          ? "The AI service is busy right now. Your previous version is safe. Try again shortly."
          : code === "ai_provider_unavailable"
            ? "The AI service is temporarily unavailable. Your previous version is safe. Try again shortly."
            : "MorphFolio could not finish building your portfolio. Your previously saved version is still available. Try again shortly.";
    return NextResponse.json({ error: message, code, retryable: true }, { status: 503, headers: { "Cache-Control": "private, no-store" } });
  }
}
