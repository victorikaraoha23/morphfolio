CREATE TABLE ai_usage_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE RESTRICT,
  repository_id uuid REFERENCES repositories(id) ON DELETE SET NULL,
  feature text NOT NULL CHECK (feature IN ('repository_profile', 'portfolio_profile')),
  input_hash text NOT NULL,
  status text NOT NULL DEFAULT 'reserved' CHECK (status IN ('reserved', 'succeeded', 'failed')),
  safe_error_code text,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);
--> statement-breakpoint
CREATE INDEX ai_usage_events_workspace_created_idx ON ai_usage_events(workspace_id, created_at);
--> statement-breakpoint
CREATE INDEX ai_usage_events_repository_created_idx ON ai_usage_events(repository_id, created_at);
