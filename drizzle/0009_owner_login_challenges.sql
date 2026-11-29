CREATE TABLE owner_login_challenges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  request_ip_hash text,
  CONSTRAINT owner_login_challenges_email_check CHECK (length(email) BETWEEN 3 AND 320),
  CONSTRAINT owner_login_challenges_expiry_check CHECK (expires_at > created_at)
);
--> statement-breakpoint
CREATE INDEX owner_login_challenges_email_created_idx ON owner_login_challenges(email, created_at DESC);
--> statement-breakpoint
CREATE INDEX owner_login_challenges_expiry_idx ON owner_login_challenges(expires_at);
