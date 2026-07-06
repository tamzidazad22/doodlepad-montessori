CREATE TABLE IF NOT EXISTS courses (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  school_id UUID REFERENCES schools(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  subject TEXT NOT NULL,
  description TEXT,
  grade_levels TEXT[] DEFAULT '{}',
  instructor TEXT,
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'draft', 'archived')),
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS quizzes (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  school_id UUID REFERENCES schools(id) ON DELETE CASCADE,
  course_id UUID REFERENCES courses(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  kind TEXT DEFAULT 'quiz' CHECK (kind IN ('quiz', 'exam')),
  description TEXT,
  instructions TEXT,
  grade_levels TEXT[] DEFAULT '{}',
  due_date DATE,
  max_score NUMERIC(5,2) DEFAULT 100,
  status TEXT DEFAULT 'published' CHECK (status IN ('draft', 'published', 'archived')),
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE quizzes ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'courses'
      AND policyname = 'Operators manage courses'
  ) THEN
    CREATE POLICY "Operators manage courses" ON courses
      FOR ALL USING (
        school_id IN (SELECT id FROM schools WHERE operator_id = auth.uid())
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'quizzes'
      AND policyname = 'Operators manage quizzes'
  ) THEN
    CREATE POLICY "Operators manage quizzes" ON quizzes
      FOR ALL USING (
        school_id IN (SELECT id FROM schools WHERE operator_id = auth.uid())
      );
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS courses_school_status_idx
ON courses (school_id, status, created_at);

CREATE INDEX IF NOT EXISTS quizzes_school_status_idx
ON quizzes (school_id, status, due_date);

CREATE INDEX IF NOT EXISTS quizzes_course_id_idx
ON quizzes (course_id)
WHERE course_id IS NOT NULL;
