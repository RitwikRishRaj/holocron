# Database

Authoritative schema: `migrations/001_initial.sql`. `scripts/migrate.ts` applies every `migrations/NNN_*.sql` not yet recorded, in order, in one transaction under an advisory lock. Never modify an applied migration in production: add the next numbered file. `002` enables RLS for Supabase; `003` switches staff accounts to username + PIN with hybrid roles; `004` folds consents, tickets and check-ins into `teams` and drops the approval step. `005` adds the `team_standing` view: the first 100 active teams in sign-up order are confirmed, later ones are waitlisted (derived on read, so a revocation promotes the next team).

- teams: UUID primary identity (also the QR seed), random public ID, name, status (registered/revoked), credential hash, idempotency hash, payload hash, consent (six declarations, policy versions, time), ticket hash, check-in time and organizer, timestamps.
- participants: team name (kept equal to the team's by a composite foreign key), positions 0–2, leader iff position 0, eligibility year 1–4 (migration 009), contact data, active membership. Deferred constraint triggers require three members per team at commit.
- admin_users/admin_sessions: generated username, scrypt PIN digest, roles array (superadmin/admin/evaluator/receptionist, any number of superadmins); removing staff deletes the row (check-ins keep their time, `checked_in_by` becomes NULL). `teams.admitted` marks a waitlisted team a superadmin admitted by hand: confirmed on top of the cap (migration 006); hashed expiring session tokens.
- Submissions and evaluation are columns on teams (migration 007): `repo_url`, `live_url`, `submitted_at`; `evaluator_id` (who holds or scored it), `scores` (18 smallints 0-5 in rubric order), `compliance`, `eval_notes`, `evaluated_at`. `balance_evaluations()` keeps evaluator queues even. `submission_no` (migration 008) is the anonymous number evaluators see; given once on first submission.
- registration_audit_events: no participant payloads, action and actor IDs.
- rate_limits: atomic fixed-window counters shared by all instances.

Partial unique indexes cover normalized team name, roll, and email for active registrations. Name normalization: NFKC, trim, whitespace collapse, lowercase. Email: trim and lowercase; roll: trim and uppercase. Revocation atomically releases participant constraints and the team name. Revoked tickets remain revoked; new registrations receive new IDs. No self-service cancellation is exposed.

A roster deletion without team deletion fails the deferred constraint. Retention deletion deletes teams (cascading private records); audit team references become null. Preserve or anonymize actor audit records according to approved policy. Backup retention must match the published privacy policy.

`010` adds the second-half check-in (`teams.second_checked_in_at`/`second_checked_in_by`, only after a first-half check-in) and the one-row `event_state` table holding which half the door is checking.
