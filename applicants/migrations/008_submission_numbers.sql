-- Evaluators see submissions only by number, never by team name or code (admins see both).
-- Given once on first submission and kept through resubmissions.
ALTER TABLE teams ADD COLUMN submission_no integer UNIQUE;
CREATE SEQUENCE submission_no_seq OWNED BY teams.submission_no;
UPDATE teams t SET submission_no = s.n
FROM (SELECT id, row_number() OVER (ORDER BY submitted_at, id) AS n FROM teams WHERE submitted_at IS NOT NULL) s
WHERE t.id = s.id;
SELECT setval('submission_no_seq', COALESCE(max(submission_no), 0) + 1, false) FROM teams;
ALTER TABLE teams ADD CONSTRAINT submission_numbered CHECK ((submission_no IS NULL) = (submitted_at IS NULL));
