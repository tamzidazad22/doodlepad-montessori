-- Migration: multi_program_support
-- Adds programs table, multi_program flag to schools, and program_id to school_classes.

CREATE TABLE IF NOT EXISTS public.programs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 100),
  age_band text DEFAULT '' CHECK (char_length(age_band) <= 50),
  description text DEFAULT '' CHECK (char_length(description) <= 500),
  meeting_location text DEFAULT '' CHECK (char_length(meeting_location) <= 150),
  archived boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS programs_school_name_unique
  ON public.programs(school_id, lower(btrim(name)))
  WHERE NOT archived;

CREATE INDEX IF NOT EXISTS programs_school_id_idx
  ON public.programs(school_id);

ALTER TABLE public.schools
  ADD COLUMN IF NOT EXISTS multi_program boolean NOT NULL DEFAULT false;

ALTER TABLE public.school_classes
  ADD COLUMN IF NOT EXISTS program_id uuid REFERENCES public.programs(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS school_classes_program_id_idx
  ON public.school_classes(program_id);

-- Enable RLS on programs
ALTER TABLE public.programs ENABLE ROW LEVEL SECURITY;

-- Standard RLS policy for school members (operators and staff)
DROP POLICY IF EXISTS "school_members_programs" ON public.programs;
CREATE POLICY "school_members_programs" ON public.programs
  FOR ALL
  TO authenticated
  USING (
    school_id IN (
      SELECT id FROM public.schools WHERE operator_id = auth.uid()
      UNION
      SELECT school_id FROM public.school_operators WHERE user_id = auth.uid() AND status = 'active'
      UNION
      SELECT school_id FROM public.staff_members WHERE user_id = auth.uid() AND status = 'active'
    )
  )
  WITH CHECK (
    school_id IN (
      SELECT id FROM public.schools WHERE operator_id = auth.uid()
      UNION
      SELECT school_id FROM public.school_operators WHERE user_id = auth.uid() AND status = 'active'
      UNION
      SELECT school_id FROM public.staff_members WHERE user_id = auth.uid() AND status = 'active'
    )
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON public.programs TO authenticated;
GRANT ALL ON public.programs TO service_role;

NOTIFY pgrst, 'reload schema';
