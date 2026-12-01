-- Consent, ticket and check-in are one row per team, so they live on teams.
-- Teams no longer wait for approval: they are 'registered' until revoked.
ALTER TABLE teams
  ADD COLUMN terms_version text, ADD COLUMN privacy_version text,
  ADD COLUMN declarations jsonb, ADD COLUMN consented_at timestamptz,
  ADD COLUMN ticket_hash text UNIQUE,
  ADD COLUMN checked_in_at timestamptz, ADD COLUMN checked_in_by uuid REFERENCES admin_users(id);
-- Recreated below; dropped first because removing a foreign key also alters teams.
ALTER TABLE participants DROP CONSTRAINT participants_team_id_fkey;
ALTER TABLE registration_audit_events DROP CONSTRAINT registration_audit_events_team_id_fkey;
UPDATE teams t SET terms_version=c.terms_version, privacy_version=c.privacy_version,
  declarations=c.declarations, consented_at=c.consent_timestamp
  FROM registration_consents c WHERE c.team_id=t.id;
UPDATE teams t SET ticket_hash=k.verification_token_hash, checked_in_at=i.checked_in_at, checked_in_by=i.checked_in_by
  FROM tickets k LEFT JOIN check_ins i ON i.ticket_id=k.id WHERE k.team_id=t.id;

-- Issued QR codes are derived from the old ticket id; adopt it as the team id so they keep working.
UPDATE participants p SET team_id=k.id FROM tickets k WHERE k.team_id=p.team_id;
UPDATE registration_audit_events e SET team_id=k.id FROM tickets k WHERE k.team_id=e.team_id;
CREATE TEMP TABLE ticket_ids ON COMMIT DROP AS SELECT team_id, id FROM tickets;
DROP TABLE check_ins, tickets, registration_consents;
UPDATE teams t SET id=k.id FROM ticket_ids k WHERE k.team_id=t.id;
-- Run the deferred roster checks now; Postgres refuses ALTER TABLE while they are pending.
SET CONSTRAINTS ALL IMMEDIATE;

ALTER TABLE teams DROP CONSTRAINT teams_status_check;
UPDATE teams SET status='registered' WHERE status<>'revoked';
ALTER TABLE teams ALTER COLUMN status SET DEFAULT 'registered',
  ADD CONSTRAINT teams_status_check CHECK(status IN ('registered','revoked')),
  ALTER COLUMN terms_version SET NOT NULL, ALTER COLUMN privacy_version SET NOT NULL,
  ALTER COLUMN declarations SET NOT NULL, ALTER COLUMN consented_at SET NOT NULL,
  ALTER COLUMN consented_at SET DEFAULT now(), ALTER COLUMN ticket_hash SET NOT NULL,
  ADD CONSTRAINT teams_id_name UNIQUE(id, team_name);

-- Team name shown beside each member; the composite key keeps it equal to teams.team_name.
ALTER TABLE participants ADD COLUMN team_name text;
UPDATE participants p SET team_name=t.team_name FROM teams t WHERE t.id=p.team_id;
ALTER TABLE participants ALTER COLUMN team_name SET NOT NULL,
  ADD CONSTRAINT participants_team_fkey FOREIGN KEY(team_id, team_name)
    REFERENCES teams(id, team_name) ON UPDATE CASCADE ON DELETE CASCADE;
ALTER TABLE registration_audit_events ADD CONSTRAINT registration_audit_events_team_id_fkey
  FOREIGN KEY(team_id) REFERENCES teams(id) ON DELETE SET NULL;
