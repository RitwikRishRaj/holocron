-- One project submission per team and one evaluation of it, scored on the 18-criterion rubric
-- (six categories of three, 0-5 each, 90 max; criteria order lives in admin/lib/rubric.ts).
ALTER TABLE teams
  ADD COLUMN repo_url text CHECK (char_length(repo_url) <= 300),
  ADD COLUMN live_url text CHECK (char_length(live_url) <= 300),
  ADD COLUMN submitted_at timestamptz,
  ADD COLUMN evaluator_id uuid REFERENCES admin_users(id) ON DELETE SET NULL,
  ADD COLUMN scores smallint[] CHECK (scores IS NULL OR (cardinality(scores) = 18
    AND array_position(scores, NULL) IS NULL AND 0 <= ALL(scores) AND 5 >= ALL(scores))),
  ADD COLUMN compliance text NOT NULL DEFAULT 'not_assessed'
    CHECK (compliance IN ('pass', 'review', 'violation', 'not_assessed')),
  ADD COLUMN eval_notes text CHECK (char_length(eval_notes) <= 4000),
  ADD COLUMN evaluated_at timestamptz,
  ADD CONSTRAINT submission_complete CHECK ((repo_url IS NULL) = (submitted_at IS NULL)
    AND (live_url IS NULL) = (submitted_at IS NULL)),
  ADD CONSTRAINT evaluation_complete CHECK ((scores IS NULL) = (evaluated_at IS NULL));
CREATE INDEX teams_evaluator ON teams(evaluator_id) WHERE evaluator_id IS NOT NULL;

-- Keeps every active evaluator's queue of unscored submissions within one of each other.
-- Targets: floor(pending / evaluators) each, the remainder to those already holding the most,
-- so the fewest submissions move. Excess leaves from the back of a queue (newest first);
-- free work is dealt round-robin, oldest first. Called after every submission and whenever
-- the evaluation page loads, so new, removed or re-roled evaluators are picked up there.
CREATE FUNCTION balance_evaluations() RETURNS void LANGUAGE plpgsql AS $$
DECLARE evaluators int; pending int;
BEGIN
  PERFORM pg_advisory_xact_lock(2027);
  -- Pending work held by a non-evaluator (removed, re-roled) or on a revoked team goes back to the pool.
  UPDATE teams SET evaluator_id = NULL
  WHERE evaluator_id IS NOT NULL AND evaluated_at IS NULL
    AND (status <> 'registered' OR evaluator_id NOT IN
      (SELECT id FROM admin_users WHERE active AND 'evaluator' = ANY(roles)));
  SELECT count(*) INTO evaluators FROM admin_users WHERE active AND 'evaluator' = ANY(roles);
  IF evaluators = 0 THEN RETURN; END IF;
  SELECT count(*) INTO pending FROM teams
  WHERE status = 'registered' AND submitted_at IS NOT NULL AND evaluated_at IS NULL;

  -- 1. Trim queues above their target.
  WITH ev AS (
    SELECT u.id, count(t.id) AS have FROM admin_users u
    LEFT JOIN teams t ON t.evaluator_id = u.id AND t.status = 'registered'
      AND t.submitted_at IS NOT NULL AND t.evaluated_at IS NULL
    WHERE u.active AND 'evaluator' = ANY(u.roles) GROUP BY u.id
  ), target AS (
    SELECT id, pending / evaluators
      + (row_number() OVER (ORDER BY have DESC, id) <= pending % evaluators)::int AS want FROM ev
  ), queued AS (
    SELECT id, evaluator_id, row_number() OVER (PARTITION BY evaluator_id ORDER BY submitted_at, id) AS n
    FROM teams WHERE evaluator_id IS NOT NULL AND status = 'registered'
      AND submitted_at IS NOT NULL AND evaluated_at IS NULL
  )
  UPDATE teams SET evaluator_id = NULL FROM queued q JOIN target g ON g.id = q.evaluator_id
  WHERE teams.id = q.id AND q.n > g.want;

  -- 2. Fill queues below their target. Recomputing the targets gives the same ones: trimming
  --    only lowers counts to their target, which keeps the "holds the most" order.
  WITH ev AS (
    SELECT u.id, count(t.id) AS have FROM admin_users u
    LEFT JOIN teams t ON t.evaluator_id = u.id AND t.status = 'registered'
      AND t.submitted_at IS NOT NULL AND t.evaluated_at IS NULL
    WHERE u.active AND 'evaluator' = ANY(u.roles) GROUP BY u.id
  ), target AS (
    SELECT id, have, pending / evaluators
      + (row_number() OVER (ORDER BY have DESC, id) <= pending % evaluators)::int AS want FROM ev
  ), slots AS (
    SELECT g.id AS evaluator_id, row_number() OVER (ORDER BY s, g.id) AS k
    FROM target g, generate_series(g.have + 1, g.want) s
  ), free AS (
    SELECT id, row_number() OVER (ORDER BY submitted_at, id) AS k FROM teams
    WHERE evaluator_id IS NULL AND status = 'registered'
      AND submitted_at IS NOT NULL AND evaluated_at IS NULL
  )
  UPDATE teams SET evaluator_id = s.evaluator_id FROM free f JOIN slots s USING (k)
  WHERE teams.id = f.id;
END $$;
