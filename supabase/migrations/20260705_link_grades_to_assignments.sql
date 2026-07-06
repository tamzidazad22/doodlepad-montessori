ALTER TABLE grades
ADD COLUMN IF NOT EXISTS assignment_id UUID REFERENCES assignments(id) ON DELETE SET NULL,
ADD COLUMN IF NOT EXISTS assignment_submission_id UUID REFERENCES assignment_submissions(id) ON DELETE SET NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'grades_assignment_submission_id_key'
  ) THEN
    ALTER TABLE grades
    ADD CONSTRAINT grades_assignment_submission_id_key UNIQUE (assignment_submission_id);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS grades_assignment_id_idx
ON grades (assignment_id)
WHERE assignment_id IS NOT NULL;
