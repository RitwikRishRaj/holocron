-- Staff sign in with a generated username and 6-digit PIN and may hold several roles.
-- Exactly one superadmin may exist; it is created only by admin/scripts/superadmin.ts.
ALTER TABLE admin_users ADD COLUMN username text, ADD COLUMN roles text[],
  ADD COLUMN created_at timestamptz NOT NULL DEFAULT now();
-- Legacy email/password accounts cannot use PIN login: keep rows for check-in history, deactivate them.
UPDATE admin_users SET username=email, active=false, roles=CASE role
  WHEN 'admin' THEN ARRAY['admin'] WHEN 'reviewer' THEN ARRAY['evaluator'] ELSE ARRAY['receptionist'] END;
DELETE FROM admin_sessions;
ALTER TABLE admin_users ALTER COLUMN username SET NOT NULL, ALTER COLUMN roles SET NOT NULL,
  DROP COLUMN email, DROP COLUMN role,
  ADD CONSTRAINT admin_users_username_key UNIQUE(username),
  ADD CONSTRAINT admin_users_roles_check CHECK(cardinality(roles) > 0
    AND roles <@ ARRAY['superadmin','admin','evaluator','receptionist']);
CREATE UNIQUE INDEX one_superadmin ON admin_users((true)) WHERE 'superadmin' = ANY(roles);
