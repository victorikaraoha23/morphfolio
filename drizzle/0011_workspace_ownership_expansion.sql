ALTER TABLE github_installations ADD COLUMN workspace_id uuid;
--> statement-breakpoint
ALTER TABLE repositories ADD COLUMN workspace_id uuid;
--> statement-breakpoint
ALTER TABLE projects ADD COLUMN workspace_id uuid;
--> statement-breakpoint
ALTER TABLE repository_snapshots ADD COLUMN workspace_id uuid;
--> statement-breakpoint
ALTER TABLE ai_generation_runs ADD COLUMN workspace_id uuid;
--> statement-breakpoint
ALTER TABLE project_content_versions ADD COLUMN workspace_id uuid;
--> statement-breakpoint
ALTER TABLE project_overrides ADD COLUMN workspace_id uuid;
--> statement-breakpoint
ALTER TABLE webhook_deliveries ADD COLUMN workspace_id uuid;
--> statement-breakpoint
ALTER TABLE background_jobs ADD COLUMN workspace_id uuid;
--> statement-breakpoint
ALTER TABLE sync_runs ADD COLUMN workspace_id uuid;
--> statement-breakpoint
ALTER TABLE owner_audit_events ADD COLUMN workspace_id uuid;
--> statement-breakpoint
CREATE INDEX github_installations_workspace_idx ON github_installations(workspace_id);
--> statement-breakpoint
CREATE INDEX repositories_workspace_idx ON repositories(workspace_id);
--> statement-breakpoint
CREATE INDEX projects_workspace_idx ON projects(workspace_id);
--> statement-breakpoint
CREATE INDEX repository_snapshots_workspace_idx ON repository_snapshots(workspace_id);
--> statement-breakpoint
CREATE INDEX ai_generation_runs_workspace_idx ON ai_generation_runs(workspace_id);
--> statement-breakpoint
CREATE INDEX project_content_versions_workspace_idx ON project_content_versions(workspace_id);
--> statement-breakpoint
CREATE INDEX project_overrides_workspace_idx ON project_overrides(workspace_id);
--> statement-breakpoint
CREATE INDEX webhook_deliveries_workspace_idx ON webhook_deliveries(workspace_id);
--> statement-breakpoint
CREATE INDEX background_jobs_workspace_idx ON background_jobs(workspace_id);
--> statement-breakpoint
CREATE INDEX sync_runs_workspace_idx ON sync_runs(workspace_id);
--> statement-breakpoint
CREATE INDEX owner_audit_events_workspace_idx ON owner_audit_events(workspace_id);
