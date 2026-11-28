-- Durable, database-backed GitHub synchronization queue.
CREATE TYPE background_job_status AS ENUM ('queued', 'running', 'succeeded', 'failed');
CREATE TYPE background_job_type AS ENUM ('github_inventory_sync', 'github_installation_deleted');

CREATE TABLE background_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_type background_job_type NOT NULL,
  status background_job_status NOT NULL DEFAULT 'queued',
  payload jsonb NOT NULL,
  dedupe_key text NOT NULL,
  webhook_delivery_id uuid REFERENCES webhook_deliveries(id) ON DELETE SET NULL,
  attempts integer NOT NULL DEFAULT 0,
  max_attempts integer NOT NULL DEFAULT 8,
  available_at timestamptz NOT NULL DEFAULT now(),
  locked_at timestamptz,
  locked_by text,
  last_error_code text,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT background_jobs_attempts_check
    CHECK (attempts >= 0 AND max_attempts BETWEEN 1 AND 8 AND attempts <= max_attempts),
  CONSTRAINT background_jobs_lock_pair_check
    CHECK ((locked_at IS NULL) = (locked_by IS NULL)),
  CONSTRAINT background_jobs_completion_check
    CHECK (status <> 'succeeded' OR completed_at IS NOT NULL)
);

CREATE INDEX background_jobs_ready_idx
  ON background_jobs (status, available_at, created_at);
CREATE INDEX background_jobs_lease_idx
  ON background_jobs (status, locked_at);
CREATE UNIQUE INDEX background_jobs_one_queued_dedupe_idx
  ON background_jobs (dedupe_key)
  WHERE status = 'queued';
