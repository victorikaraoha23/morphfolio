import "server-only";

import { createHash } from "node:crypto";
import { and, asc, eq, gte, inArray, sql } from "drizzle-orm";
import { z } from "zod";

import { getDatabase } from "@/lib/db";
import {
  portfolioEducations,
  portfolioExperiences,
  portfolioPages,
  portfolioProfiles,
  portfolioProjects,
  portfolioRevisions,
  portfolioSections,
  portfolioSkills,
  portfolioSocialLinks
} from "@/lib/db/cms-schema";
import { portfolios } from "@/lib/db/saas-schema";
import { portfolioGenerationJobs, projects, repositories } from "@/lib/db/schema";

const nullableString = z.string().nullable();

export const portfolioSnapshotSchema = z.object({
  schemaVersion: z.number().int().positive(),
  locale: z.enum(["en", "fr", "es"]).default("en"),
  lastSyncedAt: nullableString.default(null),
  portfolio: z.object({
    name: z.string(),
    slug: nullableString
  }).strict(),
  design: z.union([
    z.object({
      title: z.string().trim().min(1).max(120),
      description: z.string().trim().min(1).max(320),
      pages: z.array(z.object({
        slug: z.string().trim().min(1).max(64).regex(/^(home|[a-z0-9]+(?:-[a-z0-9]+)*)$/),
        title: z.string().trim().min(1).max(120),
        description: z.string().trim().min(1).max(320),
        markup: z.string().trim().min(1).max(48_000)
      }).strict()).min(1).max(5),
      css: z.string().trim().max(32_000),
      missingInformation: z.array(z.string().trim().min(1).max(160)).max(8)
    }).strict(),
  z.object({
    theme: z.enum(["editorial", "minimal", "bold", "technical", "warm"]),
    accent: z.enum(["pink", "blue", "teal", "violet", "amber", "coral"]),
    layout: z.enum(["editorial", "centered", "split"]),
    style: z.enum(["editorial", "studio", "brutalist", "minimal", "dark", "technical", "playful", "luxury"]).default("editorial"),
    typography: z.enum(["modern", "editorial", "geometric", "mono"]).default("modern"),
    heroStyle: z.enum(["statement", "split", "centered", "banner"]).default("statement"),
    projectStyle: z.enum(["cards", "feature", "list", "showcase"]).default("cards"),
    surfaceStyle: z.enum(["flat", "bordered", "elevated", "glass"]).default("bordered"),
    density: z.enum(["airy", "balanced", "compact"]).default("airy"),
    background: z.enum(["solid", "gradient", "grid", "glow"]).default("solid"),
    heroHeadline: z.string().trim().min(1).max(180),
    heroBiography: z.string().trim().min(1).max(1800)
  }).strict(),
  ]).optional(),
  profile: z.object({
    displayName: z.string(),
    headline: nullableString,
    biography: nullableString,
    location: nullableString,
    avatarUrl: nullableString,
    contactEmail: nullableString,
    availability: nullableString
  }).strict().nullable(),
  projects: z.array(z.object({
    title: z.string(),
    slug: z.string(),
    summary: nullableString,
    description: nullableString,
    category: nullableString,
    status: z.string(),
    technologies: z.array(z.string()),
    imageUrl: nullableString,
    demoUrl: nullableString,
    sourceUrl: nullableString,
    featured: z.boolean(),
    sortOrder: z.number().int()
  }).strict()),
  experiences: z.array(z.object({
    organization: z.string(),
    role: z.string(),
    description: nullableString,
    location: nullableString,
    startDate: nullableString,
    endDate: nullableString,
    isCurrent: z.boolean(),
    sortOrder: z.number().int()
  }).strict()),
  educations: z.array(z.object({
    institution: z.string(),
    qualification: z.string(),
    fieldOfStudy: nullableString,
    description: nullableString,
    startDate: nullableString,
    endDate: nullableString,
    credentialUrl: nullableString,
    sortOrder: z.number().int()
  }).strict()),
  skills: z.array(z.object({
    name: z.string(),
    category: z.string(),
    proficiency: z.string(),
    sortOrder: z.number().int()
  }).strict()),
  socialLinks: z.array(z.object({
    platform: z.string(),
    label: nullableString,
    url: z.string(),
    sortOrder: z.number().int()
  }).strict()),
  pages: z.array(z.object({
    title: z.string(),
    slug: z.string(),
    pageType: z.string(),
    description: nullableString,
    sortOrder: z.number().int(),
    sections: z.array(z.object({
      sectionKey: z.string(),
      sectionType: z.string(),
      config: z.record(z.string(), z.unknown()),
      sortOrder: z.number().int()
    }).strict())
  }).strict())
}).strict();

