CREATE TYPE user_account_status AS ENUM ('active', 'suspended', 'deletion_pending');
--> statement-breakpoint
CREATE TYPE workspace_type AS ENUM ('personal');
--> statement-breakpoint
CREATE TYPE workspace_membership_role AS ENUM ('owner');
--> statement-breakpoint
CREATE TYPE portfolio_status AS ENUM ('draft', 'published', 'suspended');
--> statement-breakpoint
CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  display_name text,
  avatar_url text,
  status user_account_status NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX users_status_created_idx ON users(status, created_at);
--> statement-breakpoint
CREATE TABLE auth_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider text NOT NULL,
  provider_account_id text NOT NULL,
  provider_username text,
  provider_email text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT auth_accounts_provider_subject_unique UNIQUE(provider, provider_account_id),
  CONSTRAINT auth_accounts_user_provider_unique UNIQUE(user_id, provider),
  CONSTRAINT auth_accounts_provider_check CHECK (length(trim(provider)) BETWEEN 1 AND 40),
  CONSTRAINT auth_accounts_provider_account_id_check CHECK (length(trim(provider_account_id)) BETWEEN 1 AND 255)
);
--> statement-breakpoint
CREATE INDEX auth_accounts_user_idx ON auth_accounts(user_id);
--> statement-breakpoint
CREATE TABLE sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  last_seen_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT sessions_token_hash_check CHECK (token_hash ~ '^[a-f0-9]{64}$'),
  CONSTRAINT sessions_expiry_check CHECK (expires_at > created_at),
  CONSTRAINT sessions_revocation_check CHECK (revoked_at IS NULL OR revoked_at >= created_at)
);
--> statement-breakpoint
CREATE INDEX sessions_user_created_idx ON sessions(user_id, created_at);
--> statement-breakpoint
CREATE INDEX sessions_expiry_idx ON sessions(expires_at);
--> statement-breakpoint
CREATE TABLE workspaces (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL DEFAULT 'Personal workspace',
  type workspace_type NOT NULL DEFAULT 'personal',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT workspaces_name_check CHECK (length(trim(name)) BETWEEN 1 AND 120)
);
--> statement-breakpoint
CREATE TABLE workspace_memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role workspace_membership_role NOT NULL DEFAULT 'owner',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT workspace_memberships_workspace_user_unique UNIQUE(workspace_id, user_id)
);
--> statement-breakpoint
CREATE UNIQUE INDEX workspace_memberships_one_workspace_per_user_idx ON workspace_memberships(user_id);
--> statement-breakpoint
CREATE INDEX workspace_memberships_workspace_idx ON workspace_memberships(workspace_id);
--> statement-breakpoint
CREATE TABLE portfolios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name text NOT NULL DEFAULT 'My Portfolio',
  slug text,
  status portfolio_status NOT NULL DEFAULT 'draft',
  settings jsonb NOT NULL DEFAULT '{}'::jsonb,
  content_schema_version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT portfolios_workspace_unique UNIQUE(workspace_id),
  CONSTRAINT portfolios_name_check CHECK (length(trim(name)) BETWEEN 1 AND 120),
  CONSTRAINT portfolios_slug_check CHECK (slug IS NULL OR slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  CONSTRAINT portfolios_content_schema_version_check CHECK (content_schema_version >= 1)
);
--> statement-breakpoint
CREATE UNIQUE INDEX portfolios_slug_unique_idx ON portfolios(slug) WHERE slug IS NOT NULL;
