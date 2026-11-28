-- Enforce the personal-first single-owner installation model.
-- Reinstallation of the same GitHub App installation remains supported.
CREATE UNIQUE INDEX github_installations_one_active_owner_idx
  ON github_installations (account_github_id)
  WHERE uninstalled_at IS NULL;
