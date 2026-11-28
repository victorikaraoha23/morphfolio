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

    UPDATE project_content_versions
       SET status = 'superseded'
     WHERE id IN (
       SELECT current_published_version_id
         FROM projects
        WHERE repository_id = NEW.id
     )
       AND status = 'published'
       AND creator <> 'ai';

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


-- Ineligible projects leave the public catalogue but remain reviewable if the
-- repository later becomes eligible again. The last published version is retained
-- as superseded history, and re-publication requires a fresh owner approval.
CREATE OR REPLACE FUNCTION unpublish_ineligible_project(p_project_id uuid)
RETURNS boolean
LANGUAGE plpgsql
AS $$
DECLARE
  project_row projects%ROWTYPE;
  repository_row repositories%ROWTYPE;
BEGIN
  SELECT * INTO project_row
    FROM projects
   WHERE id = p_project_id
   FOR UPDATE;
  IF NOT FOUND THEN
    RETURN false;
  END IF;

  SELECT * INTO repository_row
    FROM repositories
   WHERE id = project_row.repository_id
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Project repository is missing' USING ERRCODE = '23514';
  END IF;

  IF repository_row.visibility = 'public'
     AND NOT repository_row.is_deleted
     AND NOT repository_row.is_disabled
     AND repository_row.is_accessible
     AND NOT repository_row.owner_excluded THEN
    RAISE EXCEPTION 'Repository is still eligible; refusing to unpublish' USING ERRCODE = '23514';
  END IF;

  IF project_row.current_published_version_id IS NOT NULL THEN
    UPDATE project_content_versions
       SET status = 'superseded'
     WHERE id = project_row.current_published_version_id
       AND status = 'published';
  END IF;

  UPDATE projects
     SET publication_status = CASE
           WHEN first_published_at IS NOT NULL OR publication_status = 'pending_review'
             THEN 'pending_review'::project_publication_status
           ELSE 'unpublished'::project_publication_status
         END,
         current_published_version_id = NULL,
         unpublished_at = COALESCE(unpublished_at, now()),
         updated_at = now()
   WHERE id = p_project_id
     AND (publication_status <> 'unpublished' OR first_published_at IS NOT NULL);

  RETURN FOUND;
END;
$$;
