-- Efficiently enforce one running job per deduplication scope during claims.
CREATE INDEX background_jobs_dedupe_status_idx ON background_jobs (dedupe_key, status);
