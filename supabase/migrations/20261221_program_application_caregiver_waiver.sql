-- Migration: program_application_caregiver_waiver
-- Creates the program application store when absent and adds attending-adult waiver capture.

CREATE TABLE IF NOT EXISTS public.program_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  program_id uuid NOT NULL REFERENCES public.programs(id) ON DELETE CASCADE,
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  child_name text NOT NULL,
  child_age text,
  caregiver_name text NOT NULL,
  caregiver_email text NOT NULL,
  caregiver_phone text,
  notes text,
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.program_applications
  ADD COLUMN IF NOT EXISTS caregiver_relationship text,
  ADD COLUMN IF NOT EXISTS waiver_signed boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS waiver_signed_at timestamptz;

CREATE INDEX IF NOT EXISTS program_applications_school_id_idx
  ON public.program_applications(school_id);

CREATE INDEX IF NOT EXISTS program_applications_program_id_idx
  ON public.program_applications(program_id);

ALTER TABLE public.program_applications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "school_members_program_applications" ON public.program_applications;
CREATE POLICY "school_members_program_applications" ON public.program_applications
  FOR SELECT
  TO authenticated
  USING (
    school_id IN (
      SELECT id FROM public.schools WHERE operator_id = auth.uid()
      UNION
      SELECT school_id FROM public.school_operators WHERE user_id = auth.uid() AND status = 'active'
      UNION
      SELECT school_id FROM public.staff_members WHERE user_id = auth.uid() AND status = 'active'
    )
  );

GRANT SELECT ON public.program_applications TO authenticated;
GRANT ALL ON public.program_applications TO service_role;

NOTIFY pgrst, 'reload schema';
