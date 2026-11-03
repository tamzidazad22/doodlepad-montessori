-- Families. A family is the school's record of a parent or guardian and their children. The
-- operator creates it, the parent joins it through an invitation, and both can manage the
-- children in it. Backend-only: row level security is on with no policies.

CREATE TABLE IF NOT EXISTS families (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  -- The parent's login, set when they accept the invitation.
  user_id UUID,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE families ENABLE ROW LEVEL SECURITY;
CREATE UNIQUE INDEX IF NOT EXISTS families_school_email_idx ON families (school_id, lower(email));
CREATE INDEX IF NOT EXISTS families_user_idx ON families (user_id);

ALTER TABLE students ADD COLUMN IF NOT EXISTS family_id UUID REFERENCES families(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS students_family_idx ON students (family_id);

ALTER TABLE invitations ADD COLUMN IF NOT EXISTS family_id UUID REFERENCES families(id) ON DELETE CASCADE;

-- Parent access now comes from the family; the per-child link table is no longer needed.
DROP TABLE IF EXISTS student_guardians;

-- Turn the parent details already typed onto students into families, one per parent email.
INSERT INTO families (school_id, name, email, phone)
SELECT DISTINCT ON (school_id, lower(trim(parent_email)))
  school_id,
  COALESCE(NULLIF(trim(parent_name), ''), split_part(trim(parent_email), '@', 1)),
  lower(trim(parent_email)),
  NULLIF(trim(parent_phone), '')
FROM students
WHERE school_id IS NOT NULL AND NULLIF(trim(parent_email), '') IS NOT NULL
ORDER BY school_id, lower(trim(parent_email)), created_at
ON CONFLICT DO NOTHING;

UPDATE students s
SET family_id = f.id
FROM families f
WHERE s.family_id IS NULL
  AND f.school_id = s.school_id
  AND lower(f.email) = lower(trim(s.parent_email));
