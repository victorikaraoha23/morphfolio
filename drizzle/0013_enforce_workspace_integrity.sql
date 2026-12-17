-- Make workspace ownership mandatory and enforce tenant-consistent relationships.
-- This migration intentionally fails rather than guessing how to repair mismatched rows.

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM (
      SELECT workspace_id FROM github_installations
      UNION ALL SELECT workspace_id FROM repositories
      UNION ALL SELECT workspace_id FROM projects
      UNION ALL SELECT workspace_id FROM repository_snapshots
      UNION ALL SELECT workspace_id FROM ai_generation_runs
      UNION ALL SELECT workspace_id FROM project_content_versions
      UNION ALL SELECT workspace_id FROM project_overrides
      UNION ALL SELECT workspace_id FROM webhook_deliveries
      UNION ALL SELECT workspace_id FROM background_jobs
      UNION ALL SELECT workspace_id FROM sync_runs
      UNION ALL SELECT workspace_id FROM owner_audit_events
    ) ownership_rows WHERE workspace_id IS NULL
  ) THEN
    RAISE EXCEPTION 'Workspace integrity migration blocked: null workspace ownership remains.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM repositories r JOIN github_installations gi ON gi.id = r.installation_id
    WHERE r.workspace_id IS DISTINCT FROM gi.workspace_id
  ) OR EXISTS (
    SELECT 1 FROM projects p JOIN repositories r ON r.id = p.repository_id
    WHERE p.workspace_id IS DISTINCT FROM r.workspace_id
  ) OR EXISTS (
    SELECT 1 FROM repository_snapshots s JOIN repositories r ON r.id = s.repository_id
    WHERE s.workspace_id IS DISTINCT FROM r.workspace_id
  ) OR EXISTS (
    SELECT 1 FROM ai_generation_runs a JOIN repositories r ON r.id = a.repository_id
    WHERE a.workspace_id IS DISTINCT FROM r.workspace_id
  ) OR EXISTS (
    SELECT 1 FROM ai_generation_runs a JOIN projects p ON p.id = a.project_id
    WHERE a.project_id IS NOT NULL AND
      (a.workspace_id IS DISTINCT FROM p.workspace_id OR a.repository_id IS DISTINCT FROM p.repository_id)
  ) OR EXISTS (
    SELECT 1 FROM ai_generation_runs a JOIN repository_snapshots s ON s.id = a.snapshot_id
    WHERE a.snapshot_id IS NOT NULL AND
      (a.workspace_id IS DISTINCT FROM s.workspace_id OR a.repository_id IS DISTINCT FROM s.repository_id)
  ) OR EXISTS (
    SELECT 1 FROM project_content_versions v JOIN projects p ON p.id = v.project_id
    WHERE v.workspace_id IS DISTINCT FROM p.workspace_id
  ) OR EXISTS (
    SELECT 1 FROM project_content_versions v JOIN ai_generation_runs a ON a.id = v.generation_run_id
    WHERE v.generation_run_id IS NOT NULL AND
      (v.workspace_id IS DISTINCT FROM a.workspace_id OR v.project_id IS DISTINCT FROM a.project_id)
  ) OR EXISTS (
    SELECT 1 FROM project_overrides o JOIN projects p ON p.id = o.project_id
    WHERE o.workspace_id IS DISTINCT FROM p.workspace_id
  ) OR EXISTS (
    SELECT 1 FROM background_jobs j JOIN webhook_deliveries w ON w.id = j.webhook_delivery_id
    WHERE j.webhook_delivery_id IS NOT NULL AND j.workspace_id IS DISTINCT FROM w.workspace_id
  ) OR EXISTS (
    SELECT 1 FROM sync_runs s JOIN github_installations gi ON gi.id = s.installation_id
    WHERE s.installation_id IS NOT NULL AND s.workspace_id IS DISTINCT FROM gi.workspace_id
  ) OR EXISTS (
    SELECT 1 FROM sync_runs s JOIN repositories r ON r.id = s.repository_id
    WHERE s.repository_id IS NOT NULL AND s.workspace_id IS DISTINCT FROM r.workspace_id
  ) OR EXISTS (
    SELECT 1 FROM projects p JOIN project_content_versions v ON v.id = p.current_published_version_id
    WHERE p.current_published_version_id IS NOT NULL AND
      (p.workspace_id IS DISTINCT FROM v.workspace_id OR p.id IS DISTINCT FROM v.project_id)
  ) THEN
    RAISE EXCEPTION 'Workspace integrity migration blocked: cross-workspace relationships remain.';
  END IF;
