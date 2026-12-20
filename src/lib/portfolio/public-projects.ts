import "server-only";

import { getPublicProjects, getPublicProjectBySlug } from "@/lib/db/queries/public-projects";
import { projects as legacyProjects, type PortfolioProject } from "@/lib/portfolio/projects";

type PublicProjectRow = Awaited<ReturnType<typeof getPublicProjects>>[number];
type LegacyPresentation = Partial<PortfolioProject>;
type GeneratedProfile = {
  legacyPresentation?: LegacyPresentation;
  displayName?: string;
  tagline?: string;
  summary?: string;
  category?: string;
  complexity?: string;
  technologies?: string[];
  highlights?: Array<{ statement: string }>;
  missingInformation?: string[];
};

function logPublicCatalogueFallback(operation: string, error: unknown) {
  // Do not log database error messages: drivers may include connection details.
  console.error("[portfolio] database read failed; using curated fallback", {
    operation,
    errorName: error instanceof Error ? error.name : "UnknownError"
  });
}

function toPortfolioProject(row: PublicProjectRow, index: number): PortfolioProject {
  const content = row.content as GeneratedProfile;
  const legacy = legacyProjects.find((project) => project.slug === row.slug);
  const displayName = content.displayName?.trim() || legacy?.name || row.repositoryFullName.split("/").at(-1) || row.slug;
  const curated = content.legacyPresentation;
  const details = content.highlights?.map((item) => item.statement).filter(Boolean);
  return {
    slug: row.slug,
    number: curated?.number || legacy?.number || String(index + 1).padStart(2, "0"),
    name: displayName,
    category: curated?.category || legacy?.category || content.category || "Other",
    status: curated?.status || legacy?.status || "Published",
    description: curated?.description || legacy?.description || content.tagline || content.summary || "",
    overview: curated?.overview || legacy?.overview || content.summary || "",
    role: curated?.role || legacy?.role || "Independent project",
    stage: curated?.stage || legacy?.stage || content.complexity || "Published",
    tags: curated?.tags?.length ? curated.tags : (legacy?.tags?.length ? legacy.tags : (content.technologies ?? [])),
    href: curated?.href || legacy?.href || row.repositoryHomepage || "",
    action: curated?.action || legacy?.action || "Visit project",
    featured: row.featured,
    details: curated?.details?.length ? curated.details : (legacy?.details?.length ? legacy.details : (details?.length ? details : (content.missingInformation ?? []))),
    externalLabel: curated?.externalLabel || legacy?.externalLabel || "View source on GitHub",
    externalHref: curated?.externalHref || legacy?.externalHref || row.repositoryUrl
  };
}

/**
 * Database-published projects are authoritative when present. Existing
 * hand-curated entries remain visible until their owner-approved migration
 * creates matching published database records; matching slugs are replaced
 * with the database version without losing their curated case-study copy.
 */
export async function getPortfolioProjects(): Promise<PortfolioProject[]> {
  try {
    const rows = await getPublicProjects();
    const databaseProjects = rows.map(toPortfolioProject);
    const databaseSlugs = new Set(databaseProjects.map((project) => project.slug));
    return [...databaseProjects, ...legacyProjects.filter((project) => !databaseSlugs.has(project.slug))];
  } catch (error) {
    logPublicCatalogueFallback("list", error);
    return legacyProjects;
  }
}

export async function getPortfolioProjectBySlug(slug: string): Promise<PortfolioProject | null> {
  try {
    const row = await getPublicProjectBySlug(slug);
    if (row) return toPortfolioProject(row, 0);
  } catch (error) {
    logPublicCatalogueFallback("detail", error);
  }
  return legacyProjects.find((project) => project.slug === slug) ?? null;
}
