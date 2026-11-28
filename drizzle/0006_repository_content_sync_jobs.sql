-- Durable per-repository README and AI content jobs.
ALTER TYPE background_job_type ADD VALUE 'github_repository_content_sync';

-- Queue the first README analysis pass for eligible repositories imported before this worker existed.
UPDATE repositories SET sync_status = 'pending', safe_error_code = NULL, updated_at = now() WHERE is_accessible = true AND is_deleted = false AND is_disabled = false AND owner_excluded = false AND analysis_enabled = true AND last_readme_sha IS NULL AND (visibility = 'public' OR private_analysis_opt_in = true);