END $$;
--> statement-breakpoint
ALTER TABLE github_installations ALTER COLUMN workspace_id SET NOT NULL;
--> statement-breakpoint
ALTER TABLE repositories ALTER COLUMN workspace_id SET NOT NULL;
--> statement-breakpoint
ALTER TABLE projects ALTER COLUMN workspace_id SET NOT NULL;
--> statement-breakpoint
ALTER TABLE repository_snapshots ALTER COLUMN workspace_id SET NOT NULL;
--> statement-breakpoint
ALTER TABLE ai_generation_runs ALTER COLUMN workspace_id SET NOT NULL;
--> statement-breakpoint
ALTER TABLE project_content_versions ALTER COLUMN workspace_id SET NOT NULL;
--> statement-breakpoint
ALTER TABLE project_overrides ALTER COLUMN workspace_id SET NOT NULL;
--> statement-breakpoint
ALTER TABLE webhook_deliveries ALTER COLUMN workspace_id SET NOT NULL;
--> statement-breakpoint
ALTER TABLE background_jobs ALTER COLUMN workspace_id SET NOT NULL;
--> statement-breakpoint
ALTER TABLE sync_runs ALTER COLUMN workspace_id SET NOT NULL;
--> statement-breakpoint
ALTER TABLE owner_audit_events ALTER COLUMN workspace_id SET NOT NULL;
--> statement-breakpoint
ALTER TABLE github_installations
  ADD CONSTRAINT github_installations_workspace_fk FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE RESTRICT,
  ADD CONSTRAINT github_installations_id_workspace_unique UNIQUE (id, workspace_id);
--> statement-breakpoint
ALTER TABLE repositories
  ADD CONSTRAINT repositories_workspace_fk FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE RESTRICT,
  ADD CONSTRAINT repositories_id_workspace_unique UNIQUE (id, workspace_id),
  ADD CONSTRAINT repositories_github_id_workspace_unique UNIQUE (github_repository_id, workspace_id),
  ADD CONSTRAINT repositories_installation_workspace_fk FOREIGN KEY (installation_id, workspace_id)
    REFERENCES github_installations(id, workspace_id);
--> statement-breakpoint
ALTER TABLE projects
  ADD CONSTRAINT projects_workspace_fk FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE RESTRICT,
  ADD CONSTRAINT projects_id_repository_workspace_unique UNIQUE (id, repository_id, workspace_id),
  ADD CONSTRAINT projects_id_workspace_unique UNIQUE (id, workspace_id),
  ADD CONSTRAINT projects_repository_workspace_fk FOREIGN KEY (repository_id, workspace_id)
    REFERENCES repositories(id, workspace_id);
--> statement-breakpoint
ALTER TABLE repository_snapshots
  ADD CONSTRAINT repository_snapshots_workspace_fk FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE RESTRICT,
  ADD CONSTRAINT repository_snapshots_id_repository_workspace_unique UNIQUE (id, repository_id, workspace_id),
  ADD CONSTRAINT repository_snapshots_repository_workspace_fk FOREIGN KEY (repository_id, workspace_id)
    REFERENCES repositories(id, workspace_id);
