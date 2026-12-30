-- Separate infrastructure worker deliveries from recoverable generation failures.
-- A generation normally uses several worker continuations; those must not consume
-- the AI-stage retry budget. Existing attempt counts are migrated to the new
-- execution counter so active jobs retain their recovery history.
ALTER TABLE portfolio_generation_jobs
  ADD COLUMN worker_executions integer NOT NULL DEFAULT 0;

UPDATE portfolio_generation_jobs
SET worker_executions = LEAST(attempts, 20), attempts = 0;

ALTER TABLE portfolio_generation_jobs
  ADD CONSTRAINT portfolio_generation_jobs_worker_executions_check
  CHECK (worker_executions BETWEEN 0 AND 20);
