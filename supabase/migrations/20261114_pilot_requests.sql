-- Pilot requests: leads captured from the public /pilot page. The company follows up by
-- call; this is not self-serve signup, so no auth user is created here.
CREATE TABLE IF NOT EXISTS pilot_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'new'
    CHECK (status IN ('new', 'contacted', 'scheduled', 'won', 'lost')),
  school_name text NOT NULL CHECK (char_length(school_name) BETWEEN 1 AND 200),
  contact_name text NOT NULL CHECK (char_length(contact_name) BETWEEN 1 AND 120),
  email text NOT NULL CHECK (char_length(email) BETWEEN 3 AND 200),
  phone text CHECK (phone IS NULL OR char_length(phone) <= 40),
  student_count int CHECK (student_count IS NULL OR (student_count >= 0 AND student_count <= 100000)),
  teacher_count int CHECK (teacher_count IS NULL OR (teacher_count >= 0 AND teacher_count <= 10000)),
  modules text[] NOT NULL DEFAULT '{}',
  timeline text CHECK (timeline IS NULL OR char_length(timeline) <= 60),
  notes text CHECK (notes IS NULL OR char_length(notes) <= 2000)
);

CREATE INDEX IF NOT EXISTS pilot_requests_created_at_idx ON pilot_requests (created_at DESC);

-- Deny-by-default: RLS on with no policies means no browser client (anon or authenticated)
-- can read or write this table. The public submit API and the admin API both use the
-- service-role key, which bypasses RLS, so lead data never reaches the browser directly.
ALTER TABLE pilot_requests ENABLE ROW LEVEL SECURITY;