--> statement-breakpoint
ALTER TABLE ai_generation_runs
  ADD CONSTRAINT ai_generation_runs_workspace_fk FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE RESTRICT,
  ADD CONSTRAINT ai_generation_runs_id_project_workspace_unique UNIQUE (id, project_id, workspace_id),
  ADD CONSTRAINT ai_generation_runs_repository_workspace_fk FOREIGN KEY (repository_id, workspace_id)
    REFERENCES repositories(id, workspace_id),
  ADD CONSTRAINT ai_generation_runs_project_repository_workspace_fk FOREIGN KEY (project_id, repository_id, workspace_id)
    REFERENCES projects(id, repository_id, workspace_id),
  ADD CONSTRAINT ai_generation_runs_snapshot_repository_workspace_fk FOREIGN KEY (snapshot_id, repository_id, workspace_id)
    REFERENCES repository_snapshots(id, repository_id, workspace_id);
--> statement-breakpoint
ALTER TABLE project_content_versions
  ADD CONSTRAINT project_content_versions_workspace_fk FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE RESTRICT,
  ADD CONSTRAINT project_content_versions_id_project_workspace_unique UNIQUE (id, project_id, workspace_id),
  ADD CONSTRAINT project_content_versions_project_workspace_fk FOREIGN KEY (project_id, workspace_id)
    REFERENCES projects(id, workspace_id),
  ADD CONSTRAINT project_content_versions_generation_project_workspace_fk FOREIGN KEY (generation_run_id, project_id, workspace_id)
    REFERENCES ai_generation_runs(id, project_id, workspace_id);
--> statement-breakpoint
ALTER TABLE project_overrides
  ADD CONSTRAINT project_overrides_workspace_fk FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE RESTRICT,
  ADD CONSTRAINT project_overrides_project_workspace_fk FOREIGN KEY (project_id, workspace_id)
    REFERENCES projects(id, workspace_id);
--> statement-breakpoint
ALTER TABLE webhook_deliveries
  ADD CONSTRAINT webhook_deliveries_workspace_fk FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE RESTRICT,
  ADD CONSTRAINT webhook_deliveries_id_workspace_unique UNIQUE (id, workspace_id);
--> statement-breakpoint
ALTER TABLE background_jobs
  ADD CONSTRAINT background_jobs_workspace_fk FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE RESTRICT,
  ADD CONSTRAINT background_jobs_webhook_workspace_fk FOREIGN KEY (webhook_delivery_id, workspace_id)
    REFERENCES webhook_deliveries(id, workspace_id);
--> statement-breakpoint
ALTER TABLE sync_runs
  ADD CONSTRAINT sync_runs_workspace_fk FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE RESTRICT,
  ADD CONSTRAINT sync_runs_installation_workspace_fk FOREIGN KEY (installation_id, workspace_id)
    REFERENCES github_installations(id, workspace_id),
  ADD CONSTRAINT sync_runs_repository_workspace_fk FOREIGN KEY (repository_id, workspace_id)
    REFERENCES repositories(id, workspace_id);
--> statement-breakpoint
ALTER TABLE owner_audit_events
  ADD CONSTRAINT owner_audit_events_workspace_fk FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE RESTRICT;
--> statement-breakpoint
ALTER TABLE projects
  ADD CONSTRAINT projects_published_version_workspace_fk
    FOREIGN KEY (current_published_version_id, id, workspace_id)
    REFERENCES project_content_versions(id, project_id, workspace_id);

--> statement-breakpoint
-- Existing database functions must also write the now-required workspace key.
CREATE OR REPLACE FUNCTION approve_and_publish_project(
  p_project_id uuid,
  p_version_id uuid,
  p_actor_github_user_id bigint
)
RETURNS void
LANGUAGE plpgsql
AS $$
DECLARE
  project_row projects%ROWTYPE;
  repository_row repositories%ROWTYPE;
  version_row project_content_versions%ROWTYPE;
