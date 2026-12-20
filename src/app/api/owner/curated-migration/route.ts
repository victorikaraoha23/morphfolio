import { NextRequest, NextResponse } from "next/server";
import { isSameOriginRequest } from "@/lib/security/request-origin.mjs";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { z } from "zod";
import { getOwnerSession } from "@/lib/auth/session";
import { getDatabase } from "@/lib/db";
import { portfolioProjects } from "@/lib/db/cms-schema";
import { getPortfolioForWorkspace } from "@/lib/cms/access";
import {
  githubInstallations, ownerAuditEvents, projectContentVersions, projects, repositories
} from "@/lib/db/schema";
import { projects as curatedProjects } from "@/lib/portfolio/projects";
import { curatedRepositoryIdentities, type CuratedProjectSlug } from "@/lib/portfolio/curated-migration";
import { syncGitHubRepositoryInventory } from "@/lib/github/inventory";

export const runtime = "nodejs";

const slugSchema = z.enum([
  "ai-slop-checker", "blueprint-ai", "agentschat",
  "prismbyte", "n8n-workflow-vault", "ai-engineering-rag"
]);
const requestSchema = z.object({ slugs: z.array(slugSchema).min(1).max(6) }).strict();

async function getInstallation(ownerGithubUserId: string, workspaceId: string) {
  const [installation] = await getDatabase().select({
    id: githubInstallations.id
  }).from(githubInstallations).where(and(
    eq(githubInstallations.workspaceId, workspaceId),
    eq(githubInstallations.accountGithubId, BigInt(ownerGithubUserId)),
    eq(githubInstallations.accountType, "user"),
    isNull(githubInstallations.uninstalledAt),
    isNull(githubInstallations.suspendedAt)
  )).limit(1);
  return installation;
}

function toCmsDescription(project: typeof curatedProjects[number]) {
  return [
    project.overview,
    "",
    `Role: ${project.role}`,
    `Stage: ${project.stage}`,
    "",
    ...project.details.map((detail) => `• ${detail}`)
  ].join("\n").trim();
}

async function ensureCmsProject(
  tx: Parameters<Parameters<ReturnType<typeof getDatabase>["transaction"]>[0]>[0],
  portfolioId: string,
  workspaceId: string,
  sourceProjectId: string,
  curated: typeof curatedProjects[number]
) {
  const [linked] = await tx.select({ id: portfolioProjects.id, portfolioId: portfolioProjects.portfolioId })
    .from(portfolioProjects).where(eq(portfolioProjects.sourceProjectId, sourceProjectId)).limit(1);

  if (linked) {
    if (linked.portfolioId !== portfolioId) throw new Error("source_project_already_linked_to_another_portfolio");
    return { created: false, projectId: linked.id };
  }

  const [slugOwner] = await tx.select({ id: portfolioProjects.id })
    .from(portfolioProjects).where(and(
      eq(portfolioProjects.portfolioId, portfolioId),
      eq(portfolioProjects.slug, curated.slug)
    )).limit(1);
  if (slugOwner) throw new Error("curated_slug_already_exists_in_portfolio");

  const [created] = await tx.insert(portfolioProjects).values({
    portfolioId,
    workspaceId,
    sourceProjectId,
    title: curated.name,
    slug: curated.slug,
    summary: curated.description,
    description: toCmsDescription(curated),
    category: curated.category,
    status: curated.status === "Live" ? "completed" : curated.status === "In development" ? "in_progress" : "experimental",
    technologies: curated.tags,
    demoUrl: curated.href || null,
    sourceUrl: curated.externalHref || null,
    featured: curated.featured,
    sortOrder: Number(curated.number)
  }).returning({ id: portfolioProjects.id });

  if (!created) throw new Error("cms_project_creation_failed");
  return { created: true, projectId: created.id };
}

