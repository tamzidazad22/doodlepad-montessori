-- Invitation-based access. Guides and parents join through an invitation the school creates.
-- Parents are linked to their children, and students sign in with a username a parent or the
-- school sets up. These tables are backend-only: row level security is on with no policies, so
-- only the service role can read or write them.

CREATE TABLE IF NOT EXISTS invitations (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('teacher_guide', 'parent')),
  email TEXT NOT NULL,
  staff_member_id UUID REFERENCES staff_members(id) ON DELETE CASCADE,
  -- Only a hash of the secret token is stored, so a database leak does not expose live links.
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  accepted_at TIMESTAMPTZ,
  accepted_user_id UUID,
  revoked_at TIMESTAMPTZ,
  created_by UUID,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE invitations ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS invitations_school_email_idx ON invitations (school_id, lower(email), role);

-- Which signed-in parents may see which children.
CREATE TABLE IF NOT EXISTS student_guardians (
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  PRIMARY KEY (student_id, user_id)
);
ALTER TABLE student_guardians ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS student_guardians_user_idx ON student_guardians (user_id);

-- A student's own login. New accounts use a username; accounts that existed before this change
-- were matched by email and keep working with username left empty.
CREATE TABLE IF NOT EXISTS student_accounts (
  student_id UUID PRIMARY KEY REFERENCES students(id) ON DELETE CASCADE,
  user_id UUID NOT NULL UNIQUE,
  school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  username TEXT UNIQUE,
  created_by UUID,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE student_accounts ENABLE ROW LEVEL SECURITY;

-- Keep existing accounts working: link confirmed parents and students that were matched by email.
INSERT INTO student_guardians (student_id, user_id, school_id)
SELECT s.id, u.id, s.school_id
FROM students s
JOIN auth.users u ON lower(u.email) = lower(s.parent_email)
WHERE s.parent_email IS NOT NULL
  AND u.email_confirmed_at IS NOT NULL
  AND coalesce(u.raw_app_meta_data ->> 'role', u.raw_user_meta_data ->> 'role') = 'parent'
ON CONFLICT DO NOTHING;

INSERT INTO student_accounts (student_id, user_id, school_id)
SELECT DISTINCT ON (s.id) s.id, u.id, s.school_id
FROM students s
JOIN auth.users u ON lower(u.email) = lower(s.student_email)
WHERE s.student_email IS NOT NULL
  AND u.email_confirmed_at IS NOT NULL
  AND coalesce(u.raw_app_meta_data ->> 'role', u.raw_user_meta_data ->> 'role') = 'student'
ORDER BY s.id, u.created_at
ON CONFLICT DO NOTHING;
