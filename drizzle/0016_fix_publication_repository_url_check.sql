ALTER TABLE portfolio_publication_targets
  DROP CONSTRAINT portfolio_publication_targets_repo_url_check;
--> statement-breakpoint
ALTER TABLE portfolio_publication_targets
  ADD CONSTRAINT portfolio_publication_targets_repo_url_check
  CHECK (repository_html_url ~ '^https://github[.]com/');
