ALTER TABLE portfolio_revisions ADD COLUMN generation_job_id uuid;
--> statement-breakpoint
CREATE UNIQUE INDEX portfolio_revisions_generation_job_unique ON portfolio_revisions(generation_job_id) WHERE generation_job_id IS NOT NULL;
