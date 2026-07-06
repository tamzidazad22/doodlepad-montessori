ALTER TABLE quizzes
ADD COLUMN IF NOT EXISTS questions JSONB DEFAULT '[]';

ALTER TABLE grades
ADD COLUMN IF NOT EXISTS quiz_id UUID REFERENCES quizzes(id) ON DELETE SET NULL,
ADD COLUMN IF NOT EXISTS quiz_attempt_id UUID;

CREATE TABLE IF NOT EXISTS quiz_attempts (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  quiz_id UUID REFERENCES quizzes(id) ON DELETE CASCADE,
  student_id UUID REFERENCES students(id) ON DELETE CASCADE,
  school_id UUID REFERENCES schools(id) ON DELETE CASCADE,
  answers JSONB DEFAULT '{}',
  status TEXT DEFAULT 'submitted' CHECK (status IN ('submitted', 'reviewed', 'returned')),
  score NUMERIC(5,2),
  max_score NUMERIC(5,2) DEFAULT 100,
  feedback TEXT,
  submitted_at TIMESTAMPTZ DEFAULT NOW(),
  reviewed_at TIMESTAMPTZ,
  reviewed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  UNIQUE(quiz_id, student_id)
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'grades_quiz_attempt_id_key'
  ) THEN
    ALTER TABLE grades
    ADD CONSTRAINT grades_quiz_attempt_id_key UNIQUE (quiz_attempt_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'grades_quiz_attempt_id_fkey'
  ) THEN
    ALTER TABLE grades
    ADD CONSTRAINT grades_quiz_attempt_id_fkey FOREIGN KEY (quiz_attempt_id)
    REFERENCES quiz_attempts(id) ON DELETE SET NULL;
  END IF;
END $$;

ALTER TABLE quiz_attempts ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'quiz_attempts'
      AND policyname = 'Operators manage quiz attempts'
  ) THEN
    CREATE POLICY "Operators manage quiz attempts" ON quiz_attempts
      FOR ALL USING (
        school_id IN (SELECT id FROM schools WHERE operator_id = auth.uid())
      );
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS quiz_attempts_school_status_idx
ON quiz_attempts (school_id, status, submitted_at);

CREATE INDEX IF NOT EXISTS quiz_attempts_student_idx
ON quiz_attempts (student_id, submitted_at);

CREATE INDEX IF NOT EXISTS grades_quiz_id_idx
ON grades (quiz_id)
WHERE quiz_id IS NOT NULL;
