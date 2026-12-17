CREATE TYPE portfolio_publication_provider AS ENUM ('github_pages');
--> statement-breakpoint
CREATE TYPE portfolio_publication_connection_status AS ENUM ('active', 'revoked', 'inaccessible');
--> statement-breakpoint
CREATE TYPE portfolio_pages_setup_status AS ENUM ('unknown', 'needs_setup', 'configured', 'blocked');
--> statement-breakpoint
CREATE TYPE portfolio_deployment_status AS ENUM ('queued', 'running', 'succeeded', 'failed', 'superseded', 'rolled_back');
--> statement-breakpoint
CREATE TABLE portfolio_publication_targets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  portfolio_id uuid NOT NULL,
  workspace_id uuid NOT NULL,
  provider portfolio_publication_provider NOT NULL DEFAULT 'github_pages',
  github_installation_id bigint NOT NULL CHECK (github_installation_id > 0),
  github_repository_id bigint NOT NULL CHECK (github_repository_id > 0),
  repository_owner text NOT NULL,
  repository_name text NOT NULL,
  repository_html_url text NOT NULL,
  branch_name text NOT NULL DEFAULT 'morphfolio-site',
  connection_status portfolio_publication_connection_status NOT NULL DEFAULT 'active',
  pages_setup_status portfolio_pages_setup_status NOT NULL DEFAULT 'unknown',
  last_known_good_commit_sha text,
  last_published_revision_number integer,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT portfolio_publication_targets_portfolio_workspace_fk
    FOREIGN KEY (portfolio_id, workspace_id) REFERENCES portfolios(id, workspace_id),
  CONSTRAINT portfolio_publication_targets_portfolio_unique UNIQUE (portfolio_id, workspace_id),
  CONSTRAINT portfolio_publication_targets_id_scope_unique UNIQUE (id, portfolio_id, workspace_id),
  CONSTRAINT portfolio_publication_targets_repository_unique UNIQUE (github_installation_id, github_repository_id),
  CONSTRAINT portfolio_publication_targets_repo_owner_check CHECK (length(trim(repository_owner)) BETWEEN 1 AND 100),
  CONSTRAINT portfolio_publication_targets_repo_name_check CHECK (length(trim(repository_name)) BETWEEN 1 AND 100),
  CONSTRAINT portfolio_publication_targets_repo_url_check CHECK (repository_html_url ~ '^https://github\.com/'),
  CONSTRAINT portfolio_publication_targets_branch_check CHECK (branch_name = 'morphfolio-site'),
  CONSTRAINT portfolio_publication_targets_commit_check CHECK (last_known_good_commit_sha IS NULL OR last_known_good_commit_sha ~ '^[a-f0-9]{40}$'),
  CONSTRAINT portfolio_publication_targets_revision_check CHECK (last_published_revision_number IS NULL OR last_published_revision_number >= 1)
);
--> statement-breakpoint
CREATE INDEX portfolio_publication_targets_workspace_status_idx
  ON portfolio_publication_targets(workspace_id, connection_status, updated_at);
--> statement-breakpoint
CREATE TABLE portfolio_deployments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  portfolio_id uuid NOT NULL,
  workspace_id uuid NOT NULL,
  target_id uuid NOT NULL,
  status portfolio_deployment_status NOT NULL DEFAULT 'queued',
  source_revision_number integer NOT NULL,
  template_id text NOT NULL,
  artifact_hash text,
  target_branch text NOT NULL DEFAULT 'morphfolio-site',
  previous_commit_sha text,
  resulting_commit_sha text,
  rollback_of_deployment_id uuid,
  idempotency_key text NOT NULL,
  safe_error_code text,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT portfolio_deployments_portfolio_workspace_fk
    FOREIGN KEY (portfolio_id, workspace_id) REFERENCES portfolios(id, workspace_id),
  CONSTRAINT portfolio_deployments_target_scope_fk
    FOREIGN KEY (target_id, portfolio_id, workspace_id)
    REFERENCES portfolio_publication_targets(id, portfolio_id, workspace_id),
  CONSTRAINT portfolio_deployments_rollback_scope_fk
    FOREIGN KEY (rollback_of_deployment_id, portfolio_id, workspace_id)
    REFERENCES portfolio_deployments(id, portfolio_id, workspace_id),
  CONSTRAINT portfolio_deployments_id_scope_unique UNIQUE (id, portfolio_id, workspace_id),
  CONSTRAINT portfolio_deployments_idempotency_unique UNIQUE (workspace_id, idempotency_key),
  CONSTRAINT portfolio_deployments_revision_check CHECK (source_revision_number >= 1),
  CONSTRAINT portfolio_deployments_template_check CHECK (length(trim(template_id)) BETWEEN 1 AND 100),
  CONSTRAINT portfolio_deployments_hash_check CHECK (artifact_hash IS NULL OR artifact_hash ~ '^[a-f0-9]{64}$'),
  CONSTRAINT portfolio_deployments_branch_check CHECK (target_branch = 'morphfolio-site'),
  CONSTRAINT portfolio_deployments_previous_sha_check CHECK (previous_commit_sha IS NULL OR previous_commit_sha ~ '^[a-f0-9]{40}$'),
  CONSTRAINT portfolio_deployments_result_sha_check CHECK (resulting_commit_sha IS NULL OR resulting_commit_sha ~ '^[a-f0-9]{40}$'),
  CONSTRAINT portfolio_deployments_idempotency_check CHECK (length(trim(idempotency_key)) BETWEEN 16 AND 160),
  CONSTRAINT portfolio_deployments_error_code_check CHECK (safe_error_code IS NULL OR safe_error_code ~ '^[a-z0-9_]{1,80}$'),
  CONSTRAINT portfolio_deployments_time_check CHECK (completed_at IS NULL OR (started_at IS NOT NULL AND completed_at >= started_at)),
  CONSTRAINT portfolio_deployments_success_commit_check CHECK (status NOT IN ('succeeded', 'rolled_back') OR resulting_commit_sha IS NOT NULL)
);
--> statement-breakpoint
CREATE INDEX portfolio_deployments_target_created_idx
  ON portfolio_deployments(target_id, created_at);
--> statement-breakpoint
CREATE INDEX portfolio_deployments_workspace_status_idx
  ON portfolio_deployments(workspace_id, status, created_at);
