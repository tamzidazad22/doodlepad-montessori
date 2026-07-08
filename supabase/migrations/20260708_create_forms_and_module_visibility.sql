ALTER TABLE schools
ADD COLUMN IF NOT EXISTS module_visibility JSONB DEFAULT '{}';

CREATE TABLE IF NOT EXISTS forms (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  school_id UUID REFERENCES schools(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  fields JSONB DEFAULT '[]',
  audience TEXT DEFAULT 'parents' CHECK (audience IN ('parents', 'all')),
  status TEXT DEFAULT 'published' CHECK (status IN ('draft', 'published', 'archived')),
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS form_responses (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  form_id UUID REFERENCES forms(id) ON DELETE CASCADE,
  school_id UUID REFERENCES schools(id) ON DELETE CASCADE,
  student_id UUID REFERENCES students(id) ON DELETE SET NULL,
  parent_email TEXT NOT NULL,
  answers JSONB DEFAULT '{}',
  submitted_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(form_id, parent_email)
);

ALTER TABLE forms ENABLE ROW LEVEL SECURITY;
ALTER TABLE form_responses ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'forms'
      AND policyname = 'Operators manage forms'
  ) THEN
    CREATE POLICY "Operators manage forms" ON forms
      FOR ALL USING (
        school_id IN (SELECT id FROM schools WHERE operator_id = auth.uid())
      );
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'form_responses'
      AND policyname = 'Operators manage form responses'
  ) THEN
    CREATE POLICY "Operators manage form responses" ON form_responses
      FOR ALL USING (
        school_id IN (SELECT id FROM schools WHERE operator_id = auth.uid())
      );
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS forms_school_status_idx
ON forms (school_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS form_responses_school_parent_idx
ON form_responses (school_id, lower(parent_email), submitted_at DESC);
