import "server-only";

import { getPublicProjects, getPublicProjectBySlug } from "@/lib/db/queries/public-projects";
import { projects as legacyProjects, type PortfolioProject } from "@/lib/portfolio/projects";

type PublicProjectRow = Awaited<ReturnType<typeof getPublicProjects>>[number];
type GeneratedProfile = {
  displayName?: string;
  tagline?: string;
  summary?: string;
  category?: string;
  complexity?: string;
  technologies?: string[];
  highlights?: Array<{ statement: string }>;
  missingInformation?: string[];
};

function toPortfolioProject(row: PublicProjectRow, index: number): PortfolioProject {
  const content = row.content as GeneratedProfile;
  const legacy = legacyProjects.find((project) => project.slug === row.slug);
  const displayName = content.displayName?.trim() || legacy?.name || row.repositoryFullName.split("/").at(-1) || row.slug;
  const details = content.highlights?.map((item) => item.statement).filter(Boolean);
  return {
    slug: row.slug,
    number: legacy?.number ?? String(index + 1).padStart(2, "0"),
    name: displayName,
    category: content.category || legacy?.category || "Other",
    status: legacy?.status || "Published",
    description: content.tagline || legacy?.description || content.summary || "",
    overview: content.summary || legacy?.overview || "",
    role: legacy?.role || "Independent project",
    stage: legacy?.stage || content.complexity || "Published",
    tags: content.technologies?.length ? content.technologies : (legacy?.tags ?? []),
    href: legacy?.href || row.repositoryHomepage || "",
    action: legacy?.action || "Visit project",
    featured: row.featured,
    details: details?.length ? details : (legacy?.details ?? content.missingInformation ?? []),
    externalLabel: legacy?.externalLabel || "View source on GitHub",
    externalHref: legacy?.externalHref || row.repositoryUrl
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
  } catch {
    return legacyProjects;
  }
}

export async function getPortfolioProjectBySlug(slug: string): Promise<PortfolioProject | null> {
  try {
    const row = await getPublicProjectBySlug(slug);
    if (row) return toPortfolioProject(row, 0);
  } catch {
    // Keep the existing curated page available if the database is temporarily unavailable.
  }
  return legacyProjects.find((project) => project.slug === slug) ?? null;
}
