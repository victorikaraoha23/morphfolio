UPDATE github_installations gi
SET workspace_id = wm.workspace_id
FROM auth_accounts aa
JOIN workspace_memberships wm ON wm.user_id = aa.user_id
WHERE aa.provider = 'github'
  AND aa.provider_account_id = gi.account_github_id::text
  AND gi.workspace_id IS NULL;
--> statement-breakpoint
UPDATE repositories r
SET workspace_id = gi.workspace_id
FROM github_installations gi
WHERE gi.id = r.installation_id
  AND r.workspace_id IS NULL;
--> statement-breakpoint
UPDATE projects p
SET workspace_id = r.workspace_id
FROM repositories r
WHERE r.id = p.repository_id
  AND p.workspace_id IS NULL;
--> statement-breakpoint
UPDATE repository_snapshots s
SET workspace_id = r.workspace_id
FROM repositories r
WHERE r.id = s.repository_id
  AND s.workspace_id IS NULL;
--> statement-breakpoint
UPDATE ai_generation_runs a
SET workspace_id = r.workspace_id
FROM repositories r
WHERE r.id = a.repository_id
  AND a.workspace_id IS NULL;
--> statement-breakpoint
UPDATE project_content_versions v
SET workspace_id = p.workspace_id
FROM projects p
WHERE p.id = v.project_id
  AND v.workspace_id IS NULL;
--> statement-breakpoint
UPDATE project_overrides o
SET workspace_id = p.workspace_id
FROM projects p
WHERE p.id = o.project_id
  AND o.workspace_id IS NULL;
--> statement-breakpoint
UPDATE webhook_deliveries w
SET workspace_id = r.workspace_id
FROM repositories r
WHERE r.github_repository_id = w.github_repository_id
  AND w.workspace_id IS NULL;
--> statement-breakpoint
UPDATE background_jobs j
SET workspace_id = COALESCE(
  (SELECT gi.workspace_id
   FROM github_installations gi
   WHERE gi.github_installation_id::text = j.payload->>'githubInstallationId'
   LIMIT 1),
  (SELECT r.workspace_id
   FROM repositories r
   WHERE r.id = CASE
     WHEN j.payload->>'repositoryId' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     THEN (j.payload->>'repositoryId')::uuid
     ELSE NULL
   END
   LIMIT 1),
  (SELECT w.workspace_id
   FROM webhook_deliveries w
   WHERE w.id = j.webhook_delivery_id
   LIMIT 1)
)
WHERE j.workspace_id IS NULL;
--> statement-breakpoint
UPDATE sync_runs s
SET workspace_id = COALESCE(
  (SELECT gi.workspace_id FROM github_installations gi WHERE gi.id = s.installation_id LIMIT 1),
  (SELECT r.workspace_id FROM repositories r WHERE r.id = s.repository_id LIMIT 1)
)
WHERE s.workspace_id IS NULL;
--> statement-breakpoint
UPDATE owner_audit_events e
SET workspace_id = wm.workspace_id
FROM auth_accounts aa
JOIN workspace_memberships wm ON wm.user_id = aa.user_id
WHERE aa.provider = 'github'
  AND aa.provider_account_id = e.actor_github_user_id::text
  AND e.workspace_id IS NULL;
--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM github_installations WHERE workspace_id IS NULL)
    OR EXISTS (SELECT 1 FROM repositories WHERE workspace_id IS NULL)
    OR EXISTS (SELECT 1 FROM projects WHERE workspace_id IS NULL)
    OR EXISTS (SELECT 1 FROM repository_snapshots WHERE workspace_id IS NULL)
    OR EXISTS (SELECT 1 FROM ai_generation_runs WHERE workspace_id IS NULL)
    OR EXISTS (SELECT 1 FROM project_content_versions WHERE workspace_id IS NULL)
    OR EXISTS (SELECT 1 FROM project_overrides WHERE workspace_id IS NULL)
    OR EXISTS (SELECT 1 FROM webhook_deliveries WHERE workspace_id IS NULL)
    OR EXISTS (SELECT 1 FROM background_jobs WHERE workspace_id IS NULL)
    OR EXISTS (SELECT 1 FROM sync_runs WHERE workspace_id IS NULL)
    OR EXISTS (SELECT 1 FROM owner_audit_events WHERE workspace_id IS NULL)
  THEN
    RAISE EXCEPTION 'Workspace backfill incomplete; resolve unmapped legacy records before continuing.';
  END IF;
END $$;
