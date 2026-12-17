-- Additive portfolio CMS foundation. Existing GitHub ingestion records remain unchanged.
--> statement-breakpoint
ALTER TABLE portfolios
  ADD CONSTRAINT portfolios_id_workspace_unique UNIQUE (id, workspace_id);
--> statement-breakpoint
CREATE TABLE portfolio_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  portfolio_id uuid NOT NULL,
  workspace_id uuid NOT NULL,
  display_name text NOT NULL,
  headline text,
  biography text,
  location text,
  avatar_url text,
  contact_email text,
  availability text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT portfolio_profiles_portfolio_workspace_fk
    FOREIGN KEY (portfolio_id, workspace_id) REFERENCES portfolios(id, workspace_id) ON DELETE CASCADE,
  CONSTRAINT portfolio_profiles_portfolio_unique UNIQUE (portfolio_id, workspace_id),
  CONSTRAINT portfolio_profiles_name_check CHECK (length(trim(display_name)) BETWEEN 1 AND 120),
  CONSTRAINT portfolio_profiles_headline_length_check CHECK (headline IS NULL OR length(headline) <= 180),
  CONSTRAINT portfolio_profiles_email_length_check CHECK (contact_email IS NULL OR length(contact_email) <= 320)
);
--> statement-breakpoint
CREATE TABLE portfolio_projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  portfolio_id uuid NOT NULL,
  workspace_id uuid NOT NULL,
  source_project_id uuid,
  title text NOT NULL,
  slug text NOT NULL,
  summary text,
  description text,
  category text,
  status text NOT NULL DEFAULT 'in_progress',
  technologies jsonb NOT NULL DEFAULT '[]'::jsonb,
  image_url text,
  demo_url text,
  source_url text,
  featured boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT portfolio_projects_portfolio_workspace_fk
    FOREIGN KEY (portfolio_id, workspace_id) REFERENCES portfolios(id, workspace_id) ON DELETE CASCADE,
  CONSTRAINT portfolio_projects_source_workspace_fk
    FOREIGN KEY (source_project_id, workspace_id) REFERENCES projects(id, workspace_id) ON DELETE RESTRICT,
  CONSTRAINT portfolio_projects_id_workspace_unique UNIQUE (id, workspace_id),
  CONSTRAINT portfolio_projects_slug_unique UNIQUE (portfolio_id, slug),
  CONSTRAINT portfolio_projects_title_check CHECK (length(trim(title)) BETWEEN 1 AND 160),
  CONSTRAINT portfolio_projects_slug_check CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  CONSTRAINT portfolio_projects_status_check CHECK (status IN ('in_progress', 'completed', 'experimental', 'archived')),
  CONSTRAINT portfolio_projects_sort_order_check CHECK (sort_order >= 0),
  CONSTRAINT portfolio_projects_technologies_check CHECK (CASE WHEN jsonb_typeof(technologies) = 'array' THEN jsonb_array_length(technologies) <= 40 ELSE false END)
);
--> statement-breakpoint
CREATE UNIQUE INDEX portfolio_projects_source_unique ON portfolio_projects(source_project_id) WHERE source_project_id IS NOT NULL;
--> statement-breakpoint
CREATE INDEX portfolio_projects_portfolio_order_idx ON portfolio_projects(portfolio_id, featured, sort_order);
--> statement-breakpoint
CREATE TABLE portfolio_experiences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  portfolio_id uuid NOT NULL,
  workspace_id uuid NOT NULL,
  organization text NOT NULL,
  role text NOT NULL,
  description text,
  location text,
  start_date date,
  end_date date,
  is_current boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT portfolio_experiences_portfolio_workspace_fk
    FOREIGN KEY (portfolio_id, workspace_id) REFERENCES portfolios(id, workspace_id) ON DELETE CASCADE,
  CONSTRAINT portfolio_experiences_org_check CHECK (length(trim(organization)) BETWEEN 1 AND 160),
  CONSTRAINT portfolio_experiences_role_check CHECK (length(trim(role)) BETWEEN 1 AND 160),
  CONSTRAINT portfolio_experiences_dates_check CHECK (end_date IS NULL OR start_date IS NULL OR end_date >= start_date),
  CONSTRAINT portfolio_experiences_current_check CHECK (is_current = false OR end_date IS NULL),
  CONSTRAINT portfolio_experiences_sort_check CHECK (sort_order >= 0)
);
--> statement-breakpoint
CREATE INDEX portfolio_experiences_portfolio_order_idx ON portfolio_experiences(portfolio_id, sort_order);
--> statement-breakpoint
CREATE TABLE portfolio_educations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  portfolio_id uuid NOT NULL,
  workspace_id uuid NOT NULL,
  institution text NOT NULL,
  qualification text NOT NULL,
  field_of_study text,
  description text,
  start_date date,
  end_date date,
  credential_url text,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT portfolio_educations_portfolio_workspace_fk
    FOREIGN KEY (portfolio_id, workspace_id) REFERENCES portfolios(id, workspace_id) ON DELETE CASCADE,
  CONSTRAINT portfolio_educations_institution_check CHECK (length(trim(institution)) BETWEEN 1 AND 180),
  CONSTRAINT portfolio_educations_qualification_check CHECK (length(trim(qualification)) BETWEEN 1 AND 180),
  CONSTRAINT portfolio_educations_dates_check CHECK (end_date IS NULL OR start_date IS NULL OR end_date >= start_date),
  CONSTRAINT portfolio_educations_sort_check CHECK (sort_order >= 0)
);
--> statement-breakpoint
CREATE INDEX portfolio_educations_portfolio_order_idx ON portfolio_educations(portfolio_id, sort_order);
--> statement-breakpoint
CREATE TABLE portfolio_skills (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  portfolio_id uuid NOT NULL,
  workspace_id uuid NOT NULL,
  name text NOT NULL,
  category text NOT NULL,
  proficiency text NOT NULL DEFAULT 'working_knowledge',
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT portfolio_skills_portfolio_workspace_fk
    FOREIGN KEY (portfolio_id, workspace_id) REFERENCES portfolios(id, workspace_id) ON DELETE CASCADE,
  CONSTRAINT portfolio_skills_name_category_unique UNIQUE (portfolio_id, name, category),
  CONSTRAINT portfolio_skills_name_check CHECK (length(trim(name)) BETWEEN 1 AND 100),
  CONSTRAINT portfolio_skills_category_check CHECK (length(trim(category)) BETWEEN 1 AND 80),
  CONSTRAINT portfolio_skills_proficiency_check CHECK (proficiency IN ('proficient', 'working_knowledge', 'currently_learning')),
  CONSTRAINT portfolio_skills_sort_check CHECK (sort_order >= 0)
);
--> statement-breakpoint
CREATE INDEX portfolio_skills_portfolio_order_idx ON portfolio_skills(portfolio_id, category, sort_order);
--> statement-breakpoint
CREATE TABLE portfolio_social_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  portfolio_id uuid NOT NULL,
  workspace_id uuid NOT NULL,
  platform text NOT NULL,
  label text,
  url text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT portfolio_social_links_portfolio_workspace_fk
    FOREIGN KEY (portfolio_id, workspace_id) REFERENCES portfolios(id, workspace_id) ON DELETE CASCADE,
  CONSTRAINT portfolio_social_links_platform_check CHECK (length(trim(platform)) BETWEEN 1 AND 60),
  CONSTRAINT portfolio_social_links_url_check CHECK (length(trim(url)) BETWEEN 8 AND 2048),
  CONSTRAINT portfolio_social_links_sort_check CHECK (sort_order >= 0)
);
--> statement-breakpoint
CREATE INDEX portfolio_social_links_portfolio_order_idx ON portfolio_social_links(portfolio_id, sort_order);
--> statement-breakpoint
CREATE TABLE portfolio_pages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  portfolio_id uuid NOT NULL,
  workspace_id uuid NOT NULL,
  title text NOT NULL,
  slug text NOT NULL,
  page_type text NOT NULL DEFAULT 'custom',
  description text,
  is_visible boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT portfolio_pages_portfolio_workspace_fk
    FOREIGN KEY (portfolio_id, workspace_id) REFERENCES portfolios(id, workspace_id) ON DELETE CASCADE,
  CONSTRAINT portfolio_pages_id_portfolio_workspace_unique UNIQUE (id, portfolio_id, workspace_id),
  CONSTRAINT portfolio_pages_slug_unique UNIQUE (portfolio_id, slug),
  CONSTRAINT portfolio_pages_title_check CHECK (length(trim(title)) BETWEEN 1 AND 120),
  CONSTRAINT portfolio_pages_slug_check CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  CONSTRAINT portfolio_pages_type_check CHECK (page_type IN ('home', 'about', 'projects', 'resume', 'contact', 'custom')),
  CONSTRAINT portfolio_pages_sort_check CHECK (sort_order >= 0)
);
--> statement-breakpoint
CREATE INDEX portfolio_pages_portfolio_order_idx ON portfolio_pages(portfolio_id, is_visible, sort_order);
--> statement-breakpoint
CREATE TABLE portfolio_sections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  portfolio_id uuid NOT NULL,
  workspace_id uuid NOT NULL,
  page_id uuid NOT NULL,
  section_key text NOT NULL,
  section_type text NOT NULL,
  config jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_visible boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT portfolio_sections_portfolio_workspace_fk
    FOREIGN KEY (portfolio_id, workspace_id) REFERENCES portfolios(id, workspace_id) ON DELETE CASCADE,
  CONSTRAINT portfolio_sections_page_scope_fk
    FOREIGN KEY (page_id, portfolio_id, workspace_id)
    REFERENCES portfolio_pages(id, portfolio_id, workspace_id) ON DELETE CASCADE,
  CONSTRAINT portfolio_sections_key_unique UNIQUE (page_id, section_key),
  CONSTRAINT portfolio_sections_key_check CHECK (section_key ~ '^[a-z][a-z0-9_-]{0,79}$'),
  CONSTRAINT portfolio_sections_type_check CHECK (section_type IN ('hero', 'about', 'featured_projects', 'projects_grid', 'experience', 'education', 'skills', 'services', 'social_links', 'contact_cta', 'faq')),
  CONSTRAINT portfolio_sections_config_check CHECK (jsonb_typeof(config) = 'object' AND pg_column_size(config) <= 32768),
  CONSTRAINT portfolio_sections_sort_check CHECK (sort_order >= 0)
);
--> statement-breakpoint
CREATE INDEX portfolio_sections_page_order_idx ON portfolio_sections(page_id, is_visible, sort_order);
--> statement-breakpoint
CREATE TABLE portfolio_revisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  portfolio_id uuid NOT NULL,
  workspace_id uuid NOT NULL,
  revision_number integer NOT NULL,
  schema_version integer NOT NULL DEFAULT 1,
  snapshot jsonb NOT NULL,
  content_hash text NOT NULL,
  created_by_user_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT portfolio_revisions_portfolio_workspace_fk
    FOREIGN KEY (portfolio_id, workspace_id) REFERENCES portfolios(id, workspace_id) ON DELETE CASCADE,
  CONSTRAINT portfolio_revisions_creator_workspace_fk
    FOREIGN KEY (workspace_id, created_by_user_id) REFERENCES workspace_memberships(workspace_id, user_id) ON DELETE RESTRICT,
  CONSTRAINT portfolio_revisions_number_unique UNIQUE (portfolio_id, revision_number),
  CONSTRAINT portfolio_revisions_number_check CHECK (revision_number >= 1),
  CONSTRAINT portfolio_revisions_schema_check CHECK (schema_version >= 1),
  CONSTRAINT portfolio_revisions_hash_check CHECK (content_hash ~ '^[a-f0-9]{64}$'),
  CONSTRAINT portfolio_revisions_snapshot_check CHECK (jsonb_typeof(snapshot) = 'object' AND pg_column_size(snapshot) <= 1048576)
);
--> statement-breakpoint
CREATE INDEX portfolio_revisions_created_idx ON portfolio_revisions(portfolio_id, created_at);
--> statement-breakpoint
-- Revisions are append-only during normal application operation. Parent portfolio deletion
-- may still cascade and remove its revisions as part of account/workspace lifecycle cleanup.
CREATE FUNCTION prevent_portfolio_revision_update()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Portfolio revisions are immutable' USING ERRCODE = '55000';
END;
$$;
--> statement-breakpoint
CREATE TRIGGER portfolio_revisions_immutable_update
BEFORE UPDATE ON portfolio_revisions
FOR EACH ROW EXECUTE FUNCTION prevent_portfolio_revision_update();
