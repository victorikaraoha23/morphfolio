-- Durable per-repository README and AI content jobs.
ALTER TYPE background_job_type ADD VALUE 'github_repository_content_sync';
