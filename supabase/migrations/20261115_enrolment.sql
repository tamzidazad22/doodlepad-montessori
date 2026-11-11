-- Enrolment. A school shares one public form; a parent applies for one or more children; the
-- operator reviews each application and approving it creates (or extends) the family and
-- invites the parent. Backend-only: row level security is on with no policies, so only the
-- service role (the public submit API and the operator routes) can read or write these tables.

-- One enrolment form per school. The token is the unguessable part of the public link.
CREATE TABLE IF NOT EXISTS enrolment_forms (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  school_id UUID NOT NULL UNIQUE REFERENCES schools(id) ON DELETE CASCADE,
  token TEXT NOT NULL UNIQUE,
  -- Closed until the operator opens it; closing stops new applications without losing any.
  is_open BOOLEAN NOT NULL DEFAULT FALSE,
  intro TEXT CHECK (intro IS NULL OR char_length(intro) <= 2000),
  program_details TEXT CHECK (program_details IS NULL OR char_length(program_details) <= 4000),
  -- Activities a parent can consent to for each child, one per entry.
  activities TEXT[] NOT NULL DEFAULT '{}',
  waiver_text TEXT CHECK (waiver_text IS NULL OR char_length(waiver_text) <= 8000),
  terms_text TEXT CHECK (terms_text IS NULL OR char_length(terms_text) <= 8000),
  sibling_discount_note TEXT CHECK (sibling_discount_note IS NULL OR char_length(sibling_discount_note) <= 500),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE enrolment_forms ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS enrolment_applications (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  form_id UUID NOT NULL REFERENCES enrolment_forms(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  parent_name TEXT NOT NULL CHECK (char_length(parent_name) BETWEEN 1 AND 120),
  parent_email TEXT NOT NULL CHECK (char_length(parent_email) BETWEEN 3 AND 254),
  parent_phone TEXT CHECK (parent_phone IS NULL OR char_length(parent_phone) <= 40),
  home_address TEXT CHECK (home_address IS NULL OR char_length(home_address) <= 300),
  work_address TEXT CHECK (work_address IS NULL OR char_length(work_address) <= 300),
  -- Optional second parent or guardian: { name, email, phone }.
  second_guardian JSONB,
  payment_method TEXT CHECK (payment_method IS NULL OR payment_method IN ('debit', 'credit', 'wire')),
  payment_split BOOLEAN NOT NULL DEFAULT FALSE,
  payment_split_notes TEXT CHECK (payment_split_notes IS NULL OR char_length(payment_split_notes) <= 500),
  -- One entry per child: names, birthday, allergies, cultural notes, consents, photo path.
  children JSONB NOT NULL,
  -- What the parent agreed to and who signed: { program_details, waiver, terms, signed_name }.
  acknowledgements JSONB NOT NULL,
  review_note TEXT CHECK (review_note IS NULL OR char_length(review_note) <= 1000),
  reviewed_at TIMESTAMPTZ,
  reviewed_by UUID,
  -- The family the application was approved into.
  family_id UUID REFERENCES families(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE enrolment_applications ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS enrolment_applications_school_idx
  ON enrolment_applications (school_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS enrolment_applications_email_idx
  ON enrolment_applications (school_id, lower(parent_email));

-- What approval carries onto the family and each child.
ALTER TABLE families ADD COLUMN IF NOT EXISTS home_address TEXT;
ALTER TABLE families ADD COLUMN IF NOT EXISTS work_address TEXT;
ALTER TABLE families ADD COLUMN IF NOT EXISTS second_guardian JSONB;
ALTER TABLE families ADD COLUMN IF NOT EXISTS payment_method TEXT
  CHECK (payment_method IS NULL OR payment_method IN ('debit', 'credit', 'wire'));
ALTER TABLE families ADD COLUMN IF NOT EXISTS payment_split_notes TEXT;

ALTER TABLE students ADD COLUMN IF NOT EXISTS preferred_name TEXT;
ALTER TABLE students ADD COLUMN IF NOT EXISTS allergies TEXT;
ALTER TABLE students ADD COLUMN IF NOT EXISTS cultural_notes TEXT;
ALTER TABLE students ADD COLUMN IF NOT EXISTS consented_activities TEXT[] NOT NULL DEFAULT '{}';
-- Path in the private "enrolment-photos" storage bucket (created by the app on first upload).
ALTER TABLE students ADD COLUMN IF NOT EXISTS photo_path TEXT;
