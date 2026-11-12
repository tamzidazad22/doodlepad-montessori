-- Admission fees. A school lists its grades and may charge a one-time admission fee per grade.
-- A child is admitted once that fee is paid (or the operator admits them without payment); only
-- admitted children can use the portal and are billed monthly tuition. Backend-only tables: row
-- level security is on with no policies, so only the service role can read or write them.

CREATE TABLE IF NOT EXISTS school_grades (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 60),
  sort_order INTEGER NOT NULL DEFAULT 0,
  -- One-time fee per child entering this grade. Null means the grade has no admission fee.
  admission_fee NUMERIC(10,2) CHECK (admission_fee IS NULL OR (admission_fee > 0 AND admission_fee < 1000000)),
  archived BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE school_grades ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON school_grades FROM anon, authenticated;
GRANT ALL ON school_grades TO service_role;
CREATE UNIQUE INDEX IF NOT EXISTS school_grades_name_idx
  ON school_grades (school_id, lower(btrim(name))) WHERE NOT archived;
CREATE INDEX IF NOT EXISTS school_grades_school_idx ON school_grades (school_id, sort_order);

-- Turn the grades already typed onto students into the school's grade list, in first-seen order.
INSERT INTO school_grades (school_id, name, sort_order)
SELECT school_id, name, (row_number() OVER (PARTITION BY school_id ORDER BY first_seen, name))::int
FROM (
  SELECT school_id, min(btrim(grade_level)) AS name, min(created_at) AS first_seen
  FROM students
  WHERE school_id IS NOT NULL AND char_length(btrim(coalesce(grade_level, ''))) BETWEEN 1 AND 60
  GROUP BY school_id, lower(btrim(grade_level))
) seen
ON CONFLICT DO NOTHING;

ALTER TABLE students ADD COLUMN IF NOT EXISTS grade_id UUID REFERENCES school_grades(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS students_grade_idx ON students (grade_id);
UPDATE students s
SET grade_id = g.id
FROM school_grades g
WHERE s.grade_id IS NULL
  AND g.school_id = s.school_id
  AND NOT g.archived
  AND lower(g.name) = lower(btrim(s.grade_level));

-- Admission. Children already in the school are admitted. The default stays 'admitted' so a
-- student added by any path that predates admission fees is never locked out; the enrolment
-- approval sets 'pending_payment' explicitly when the child's grade has a fee.
ALTER TABLE students ADD COLUMN IF NOT EXISTS admission_status TEXT NOT NULL DEFAULT 'admitted'
  CHECK (admission_status IN ('pending_payment', 'admitted'));
ALTER TABLE students ADD COLUMN IF NOT EXISTS admitted_at TIMESTAMPTZ;
ALTER TABLE students ADD COLUMN IF NOT EXISTS admission_note TEXT;
UPDATE students SET admitted_at = COALESCE(created_at, NOW()) WHERE admitted_at IS NULL;

-- Recurring tuition becomes an explicit choice. Schools that already set a monthly fee keep it on.
ALTER TABLE schools ADD COLUMN IF NOT EXISTS recurring_enabled BOOLEAN NOT NULL DEFAULT FALSE;
UPDATE schools SET recurring_enabled = TRUE WHERE monthly_fee IS NOT NULL AND NOT recurring_enabled;

-- What an invoice is for, and room for discounts later: `amount` stays what the family pays;
-- `list_amount` is the price before any discount and `discount_amount` what was taken off it.
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'other'
  CHECK (kind IN ('admission', 'tuition', 'other'));
UPDATE invoices SET kind = 'tuition' WHERE billing_period IS NOT NULL AND kind = 'other';
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS list_amount NUMERIC(10,2);
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS discount_amount NUMERIC(10,2) NOT NULL DEFAULT 0
  CHECK (discount_amount >= 0);

-- A child has at most one live admission invoice; a voided one can be issued again.
CREATE UNIQUE INDEX IF NOT EXISTS invoices_admission_student_idx
  ON invoices (student_id) WHERE kind = 'admission' AND status <> 'void';
