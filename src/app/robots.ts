import type { MetadataRoute } from "next";

const siteUrl = "https://morphfolio.vercel.app";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/owner", "/api/", "/sign-in"]
    },
    sitemap: new URL("/sitemap.xml", siteUrl).toString(),
    host: siteUrl
  };
}
