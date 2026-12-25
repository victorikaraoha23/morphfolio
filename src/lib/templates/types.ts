export type PortfolioSnapshot = {
  schemaVersion: number;
  locale?: "en" | "fr" | "es";
  lastSyncedAt?: string | null;
  portfolio: { name: string; slug: string | null };
  design?: {
    title: string;
    description: string;
    pages: Array<{ slug: string; title: string; description: string; markup: string }>;
    css: string;
    missingInformation: string[];
  } | {
    theme: "editorial" | "minimal" | "bold" | "technical" | "warm";
    accent: "pink" | "blue" | "teal" | "violet" | "amber" | "coral";
    layout: "editorial" | "centered" | "split";
    style: "editorial" | "studio" | "brutalist" | "minimal" | "dark" | "technical" | "playful" | "luxury";
    typography: "modern" | "editorial" | "geometric" | "mono";
    heroStyle: "statement" | "split" | "centered" | "banner";
    projectStyle: "cards" | "feature" | "list" | "showcase";
    surfaceStyle: "flat" | "bordered" | "elevated" | "glass";
    density: "airy" | "balanced" | "compact";
    background: "solid" | "gradient" | "grid" | "glow";
    heroHeadline: string;
    heroBiography: string;
  };
  profile: {
    displayName: string;
    headline: string | null;
    biography: string | null;
    location: string | null;
    avatarUrl: string | null;
    contactEmail: string | null;
    availability: string | null;
  } | null;
  projects: Array<{
    title: string; slug: string; summary: string | null; description: string | null;
    category: string | null; status: string; technologies: string[];
    imageUrl: string | null; demoUrl: string | null; sourceUrl: string | null;
    featured: boolean; sortOrder: number;
  }>;
  experiences: Array<{
    organization: string; role: string; description: string | null; location: string | null;
    startDate: string | null; endDate: string | null; isCurrent: boolean; sortOrder: number;
  }>;
  educations: Array<{
    institution: string; qualification: string; fieldOfStudy: string | null;
    description: string | null; startDate: string | null; endDate: string | null;
    credentialUrl: string | null; sortOrder: number;
  }>;
  skills: Array<{ name: string; category: string; proficiency: string; sortOrder: number }>;
  socialLinks: Array<{ platform: string; label: string | null; url: string; sortOrder: number }>;
  pages: Array<{
    title: string; slug: string; pageType: string; description: string | null; sortOrder: number;
    sections: Array<{
      sectionKey: string; sectionType: string; config: Record<string, unknown>; sortOrder: number;
    }>;
  }>;
};

export type RenderedPortfolioSite = {
  files: Record<string, string>;
  pageCount: number;
  templateId: "folio-editorial" | "ai-authored";
};