export type PortfolioSnapshot = z.infer<typeof portfolioSnapshotSchema>;

export class PortfolioNotFoundError extends Error {
  constructor() {
    super("Portfolio was not found in the authenticated workspace.");
    this.name = "PortfolioNotFoundError";
  }
}

export class PortfolioRevisionConflictError extends Error {
  constructor(readonly currentRevisionNumber: number) {
    super("Portfolio content changed since it was loaded. Refresh before saving a new revision.");
    this.name = "PortfolioRevisionConflictError";
  }
}

export interface CreatePortfolioRevisionInput {
  portfolioId: string;
  workspaceId: string;
  expectedRevisionNumber: number;
  createdByUserId?: string | null;
  generationJobId?: string;
  designOverride?: Record<string, unknown>;
  generationWorkerId?: string;
}

export async function createPortfolioRevision(input: CreatePortfolioRevisionInput) {
  if (!Number.isInteger(input.expectedRevisionNumber) || input.expectedRevisionNumber < 0) {
    throw new TypeError("expectedRevisionNumber must be a non-negative integer.");
  }

  const db = getDatabase();

  return db.transaction(async (tx) => {
    const [portfolio] = await tx
      .select({
        id: portfolios.id,
        workspaceId: portfolios.workspaceId,
        name: portfolios.name,
        slug: portfolios.slug,
        contentSchemaVersion: portfolios.contentSchemaVersion,
        settings: portfolios.settings
      })
      .from(portfolios)
      .where(and(
        eq(portfolios.id, input.portfolioId),
        eq(portfolios.workspaceId, input.workspaceId)
      ))
      .for("update");

    if (!portfolio) throw new PortfolioNotFoundError();

    if (input.generationJobId) {
      const [existingRevision] = await tx.select().from(portfolioRevisions).where(and(
        eq(portfolioRevisions.portfolioId, input.portfolioId),
        eq(portfolioRevisions.workspaceId, input.workspaceId),
        eq(portfolioRevisions.generationJobId, input.generationJobId)
      )).limit(1);
      if (existingRevision) return { ...existingRevision, snapshot: existingRevision.snapshot };
      if (!input.generationWorkerId) throw new Error("portfolio_generation_worker_identity_missing");
      const [activeJob] = await tx.select({ id: portfolioGenerationJobs.id }).from(portfolioGenerationJobs).where(and(
        eq(portfolioGenerationJobs.id, input.generationJobId),
        eq(portfolioGenerationJobs.workspaceId, input.workspaceId),
        eq(portfolioGenerationJobs.status, "running"),
        eq(portfolioGenerationJobs.currentStage, "finalizing"),
        eq(portfolioGenerationJobs.lockedBy, input.generationWorkerId),
        gte(portfolioGenerationJobs.lockedAt, new Date(Date.now() - 4 * 60 * 1000))
      )).for("update");
      if (!activeJob) throw new Error("portfolio_generation_lease_lost");
    }

    const [revisionState] = await tx
      .select({
        revisionNumber: sql<number>`coalesce(max(${portfolioRevisions.revisionNumber}), 0)`
      })
      .from(portfolioRevisions)
      .where(and(
        eq(portfolioRevisions.portfolioId, input.portfolioId),
        eq(portfolioRevisions.workspaceId, input.workspaceId)
      ));

    const currentRevisionNumber = Number(revisionState?.revisionNumber ?? 0);
    if (currentRevisionNumber !== input.expectedRevisionNumber) {
      throw new PortfolioRevisionConflictError(currentRevisionNumber);
    }

    let portfolioSettings = portfolio.settings;
    if (input.designOverride) {
      const [updatedPortfolio] = await tx.update(portfolios).set({
        settings: sql`jsonb_set(coalesce(${portfolios.settings}, '{}'::jsonb), '{siteDesign}', ${JSON.stringify(input.designOverride)}::jsonb, true)`,
        updatedAt: new Date()
      }).where(and(eq(portfolios.id, input.portfolioId), eq(portfolios.workspaceId, input.workspaceId)))
        .returning({ settings: portfolios.settings });
      if (!updatedPortfolio) throw new PortfolioNotFoundError();
      portfolioSettings = updatedPortfolio.settings;
    }

    const [profile] = await tx
      .select()
      .from(portfolioProfiles)
      .where(and(
        eq(portfolioProfiles.portfolioId, input.portfolioId),
        eq(portfolioProfiles.workspaceId, input.workspaceId)
      ))
      .limit(1);

    const allProjects = await tx
      .select()
      .from(portfolioProjects)
      .where(and(
        eq(portfolioProjects.portfolioId, input.portfolioId),
        eq(portfolioProjects.workspaceId, input.workspaceId)
      ))
      .orderBy(asc(portfolioProjects.sortOrder), asc(portfolioProjects.id));

    const selectedSourceIds = allProjects.map((project) => project.sourceProjectId).filter((id): id is string => Boolean(id));
    const eligibleSources = selectedSourceIds.length ? await tx
      .select({ id: projects.id, lastSyncedAt: repositories.lastSyncedAt })
      .from(projects)
      .innerJoin(repositories, eq(projects.repositoryId, repositories.id))
      .where(and(
        eq(projects.workspaceId, input.workspaceId),
        eq(projects.publicationStatus, "published"),
        eq(repositories.visibility, "public"),
        eq(repositories.isDeleted, false),
        eq(repositories.isDisabled, false),
        eq(repositories.isAccessible, true),
        eq(repositories.ownerExcluded, false),
        inArray(projects.id, selectedSourceIds)
      )) : [];

    const eligibleSourceIds = new Set(eligibleSources.map((row) => row.id));
    const visibleProjects = allProjects.filter((project) =>
      project.sourceProjectId === null || eligibleSourceIds.has(project.sourceProjectId)
    );

    const experiences = await tx
      .select()
      .from(portfolioExperiences)
      .where(and(
        eq(portfolioExperiences.portfolioId, input.portfolioId),
        eq(portfolioExperiences.workspaceId, input.workspaceId)
      ))
      .orderBy(asc(portfolioExperiences.sortOrder), asc(portfolioExperiences.id));

    const educations = await tx
      .select()
      .from(portfolioEducations)
      .where(and(
        eq(portfolioEducations.portfolioId, input.portfolioId),
        eq(portfolioEducations.workspaceId, input.workspaceId)
      ))
      .orderBy(asc(portfolioEducations.sortOrder), asc(portfolioEducations.id));

    const skills = await tx
      .select()
      .from(portfolioSkills)
      .where(and(
        eq(portfolioSkills.portfolioId, input.portfolioId),
        eq(portfolioSkills.workspaceId, input.workspaceId)
      ))
      .orderBy(asc(portfolioSkills.category), asc(portfolioSkills.sortOrder), asc(portfolioSkills.id));

    const socialLinks = await tx
      .select()
      .from(portfolioSocialLinks)
      .where(and(
        eq(portfolioSocialLinks.portfolioId, input.portfolioId),
        eq(portfolioSocialLinks.workspaceId, input.workspaceId)
      ))
      .orderBy(asc(portfolioSocialLinks.sortOrder), asc(portfolioSocialLinks.id));

    const pages = await tx
      .select()
      .from(portfolioPages)
      .where(and(
        eq(portfolioPages.portfolioId, input.portfolioId),
        eq(portfolioPages.workspaceId, input.workspaceId),
        eq(portfolioPages.isVisible, true)
      ))
      .orderBy(asc(portfolioPages.sortOrder), asc(portfolioPages.id));

    const sections = await tx
      .select()
      .from(portfolioSections)
      .where(and(
        eq(portfolioSections.portfolioId, input.portfolioId),
        eq(portfolioSections.workspaceId, input.workspaceId),
        eq(portfolioSections.isVisible, true)
      ))
      .orderBy(asc(portfolioSections.sortOrder), asc(portfolioSections.id));

    const sectionsByPage = new Map<string, typeof sections>();
    for (const section of sections) {
      const pageSections = sectionsByPage.get(section.pageId) ?? [];
      pageSections.push(section);
      sectionsByPage.set(section.pageId, pageSections);
    }

    const snapshot = portfolioSnapshotSchema.parse({
      schemaVersion: portfolio.contentSchemaVersion,
      locale: portfolioSettings && typeof portfolioSettings === "object" && ["en", "fr", "es"].includes(String((portfolioSettings as Record<string, unknown>).siteLocale)) ? (portfolioSettings as Record<string, unknown>).siteLocale : "en",
      lastSyncedAt: eligibleSources.reduce<Date | null>((latest, row) => row.lastSyncedAt && (!latest || row.lastSyncedAt > latest) ? row.lastSyncedAt : latest, null)?.toISOString() ?? null,
      portfolio: { name: portfolio.name, slug: portfolio.slug },
      design: (() => {
        const value = portfolioSettings && typeof portfolioSettings === "object"
          ? (portfolioSettings as Record<string, unknown>).siteDesign : null;
        const parsed = z.union([
          z.object({
            title: z.string().trim().min(1).max(120),
            description: z.string().trim().min(1).max(320),
            pages: z.array(z.object({
              slug: z.string().trim().min(1).max(64).regex(/^(home|[a-z0-9]+(?:-[a-z0-9]+)*)$/),
              title: z.string().trim().min(1).max(120),
              description: z.string().trim().min(1).max(320),
              markup: z.string().trim().min(1).max(48_000)
            }).strict()).min(1).max(5),
            css: z.string().trim().max(32_000),
            missingInformation: z.array(z.string().trim().min(1).max(160)).max(8)
          }).strict(),
          z.object({
            theme: z.enum(["editorial", "minimal", "bold", "technical", "warm"]),
            accent: z.enum(["pink", "blue", "teal", "violet", "amber", "coral"]),
            layout: z.enum(["editorial", "centered", "split"]),
            style: z.enum(["editorial", "studio", "brutalist", "minimal", "dark", "technical", "playful", "luxury"]).default("editorial"),
            typography: z.enum(["modern", "editorial", "geometric", "mono"]).default("modern"),
            heroStyle: z.enum(["statement", "split", "centered", "banner"]).default("statement"),
            projectStyle: z.enum(["cards", "feature", "list", "showcase"]).default("cards"),
            surfaceStyle: z.enum(["flat", "bordered", "elevated", "glass"]).default("bordered"),
            density: z.enum(["airy", "balanced", "compact"]).default("airy"),
            background: z.enum(["solid", "gradient", "grid", "glow"]).default("solid"),
            heroHeadline: z.string().trim().min(1).max(180),
            heroBiography: z.string().trim().min(1).max(1800)
          }).strict()
        ]).safeParse(value);
        return parsed.success ? parsed.data : undefined;
      })(),
      profile: profile ? {
        displayName: profile.displayName,
        headline: profile.headline,
        biography: profile.biography,
        location: profile.location,
        avatarUrl: profile.avatarUrl,
        contactEmail: profile.contactEmail,
        availability: profile.availability
      } : null,
      projects: visibleProjects.map((project) => ({
        title: project.title,
        slug: project.slug,
        summary: project.summary,
        description: project.description,
        category: project.category,
        status: project.status,
        technologies: project.technologies,
        imageUrl: project.imageUrl,
        demoUrl: project.demoUrl,
        sourceUrl: project.sourceUrl,
        featured: project.featured,
        sortOrder: project.sortOrder
      })),
      experiences: experiences.map((item) => ({
        organization: item.organization,
        role: item.role,
        description: item.description,
        location: item.location,
        startDate: item.startDate,
        endDate: item.endDate,
        isCurrent: item.isCurrent,
        sortOrder: item.sortOrder
      })),
      educations: educations.map((item) => ({
        institution: item.institution,
        qualification: item.qualification,
        fieldOfStudy: item.fieldOfStudy,
        description: item.description,
        startDate: item.startDate,
        endDate: item.endDate,
        credentialUrl: item.credentialUrl,
        sortOrder: item.sortOrder
      })),
      skills: skills.map((item) => ({
        name: item.name,
        category: item.category,
        proficiency: item.proficiency,
        sortOrder: item.sortOrder
      })),
      socialLinks: socialLinks.map((item) => ({
        platform: item.platform,
        label: item.label,
        url: item.url,
        sortOrder: item.sortOrder
      })),
      pages: pages.map((page) => ({
        title: page.title,
        slug: page.slug,
        pageType: page.pageType,
        description: page.description,
        sortOrder: page.sortOrder,
        sections: (sectionsByPage.get(page.id) ?? []).map((section) => ({
          sectionKey: section.sectionKey,
          sectionType: section.sectionType,
          config: section.config,
          sortOrder: section.sortOrder
        }))
      }))
    });

    const serializedSnapshot = JSON.stringify(snapshot);
    if (new TextEncoder().encode(serializedSnapshot).byteLength > 1_048_576) {
      throw new Error("Portfolio snapshot exceeds the 1 MB storage limit.");
    }

    const contentHash = createHash("sha256")
      .update(serializedSnapshot)
      .digest("hex");

    const [revision] = await tx
      .insert(portfolioRevisions)
      .values({
        portfolioId: input.portfolioId,
        workspaceId: input.workspaceId,
        revisionNumber: currentRevisionNumber + 1,
        schemaVersion: portfolio.contentSchemaVersion,
        snapshot,
        contentHash,
        generationJobId: input.generationJobId ?? null,
        createdByUserId: input.createdByUserId ?? null
      })
      .returning({
        id: portfolioRevisions.id,
        revisionNumber: portfolioRevisions.revisionNumber,
        contentHash: portfolioRevisions.contentHash,
        generationJobId: portfolioRevisions.generationJobId,
        createdAt: portfolioRevisions.createdAt
      });

    return { ...revision, snapshot };
  });
}