BEGIN
  SELECT * INTO project_row
    FROM projects
   WHERE id = p_project_id
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Project not found' USING ERRCODE = 'P0002';
  END IF;

  IF project_row.publication_status <> 'pending_review'
     OR project_row.current_published_version_id IS NOT NULL THEN
    RAISE EXCEPTION 'Project is not awaiting first publication' USING ERRCODE = '23514';
  END IF;

  SELECT * INTO repository_row
    FROM repositories
   WHERE id = project_row.repository_id
     AND workspace_id = project_row.workspace_id
   FOR UPDATE;
  IF NOT FOUND OR repository_row.visibility <> 'public'
     OR repository_row.is_deleted OR repository_row.is_disabled
     OR NOT repository_row.is_accessible OR repository_row.owner_excluded THEN
    RAISE EXCEPTION 'Repository is not eligible for public publication' USING ERRCODE = '23514';
  END IF;

  SELECT * INTO version_row
    FROM project_content_versions
   WHERE id = p_version_id
     AND project_id = p_project_id
     AND workspace_id = project_row.workspace_id
   FOR UPDATE;
  IF NOT FOUND OR version_row.status <> 'draft' THEN
    RAISE EXCEPTION 'A draft version belonging to this project is required' USING ERRCODE = '23514';
  END IF;

  UPDATE project_content_versions
     SET status = 'published'
   WHERE id = p_version_id
     AND project_id = p_project_id
     AND workspace_id = project_row.workspace_id;

  UPDATE projects
     SET publication_status = 'published',
         current_published_version_id = p_version_id,
         approved_by_github_user_id = p_actor_github_user_id,
         approved_at = now(),
         first_published_at = COALESCE(first_published_at, now()),
         unpublished_at = NULL,
         updated_at = now()
   WHERE id = p_project_id
     AND workspace_id = project_row.workspace_id;

  INSERT INTO owner_audit_events
    (workspace_id, actor_github_user_id, action, target_type, target_id, metadata)
  VALUES
    (project_row.workspace_id, p_actor_github_user_id, 'project.first_published', 'project', p_project_id::text,
     jsonb_build_object('version_id', p_version_id));
END;
$$;
--> statement-breakpoint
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
     WHERE repository_id = NEW.id
       AND workspace_id = NEW.workspace_id;

    UPDATE ai_generation_runs
       SET output = NULL,
           usage = NULL,
           status = CASE
             WHEN status IN ('queued', 'running') THEN 'cancelled'::ai_run_status
             ELSE status
           END,
           safe_error_code = 'private_analysis_opt_in_revoked',
           completed_at = COALESCE(completed_at, now())
     WHERE repository_id = NEW.id
       AND workspace_id = NEW.workspace_id;

    UPDATE project_content_versions
       SET content = '{}'::jsonb,
           evidence_references = '[]'::jsonb,
           status = 'rejected'
     WHERE creator = 'ai'
       AND workspace_id = NEW.workspace_id
       AND project_id IN (
         SELECT id FROM projects
          WHERE repository_id = NEW.id
            AND workspace_id = NEW.workspace_id
       );

    UPDATE project_content_versions
       SET status = 'superseded'
     WHERE workspace_id = NEW.workspace_id
       AND id IN (
         SELECT current_published_version_id
           FROM projects
          WHERE repository_id = NEW.id
            AND workspace_id = NEW.workspace_id
       )
       AND status = 'published'
       AND creator <> 'ai';

    UPDATE projects
       SET publication_status = 'pending_review',
           current_published_version_id = NULL,
           unpublished_at = COALESCE(unpublished_at, now()),
           updated_at = now()
     WHERE repository_id = NEW.id
       AND workspace_id = NEW.workspace_id
       AND (publication_status IN ('published', 'pending_review') OR first_published_at IS NOT NULL);

    UPDATE repositories
       SET last_readme_sha = NULL,
           last_readme_path = NULL,
           safe_error_code = 'private_analysis_not_enabled',
           updated_at = now()
     WHERE id = NEW.id
       AND workspace_id = NEW.workspace_id;

    INSERT INTO owner_audit_events (
      workspace_id, actor_github_user_id, action, target_type, target_id, metadata
    )
    SELECT NEW.workspace_id, account_github_id, 'private_repository_ai_opt_in_revoked',
           'github_repository', NEW.id::text,
           jsonb_build_object('fullName', NEW.full_name, 'privateContentScrubbed', true)
      FROM github_installations
     WHERE id = NEW.installation_id
       AND workspace_id = NEW.workspace_id;
  END IF;

  RETURN NEW;
END;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION approve_and_publish_project(uuid, uuid, bigint) FROM PUBLIC;
