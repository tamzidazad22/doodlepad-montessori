-- Migration: create_montessori_curriculum
-- Creates montessori_child_plans and montessori_lesson_records tables

CREATE TABLE IF NOT EXISTS public.montessori_child_plans (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  school_id UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  focus_area TEXT NOT NULL DEFAULT 'practical_life',
  notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT montessori_child_plans_school_student_key UNIQUE(school_id, student_id)
);

CREATE TABLE IF NOT EXISTS public.montessori_lesson_records (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  school_id UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  area TEXT NOT NULL CHECK (area IN ('practical_life', 'sensorial', 'language', 'mathematics', 'cultural')),
  sub_area TEXT DEFAULT '',
  activity_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned', 'presented', 'practicing', 'mastered')),
  presented_at TIMESTAMPTZ,
  mastered_at TIMESTAMPTZ,
  repetition_count INTEGER DEFAULT 0,
  engagement_level TEXT DEFAULT 'moderate' CHECK (engagement_level IN ('emerging', 'moderate', 'deep')),
  observation_notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_montessori_records_student ON public.montessori_lesson_records(school_id, student_id, area);
CREATE INDEX IF NOT EXISTS idx_montessori_records_activity ON public.montessori_lesson_records(school_id, activity_name, status);

-- RLS
ALTER TABLE public.montessori_child_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.montessori_lesson_records ENABLE ROW LEVEL SECURITY;

-- Permissive policy: service_role bypasses RLS; authenticated users scoped to their school
DROP POLICY IF EXISTS "school_members_child_plans" ON public.montessori_child_plans;
CREATE POLICY "school_members_child_plans" ON public.montessori_child_plans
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

DROP POLICY IF EXISTS "school_members_lesson_records" ON public.montessori_lesson_records;
CREATE POLICY "school_members_lesson_records" ON public.montessori_lesson_records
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

GRANT SELECT, INSERT, UPDATE, DELETE ON public.montessori_child_plans TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.montessori_lesson_records TO authenticated;
GRANT ALL ON public.montessori_child_plans TO service_role;
GRANT ALL ON public.montessori_lesson_records TO service_role;
