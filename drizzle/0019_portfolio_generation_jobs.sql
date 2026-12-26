CREATE TYPE portfolio_generation_job_status AS ENUM ('queued', 'running', 'succeeded', 'failed', 'cancelled');
--> statement-breakpoint
CREATE TABLE portfolio_generation_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  portfolio_id uuid NOT NULL,
  workspace_id uuid NOT NULL,
  status portfolio_generation_job_status NOT NULL DEFAULT 'queued',
  current_stage text NOT NULL DEFAULT 'queued',
  input_snapshot jsonb NOT NULL,
  conversation jsonb NOT NULL DEFAULT '[]'::jsonb,
  checkpoint jsonb NOT NULL DEFAULT '{}'::jsonb,
  idempotency_key text NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  max_attempts integer NOT NULL DEFAULT 3,
  available_at timestamptz NOT NULL DEFAULT now(),
  locked_at timestamptz,
  locked_by text,
  heartbeat_at timestamptz,
  safe_error_code text,
  result_revision_number integer,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT portfolio_generation_jobs_portfolio_workspace_fk
    FOREIGN KEY (portfolio_id, workspace_id)
    REFERENCES portfolios(id, workspace_id) ON DELETE CASCADE,
  CONSTRAINT portfolio_generation_jobs_id_scope_unique UNIQUE (id, workspace_id),
  CONSTRAINT portfolio_generation_jobs_idempotency_unique UNIQUE (workspace_id, idempotency_key),
  CONSTRAINT portfolio_generation_jobs_idempotency_check
    CHECK (length(trim(idempotency_key)) BETWEEN 16 AND 160),
  CONSTRAINT portfolio_generation_jobs_attempts_check
    CHECK (attempts >= 0 AND max_attempts BETWEEN 1 AND 5 AND attempts <= max_attempts),
  CONSTRAINT portfolio_generation_jobs_lock_pair_check
    CHECK ((locked_at IS NULL) = (locked_by IS NULL)),
  CONSTRAINT portfolio_generation_jobs_input_size_check
    CHECK (jsonb_typeof(input_snapshot) = 'object' AND pg_column_size(input_snapshot) <= 524288),
  CONSTRAINT portfolio_generation_jobs_conversation_check
    CHECK (jsonb_typeof(conversation) = 'array' AND jsonb_array_length(conversation) <= 10 AND pg_column_size(conversation) <= 65536),
  CONSTRAINT portfolio_generation_jobs_checkpoint_check
    CHECK (jsonb_typeof(checkpoint) = 'object' AND pg_column_size(checkpoint) <= 1048576),
  CONSTRAINT portfolio_generation_jobs_revision_check
    CHECK (result_revision_number IS NULL OR result_revision_number >= 1),
  CONSTRAINT portfolio_generation_jobs_completion_check
    CHECK (status NOT IN ('succeeded', 'failed', 'cancelled') OR completed_at IS NOT NULL),
  CONSTRAINT portfolio_generation_jobs_success_check
    CHECK (status <> 'succeeded' OR result_revision_number IS NOT NULL)
);
--> statement-breakpoint
CREATE INDEX portfolio_generation_jobs_ready_idx
  ON portfolio_generation_jobs(status, available_at, created_at);
--> statement-breakpoint
CREATE INDEX portfolio_generation_jobs_workspace_created_idx
  ON portfolio_generation_jobs(workspace_id, created_at);
--> statement-breakpoint
CREATE INDEX portfolio_generation_jobs_lease_idx
  ON portfolio_generation_jobs(status, locked_at);
