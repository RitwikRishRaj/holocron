-- Capacity: the first 100 active teams in sign-up order are confirmed; later teams are waitlisted.
-- Derived on read, so revoking a confirmed team promotes the next one. Both apps read this view;
-- to change the cap add a migration with CREATE OR REPLACE VIEW (and update WAITLIST_CAP in admin/lib/ops.ts).
-- security_invoker keeps Supabase RLS in force for anyone querying the view.
CREATE VIEW team_standing WITH (security_invoker = true) AS
SELECT id,
  (status = 'registered' AND row_number() OVER (PARTITION BY status ORDER BY created_at, id) > 100) AS waitlisted
FROM teams;
