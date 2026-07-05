CREATE TABLE IF NOT EXISTS staff_members (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  school_id UUID REFERENCES schools(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  name TEXT,
  email TEXT NOT NULL,
  role TEXT DEFAULT 'teacher_guide' CHECK (role IN ('teacher_guide')),
  status TEXT DEFAULT 'invited' CHECK (status IN ('invited', 'active', 'inactive')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(school_id, email)
);

ALTER TABLE staff_members ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'staff_members'
      AND policyname = 'Operators manage staff'
  ) THEN
    CREATE POLICY "Operators manage staff" ON staff_members
      FOR ALL USING (
        school_id IN (SELECT id FROM schools WHERE operator_id = auth.uid())
      );
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS staff_members_school_status_idx
ON staff_members (school_id, status, email);

CREATE INDEX IF NOT EXISTS staff_members_user_id_idx
ON staff_members (user_id)
WHERE user_id IS NOT NULL;
