-- Reusable, school-owned curriculum. Class delivery choices belong in future assignments.
BEGIN;
CREATE TABLE public.curriculum_subjects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 100),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (school_id, id)
);
CREATE UNIQUE INDEX curriculum_subject_name_unique ON public.curriculum_subjects(school_id, lower(btrim(name)));
CREATE TABLE public.curriculum_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  subject_id uuid NOT NULL,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 160),
  source_type text NOT NULL CHECK (source_type IN ('existing', 'school_created', 'blended')),
  source_name text NOT NULL DEFAULT '' CHECK (char_length(source_name) <= 300),
  source_url text NOT NULL DEFAULT '' CHECK (source_url = '' OR source_url ~* '^https?://'),
  overview text NOT NULL DEFAULT '' CHECK (char_length(overview) <= 5000),
  goals jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(goals) = 'array'),
  units jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(units) = 'array'),
  version integer NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (school_id, subject_id) REFERENCES public.curriculum_subjects(school_id, id)
);
CREATE INDEX curriculum_plans_subject_idx ON public.curriculum_plans(school_id, subject_id);
CREATE FUNCTION public.update_curriculum_plan_version() RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  NEW.updated_at = now();
  NEW.version = OLD.version + 1;
  RETURN NEW;
END;
$$;
CREATE TRIGGER curriculum_plan_updated BEFORE UPDATE ON public.curriculum_plans
FOR EACH ROW EXECUTE FUNCTION public.update_curriculum_plan_version();
ALTER TABLE public.curriculum_subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.curriculum_plans ENABLE ROW LEVEL SECURITY;
CREATE POLICY "School owners manage curriculum subjects" ON public.curriculum_subjects FOR ALL TO authenticated
USING (school_id IN (SELECT id FROM public.schools WHERE operator_id = (SELECT auth.uid())))
WITH CHECK (school_id IN (SELECT id FROM public.schools WHERE operator_id = (SELECT auth.uid())));
CREATE POLICY "School owners manage curriculum plans" ON public.curriculum_plans FOR ALL TO authenticated
USING (school_id IN (SELECT id FROM public.schools WHERE operator_id = (SELECT auth.uid())))
WITH CHECK (school_id IN (SELECT id FROM public.schools WHERE operator_id = (SELECT auth.uid())));
GRANT SELECT, INSERT, UPDATE ON public.curriculum_subjects, public.curriculum_plans TO authenticated;
REVOKE ALL ON public.curriculum_subjects, public.curriculum_plans FROM anon;
COMMIT;
