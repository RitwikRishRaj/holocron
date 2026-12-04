-- Several superadmins may exist (created or promoted by admin/scripts/superadmin.ts).
DROP INDEX one_superadmin;

-- Removing staff deletes the row; check-ins keep their time and lose who scanned them.
-- (registration_audit_events.actor_id has no FK, so the audit trail keeps the old id.)
ALTER TABLE teams DROP CONSTRAINT teams_checked_in_by_fkey,
  ADD CONSTRAINT teams_checked_in_by_fkey FOREIGN KEY(checked_in_by) REFERENCES admin_users(id) ON DELETE SET NULL;
DELETE FROM admin_users WHERE NOT active;

-- A superadmin may admit a waitlisted team by hand. Admitted teams are confirmed on top of the
-- cap, so admitting never bumps a team that was already confirmed.
ALTER TABLE teams ADD COLUMN admitted boolean NOT NULL DEFAULT false;
CREATE OR REPLACE VIEW team_standing WITH (security_invoker = true) AS
SELECT id,
  (status = 'registered' AND NOT admitted
    AND row_number() OVER (PARTITION BY status ORDER BY created_at, id) > 100) AS waitlisted
FROM teams;
