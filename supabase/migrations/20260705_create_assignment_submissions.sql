CREATE TABLE IF NOT EXISTS assignment_submissions (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  assignment_id UUID REFERENCES assignments(id) ON DELETE CASCADE,
  student_id UUID REFERENCES students(id) ON DELETE CASCADE,
  school_id UUID REFERENCES schools(id) ON DELETE CASCADE,
  response TEXT NOT NULL,
  status TEXT DEFAULT 'submitted' CHECK (status IN ('submitted', 'reviewed', 'returned')),
  feedback TEXT,
  submitted_at TIMESTAMPTZ DEFAULT NOW(),
  reviewed_at TIMESTAMPTZ,
  reviewed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  UNIQUE(assignment_id, student_id)
);

ALTER TABLE assignment_submissions ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'assignment_submissions'
      AND policyname = 'Operators manage assignment submissions'
  ) THEN
    CREATE POLICY "Operators manage assignment submissions" ON assignment_submissions
      FOR ALL USING (
        school_id IN (SELECT id FROM schools WHERE operator_id = auth.uid())
      );
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS assignment_submissions_school_idx
ON assignment_submissions (school_id, status, submitted_at);

CREATE INDEX IF NOT EXISTS assignment_submissions_student_idx
ON assignment_submissions (student_id, submitted_at);
