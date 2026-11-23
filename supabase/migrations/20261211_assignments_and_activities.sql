-- Assignments & Activities: structured assignments with multi-modal submission and grading.
-- Additive. Private to the backend: RLS on, no policies, no anon/authenticated grants; the API
-- routes (service role) enforce who may read or write which row.
BEGIN;

CREATE TABLE IF NOT EXISTS public.assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  class_id uuid REFERENCES public.school_classes(id) ON DELETE SET NULL,
  session_id uuid REFERENCES public.learning_sessions(id) ON DELETE SET NULL,
  title text NOT NULL,
  subject text NOT NULL DEFAULT 'General',
  instructions text NOT NULL DEFAULT '',
  objectives text[] NOT NULL DEFAULT '{}',
  submission_types text[] NOT NULL DEFAULT '{text}',
  grading_type text NOT NULL DEFAULT 'mastery' CHECK (grading_type IN ('mastery', 'points', 'complete')),
  points integer NOT NULL DEFAULT 100,
  due_date timestamptz,
  status text NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published', 'archived')),
  quiz_data jsonb NOT NULL DEFAULT '[]',
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Support upgrade from legacy schema if table already existed without new columns
ALTER TABLE public.assignments ADD COLUMN IF NOT EXISTS class_id uuid REFERENCES public.school_classes(id) ON DELETE SET NULL;
ALTER TABLE public.assignments ADD COLUMN IF NOT EXISTS session_id uuid REFERENCES public.learning_sessions(id) ON DELETE SET NULL;
ALTER TABLE public.assignments ADD COLUMN IF NOT EXISTS objectives text[] NOT NULL DEFAULT '{}';
ALTER TABLE public.assignments ADD COLUMN IF NOT EXISTS submission_types text[] NOT NULL DEFAULT '{text}';
ALTER TABLE public.assignments ADD COLUMN IF NOT EXISTS grading_type text NOT NULL DEFAULT 'mastery';
ALTER TABLE public.assignments ADD COLUMN IF NOT EXISTS points integer NOT NULL DEFAULT 100;
ALTER TABLE public.assignments ADD COLUMN IF NOT EXISTS quiz_data jsonb NOT NULL DEFAULT '[]';
ALTER TABLE public.assignments ADD COLUMN IF NOT EXISTS allow_peer_showcase boolean NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS assignments_school_class ON public.assignments(school_id, class_id);
CREATE INDEX IF NOT EXISTS assignments_school_status ON public.assignments(school_id, status);

ALTER TABLE public.assignments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.assignments FROM anon, authenticated;
GRANT ALL ON public.assignments TO service_role;

CREATE TABLE IF NOT EXISTS public.assignment_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id uuid NOT NULL REFERENCES public.assignments(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  submission_type text NOT NULL DEFAULT 'text',
  response text NOT NULL DEFAULT '',
  attachments jsonb NOT NULL DEFAULT '[]',
  quiz_answers jsonb NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'reviewed', 'returned', 'revision_requested')),
  score numeric,
  mastery_rating integer CHECK (mastery_rating BETWEEN 0 AND 4),
  feedback text,
  revision_note text,
  submitted_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz,
  reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  UNIQUE(assignment_id, student_id)
);

-- Support upgrade from legacy schema if table already existed without new columns
ALTER TABLE public.assignment_submissions ADD COLUMN IF NOT EXISTS submission_type text NOT NULL DEFAULT 'text';
ALTER TABLE public.assignment_submissions ADD COLUMN IF NOT EXISTS attachments jsonb NOT NULL DEFAULT '[]';
ALTER TABLE public.assignment_submissions ADD COLUMN IF NOT EXISTS quiz_answers jsonb NOT NULL DEFAULT '{}';
ALTER TABLE public.assignment_submissions ADD COLUMN IF NOT EXISTS score numeric;
ALTER TABLE public.assignment_submissions ADD COLUMN IF NOT EXISTS mastery_rating integer;
ALTER TABLE public.assignment_submissions ADD COLUMN IF NOT EXISTS revision_note text;

ALTER TABLE public.assignment_submissions DROP CONSTRAINT IF EXISTS assignment_submissions_status_check;
ALTER TABLE public.assignment_submissions ADD CONSTRAINT assignment_submissions_status_check CHECK (status IN ('submitted', 'reviewed', 'returned', 'revision_requested'));

CREATE INDEX IF NOT EXISTS submissions_assignment ON public.assignment_submissions(assignment_id);
CREATE INDEX IF NOT EXISTS submissions_student ON public.assignment_submissions(school_id, student_id);

ALTER TABLE public.assignment_submissions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.assignment_submissions FROM anon, authenticated;
GRANT ALL ON public.assignment_submissions TO service_role;

COMMIT;
