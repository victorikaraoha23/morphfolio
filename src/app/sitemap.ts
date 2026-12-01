import type { MetadataRoute } from "next";

import { getPortfolioProjects } from "@/lib/portfolio/public-projects";

const siteUrl = "https://morphfolio.vercel.app";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const projects = await getPortfolioProjects();
  const staticRoutes = ["", "/about", "/projects", "/services", "/resume", "/contact"];

  return [
    ...staticRoutes.map((path) => ({
      url: new URL(path || "/", siteUrl).toString(),
      changeFrequency: path === "" ? "weekly" as const : "monthly" as const,
      priority: path === "" ? 1 : 0.7
    })),
    ...projects.map((project) => ({
      url: new URL(`/projects/${encodeURIComponent(project.slug)}`, siteUrl).toString(),
      changeFrequency: "monthly" as const,
      priority: project.featured ? 0.8 : 0.6
    }))
  ];
}