export async function GET() {
  const session = await getOwnerSession();
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!session.workspaceId) return NextResponse.json({ error: "Workspace context required." }, { status: 403 });

  try {
    const installation = await getInstallation(session.githubUserId, session.workspaceId);
    if (!installation) return NextResponse.json({ connected: false, projects: [] });

    const portfolio = await getPortfolioForWorkspace(session.workspaceId);
    const identities = Object.values(curatedRepositoryIdentities);
    const repositoryIds = identities.map((item) => BigInt(item.githubRepositoryId));
    const rows = await getDatabase().select({
      id: repositories.id,
      githubRepositoryId: repositories.githubRepositoryId,
      fullName: repositories.fullName,
      visibility: repositories.visibility,
      isAccessible: repositories.isAccessible,
      isDeleted: repositories.isDeleted,
      isDisabled: repositories.isDisabled,
      ownerExcluded: repositories.ownerExcluded
    }).from(repositories).where(and(
      eq(repositories.workspaceId, session.workspaceId),
      eq(repositories.installationId, installation.id),
      inArray(repositories.githubRepositoryId, repositoryIds)
    ));
    const byGithubId = new Map(rows.map((row) => [row.githubRepositoryId.toString(), row]));
    const linkedProjects = rows.length ? await getDatabase().select({
      id: projects.id,
      repositoryId: projects.repositoryId,
      slug: projects.slug,
      publicationStatus: projects.publicationStatus,
      currentPublishedVersionId: projects.currentPublishedVersionId
    }).from(projects).where(and(eq(projects.workspaceId, session.workspaceId), inArray(projects.repositoryId, rows.map((row) => row.id)))) : [];
    const byRepositoryId = new Map(linkedProjects.map((project) => [project.repositoryId, project]));
    const cmsRows = portfolio ? await getDatabase().select({
      sourceProjectId: portfolioProjects.sourceProjectId,
      slug: portfolioProjects.slug
    }).from(portfolioProjects).where(and(
      eq(portfolioProjects.portfolioId, portfolio.id),
      eq(portfolioProjects.workspaceId, session.workspaceId)
    )) : [];
    const cmsSourceIds = new Set(cmsRows.map((row) => row.sourceProjectId).filter(Boolean));

    return NextResponse.json({
      connected: true,
      portfolioConfigured: Boolean(portfolio),
      projects: curatedProjects.map((project) => {
        const identity = curatedRepositoryIdentities[project.slug as CuratedProjectSlug];
        const repository = byGithubId.get(identity.githubRepositoryId);
        const linked = repository ? byRepositoryId.get(repository.id) : undefined;
        const eligible = Boolean(repository && repository.visibility === "public" &&
          repository.isAccessible && !repository.isDeleted && !repository.isDisabled && !repository.ownerExcluded);
        const cmsMigrated = Boolean(linked && cmsSourceIds.has(linked.id));
        return {
          slug: project.slug,
          name: project.name,
          expectedRepository: identity.fullName,
          repository: repository ? {
            id: repository.id,
            fullName: repository.fullName,
            visibility: repository.visibility
          } : null,
          eligible,
          status: !repository ? "not_in_inventory" :
            !eligible ? "ineligible" :
            cmsMigrated ? "migrated" :
            linked ? "needs_migration" : "ready",
          linkedProjectSlug: linked?.slug ?? null
        };
      })
    });
  } catch {
    return NextResponse.json({ error: "Could not load curated migration status." }, { status: 500 });
  }
}

