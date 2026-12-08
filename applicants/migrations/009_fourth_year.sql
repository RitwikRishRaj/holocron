-- Fourth-year KIIT undergraduates are eligible too.
ALTER TABLE participants DROP CONSTRAINT participants_academic_year_check,
  ADD CONSTRAINT participants_academic_year_check CHECK (academic_year BETWEEN 1 AND 4);
