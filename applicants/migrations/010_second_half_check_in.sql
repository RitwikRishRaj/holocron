-- Second-half check-in: only teams checked in during the first half may check in again.
-- Existing checked_in_at values are the first half.
ALTER TABLE teams
  ADD COLUMN second_checked_in_at timestamptz,
  ADD COLUMN second_checked_in_by uuid REFERENCES admin_users(id) ON DELETE SET NULL,
  ADD CONSTRAINT second_after_first CHECK (second_checked_in_at IS NULL OR checked_in_at IS NOT NULL);

-- Which half the door is checking; one row, flipped by a superadmin on the admin Check-in page.
CREATE TABLE event_state (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  check_in_half smallint NOT NULL DEFAULT 1 CHECK (check_in_half IN (1, 2))
);
INSERT INTO event_state DEFAULT VALUES;
ALTER TABLE event_state ENABLE ROW LEVEL SECURITY;