async function migrateOne(
  slug: CuratedProjectSlug,
  ownerGithubUserId: string,
  workspaceId: string,
  installationId: string,
  portfolioId: string
) {
  const curated = curatedProjects.find((project) => project.slug === slug);
  const identity = curatedRepositoryIdentities[slug];
  if (!curated) throw new Error("curated_project_not_found");

  const db = getDatabase();
  return db.transaction(async (tx) => {
    const [repository] = await tx.select().from(repositories).where(and(
      eq(repositories.githubRepositoryId, BigInt(identity.githubRepositoryId)),
      eq(repositories.workspaceId, workspaceId),
      eq(repositories.installationId, installationId)
    )).for("update").limit(1);
    if (!repository) throw new Error("repository_not_in_owner_inventory");
    if (repository.visibility !== "public" || !repository.isAccessible ||
        repository.isDeleted || repository.isDisabled || repository.ownerExcluded) {
      throw new Error("repository_not_eligible_for_publication");
    }

    const [existing] = await tx.select().from(projects)
      .where(and(eq(projects.workspaceId, workspaceId), eq(projects.repositoryId, repository.id))).for("update").limit(1);

    let projectId = existing?.id;
    if (!projectId) {
      const [slugOwner] = await tx.select({ id: projects.id, repositoryId: projects.repositoryId })
        .from(projects).where(and(eq(projects.workspaceId, workspaceId), eq(projects.slug, slug))).limit(1);
      if (slugOwner && slugOwner.repositoryId !== repository.id) {
        throw new Error("curated_slug_already_belongs_to_another_repository");
      }

      const [created] = await tx.insert(projects).values({
        workspaceId,
        repositoryId: repository.id,
        slug,
        publicationStatus: "pending_review",
        automaticUpdatesEnabled: false,
        featured: curated.featured,
        sortOrder: Number(curated.number)
      }).returning({ id: projects.id });
      if (!created) throw new Error("project_creation_failed");
      projectId = created.id;
    }

    if (!(existing?.publicationStatus === "published" && existing.currentPublishedVersionId)) {
      const [latest] = await tx.select({ versionNumber: projectContentVersions.versionNumber })
        .from(projectContentVersions).where(and(
          eq(projectContentVersions.workspaceId, workspaceId),
          eq(projectContentVersions.projectId, projectId)
        )).orderBy(desc(projectContentVersions.versionNumber)).limit(1);

      const category = curated.category === "AI Products" || curated.category === "AI Agents" ||
        curated.category === "AI Engineering" ? "AI/ML" :
        curated.category === "Web Publishing" ? "Web" :
        curated.category === "Automation" ? "CLI/Tools" :
        curated.category === "Developer Tools" ? "Developer Tools" : "Other";

      const content: Record<string, unknown> = {
        displayName: curated.name,
        tagline: curated.description,
        summary: curated.overview,
        category,
        complexity: "undetermined",
        technologies: curated.tags.slice(0, 12),
        highlights: [],
        summaryEvidenceIds: [],
        featuredCandidate: curated.featured,
        missingInformation: [],
        legacyPresentation: {
          number: curated.number, name: curated.name, category: curated.category,
          status: curated.status, description: curated.description, overview: curated.overview,
          role: curated.role, stage: curated.stage, tags: curated.tags, href: curated.href,
          action: curated.action, featured: curated.featured, details: curated.details,
          externalLabel: curated.externalLabel, externalHref: curated.externalHref
        }
      };

      if (existing?.currentPublishedVersionId) {
        await tx.update(projectContentVersions).set({ status: "superseded" }).where(and(
          eq(projectContentVersions.id, existing.currentPublishedVersionId),
          eq(projectContentVersions.workspaceId, workspaceId),
          eq(projectContentVersions.projectId, projectId),
          eq(projectContentVersions.status, "published")
        ));
      }

      const [version] = await tx.insert(projectContentVersions).values({
        workspaceId,
        projectId,
        versionNumber: (latest?.versionNumber ?? 0) + 1,
        content,
        evidenceReferences: [],
        status: "published",
        creator: "owner"
      }).returning({ id: projectContentVersions.id });
      if (!version) throw new Error("curated_version_creation_failed");

      const now = new Date();
      await tx.update(projects).set({
        slug,
        publicationStatus: "published",
        automaticUpdatesEnabled: false,
        featured: curated.featured,
        sortOrder: Number(curated.number),
        currentPublishedVersionId: version.id,
        firstPublishedAt: existing?.firstPublishedAt ?? now,
        unpublishedAt: null,
        approvedByGithubUserId: BigInt(ownerGithubUserId),
        approvedAt: now,
        updatedAt: now
      }).where(and(eq(projects.id, projectId), eq(projects.workspaceId, workspaceId)));
    }

    // The CMS link is the missing half of the old migration. Create it only
    // when absent; never overwrite an owner-edited CMS record on a retry.
    const cms = await ensureCmsProject(tx, portfolioId, workspaceId, projectId, curated);

    await tx.insert(ownerAuditEvents).values({
      workspaceId,
      actorGithubUserId: BigInt(ownerGithubUserId),
      action: cms.created ? "portfolio.curated_project_imported" : "portfolio.curated_project_migration_verified",
      targetType: "project",
      targetId: cms.projectId,
      metadata: {
        slug,
        githubRepositoryId: identity.githubRepositoryId,
        repository: repository.fullName,
        sourceProjectId: projectId,
        source: "owner_curated_portfolio",
        preservedExistingCmsContent: !cms.created
      }
    });

    return { slug, status: cms.created ? "migrated" as const : "already_migrated" as const, projectSlug: slug };
  });
}

export async function POST(request: NextRequest) {
  const session = await getOwnerSession();
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!isSameOriginRequest(request.headers.get("origin"), request.nextUrl.origin)) {
    return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  }

  const parsed = requestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Select one or more known curated projects." }, { status: 400 });

  try {
    const ownerId = Number(session.githubUserId);
    if (!Number.isSafeInteger(ownerId) || ownerId <= 0) return NextResponse.json({ error: "Invalid owner identity." }, { status: 403 });
    if (!session.workspaceId) return NextResponse.json({ error: "Workspace context required." }, { status: 403 });
    await syncGitHubRepositoryInventory(ownerId, session.workspaceId, "manual");
    const installation = await getInstallation(session.githubUserId, session.workspaceId);
    if (!installation) return NextResponse.json({ error: "Connect the GitHub App before migrating projects." }, { status: 409 });
    const portfolio = await getPortfolioForWorkspace(session.workspaceId);
    if (!portfolio) return NextResponse.json({ error: "Set up your portfolio before importing curated projects." }, { status: 409 });

    const results = [];
    for (const slug of [...new Set(parsed.data.slugs)]) {
      try {
        results.push(await migrateOne(slug, session.githubUserId, session.workspaceId, installation.id, portfolio.id));
      } catch (error) {
        results.push({
          slug,
          status: "failed",
          reason: error instanceof Error ? error.message : "migration_failed"
        });
      }
    }
    return NextResponse.json({ success: results.every((item) => item.status !== "failed"), results });
  } catch {
    return NextResponse.json({ error: "Curated project migration could not be completed." }, { status: 500 });
  }
}
