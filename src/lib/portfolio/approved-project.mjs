export function buildApprovedPortfolioProject({
  projectId,
  slug,
  profile,
  sourceUrl,
  demoUrl = null,
  sortOrder = 0
}) {
  const summary = String(profile.tagline || profile.summary || "").trim().slice(0, 280) || null;
  const detail = [
    String(profile.summary || "").trim(),
    ...(Array.isArray(profile.highlights) ? profile.highlights.map((item) => `• ${String(item.statement || "").trim()}`) : [])
  ].filter(Boolean).join("\n\n").slice(0, 20000) || null;

  return {
    sourceProjectId: projectId,
    title: String(profile.displayName || "").trim().slice(0, 160),
    slug,
    summary,
    description: detail,
    category: String(profile.category || "").trim().slice(0, 80) || null,
    status: "in_progress",
    technologies: Array.isArray(profile.technologies) ? profile.technologies.slice(0, 40) : [],
    imageUrl: null,
    demoUrl,
    sourceUrl,
    featured: false,
    sortOrder: Math.max(0, Math.trunc(Number(sortOrder) || 0))
  };
}
