CREATE TABLE IF NOT EXISTS assignments (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  school_id UUID REFERENCES schools(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  subject TEXT NOT NULL,
  instructions TEXT NOT NULL,
  grade_levels TEXT[] DEFAULT '{}',
  due_date DATE,
  status TEXT DEFAULT 'published' CHECK (status IN ('draft', 'published', 'archived')),
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE assignments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Operators manage assignments" ON assignments
  FOR ALL USING (
    school_id IN (SELECT id FROM schools WHERE operator_id = auth.uid())
  );

CREATE INDEX IF NOT EXISTS assignments_school_due_idx
ON assignments (school_id, due_date, created_at);
