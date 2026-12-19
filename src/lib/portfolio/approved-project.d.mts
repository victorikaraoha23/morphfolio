export type ApprovedProjectProfile = {
  displayName: string;
  tagline?: string;
  summary?: string;
  category?: string;
  technologies?: string[];
  highlights?: Array<{ statement: string }>;
};

export function buildApprovedPortfolioProject(input: {
  projectId: string;
  slug: string;
  profile: ApprovedProjectProfile;
  sourceUrl: string;
  demoUrl?: string | null;
  sortOrder?: number;
}): {
  sourceProjectId: string;
  title: string;
  slug: string;
  summary: string | null;
  description: string | null;
  category: string | null;
  status: "in_progress";
  technologies: string[];
  imageUrl: null;
  demoUrl: string | null;
  sourceUrl: string;
  featured: false;
  sortOrder: number;
};
