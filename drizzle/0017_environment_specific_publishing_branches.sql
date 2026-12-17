ALTER TABLE portfolio_publication_targets
  DROP CONSTRAINT portfolio_publication_targets_branch_check;
--> statement-breakpoint
ALTER TABLE portfolio_publication_targets
  ADD CONSTRAINT portfolio_publication_targets_branch_check
  CHECK (branch_name IN ('morphfolio-site', 'morphfolio-staging'));
--> statement-breakpoint
ALTER TABLE portfolio_deployments
  DROP CONSTRAINT portfolio_deployments_branch_check;
--> statement-breakpoint
ALTER TABLE portfolio_deployments
  ADD CONSTRAINT portfolio_deployments_branch_check
  CHECK (target_branch IN ('morphfolio-site', 'morphfolio-staging'));
