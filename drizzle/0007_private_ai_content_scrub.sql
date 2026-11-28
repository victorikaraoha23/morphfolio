-- Revoking consent for private/internal repository analysis must remove all
-- retained source excerpts and AI-derived content, not only the raw README body.
CREATE OR REPLACE FUNCTION scrub_private_repository_snapshots()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.visibility IN ('private', 'internal')
     AND NEW.private_analysis_opt_in IS NOT TRUE THEN
    UPDATE repository_snapshots
       SET readme_content = NULL,
           evidence = '[]'::jsonb
     WHERE repository_id = NEW.id;

    UPDATE ai_generation_runs
       SET output = NULL,
           usage = NULL,
           status = CASE
             WHEN status IN ('queued', 'running') THEN 'cancelled'::ai_run_status
             ELSE status
           END,
           safe_error_code = 'private_analysis_opt_in_revoked',
           completed_at = COALESCE(completed_at, now())
     WHERE repository_id = NEW.id;

    UPDATE project_content_versions
       SET content = '{}'::jsonb,
           evidence_references = '[]'::jsonb,
           status = 'rejected'
     WHERE creator = 'ai'
       AND project_id IN (SELECT id FROM projects WHERE repository_id = NEW.id);

    UPDATE projects
       SET publication_status = 'pending_review',
           current_published_version_id = NULL,
           unpublished_at = COALESCE(unpublished_at, now()),
           updated_at = now()
     WHERE repository_id = NEW.id
       AND (publication_status IN ('published', 'pending_review') OR first_published_at IS NOT NULL);

    UPDATE repositories
       SET last_readme_sha = NULL,
           last_readme_path = NULL,
           safe_error_code = 'private_analysis_not_enabled',
           updated_at = now()
     WHERE id = NEW.id;

    INSERT INTO owner_audit_events (
      actor_github_user_id, action, target_type, target_id, metadata
    )
    SELECT account_github_id, 'private_repository_ai_opt_in_revoked',
           'github_repository', NEW.id::text,
           jsonb_build_object('fullName', NEW.full_name, 'privateContentScrubbed', true)
      FROM github_installations
     WHERE id = NEW.installation_id;
  END IF;

  RETURN NEW;
END;
$$;
