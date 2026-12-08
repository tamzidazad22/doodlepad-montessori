-- Migration to fix school_classes triggers for service role execution and multi-operator support,
-- and ensure custom_subjects and materials columns exist.

ALTER TABLE public.school_classes ADD COLUMN IF NOT EXISTS custom_subjects jsonb NOT NULL DEFAULT '[]';
ALTER TABLE public.school_classes ADD COLUMN IF NOT EXISTS materials jsonb NOT NULL DEFAULT '[]';

-- Update validate_school_class trigger function
CREATE OR REPLACE FUNCTION public.validate_school_class()
  RETURNS trigger
  LANGUAGE plpgsql
  SET search_path TO ''
AS $function$
DECLARE
  a jsonb;
  o jsonb;
  p jsonb;
  prior jsonb;
  result jsonb := '[]';
  subjects uuid[] := '{}';
  subject uuid;
  is_service boolean;
  current_user_id uuid;
BEGIN
  current_user_id := auth.uid();
  is_service := (current_user_id IS NULL) OR (auth.role() = 'service_role') OR (current_setting('request.jwt.claim.role', true) = 'service_role');

  -- If not service role and has an authenticated user, check permissions
  IF NOT is_service THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.schools WHERE id = NEW.school_id AND operator_id = current_user_id
      UNION
      SELECT 1 FROM public.school_operators WHERE school_id = NEW.school_id AND user_id = current_user_id
      UNION
      SELECT 1 FROM public.staff_members WHERE school_id = NEW.school_id AND user_id = current_user_id AND role = 'teacher_guide'
    ) THEN
      RAISE EXCEPTION 'School owner or authorized staff required by row-level security' USING ERRCODE = '42501';
    END IF;
  END IF;

  IF TG_OP = 'UPDATE' AND (NEW.id <> OLD.id OR NEW.school_id <> OLD.school_id OR NEW.created_at <> OLD.created_at) THEN
    RAISE EXCEPTION 'Class identity cannot change' USING ERRCODE = '23514';
  END IF;

  IF cardinality(NEW.student_ids) > 500 OR cardinality(NEW.guide_ids) > 500 OR
     (NOT NEW.archived AND cardinality(NEW.guide_ids) = 0) OR
     cardinality(NEW.student_ids) <> (SELECT count(DISTINCT x) FROM unnest(NEW.student_ids) x) OR
     cardinality(NEW.guide_ids) <> (SELECT count(DISTINCT x) FROM unnest(NEW.guide_ids) x) THEN
    RAISE EXCEPTION 'Invalid class roster' USING ERRCODE = '23514';
  END IF;

  IF EXISTS (SELECT 1 FROM unnest(NEW.student_ids) x WHERE NOT EXISTS (SELECT 1 FROM public.students s WHERE s.id = x AND s.school_id = NEW.school_id)) OR
     EXISTS (SELECT 1 FROM unnest(NEW.guide_ids) x WHERE NOT EXISTS (SELECT 1 FROM public.staff_members s WHERE s.id = x AND s.school_id = NEW.school_id AND s.role = 'teacher_guide')) THEN
    RAISE EXCEPTION 'People must belong to this school' USING ERRCODE = '23514';
  END IF;

  IF jsonb_array_length(NEW.assignments) > 100 THEN
    RAISE EXCEPTION 'Too many assignments' USING ERRCODE = '23514';
  END IF;

  FOR a IN SELECT value FROM jsonb_array_elements(NEW.assignments) LOOP
    SELECT to_jsonb(cp), cp.subject_id INTO p, subject FROM public.curriculum_plans cp WHERE cp.id = (a->>'plan_id')::uuid AND cp.school_id = NEW.school_id;
    IF p IS NULL OR subject = ANY(subjects) OR coalesce(a->>'approach', '') NOT IN ('together', 'individual', 'combination', 'later') OR jsonb_typeof(a->'overrides') IS DISTINCT FROM 'array' THEN
      RAISE EXCEPTION 'Invalid curriculum assignment' USING ERRCODE = '23514';
    END IF;
    subjects := array_append(subjects, subject);
    prior := NULL;
    IF TG_OP = 'UPDATE' THEN
      SELECT value->'snapshot' INTO prior FROM jsonb_array_elements(OLD.assignments) WHERE value->>'plan_id' = a->>'plan_id';
    END IF;
    p := coalesce(prior, p);
    IF jsonb_array_length(a->'overrides') > 500 OR (SELECT count(*) FROM jsonb_array_elements(a->'overrides')) <> (SELECT count(DISTINCT value->>'student_id') FROM jsonb_array_elements(a->'overrides')) THEN
      RAISE EXCEPTION 'Invalid overrides' USING ERRCODE = '23514';
    END IF;
    FOR o IN SELECT value FROM jsonb_array_elements(a->'overrides') LOOP
      IF coalesce((o->>'student_id')::uuid = ANY(NEW.student_ids), false) = false OR
        (o->>'start_unit' IS NOT NULL AND ((o->>'start_unit')::integer < 0 OR (o->>'start_unit')::integer >= jsonb_array_length(p->'units'))) OR
        char_length(coalesce(o->>'pace', '')) > 300 OR char_length(coalesce(o->>'notes', '')) > 2000 THEN
        RAISE EXCEPTION 'Invalid learner starting point' USING ERRCODE = '23514';
      END IF;
    END LOOP;
    result := result || jsonb_build_array(jsonb_build_object('plan_id', a->>'plan_id', 'approach', a->>'approach', 'overrides', a->'overrides', 'snapshot', p));
  END LOOP;

  NEW.assignments := result;
  NEW.version := CASE WHEN TG_OP = 'INSERT' THEN 1 ELSE OLD.version + 1 END;
  NEW.updated_at := now();
  RETURN NEW;
END;
$function$;

-- Update record_school_class_history trigger function
CREATE OR REPLACE FUNCTION public.record_school_class_history()
  RETURNS trigger
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
AS $function$
DECLARE
  rec_user uuid;
BEGIN
  rec_user := coalesce(
    auth.uid(),
    (SELECT operator_id FROM public.schools WHERE id = NEW.school_id),
    '00000000-0000-0000-0000-000000000000'::uuid
  );
  INSERT INTO public.school_class_history(school_id, class_id, version, recorded_by, state)
  VALUES (NEW.school_id, NEW.id, NEW.version, rec_user, to_jsonb(NEW));
  RETURN NEW;
END;
$function$;

NOTIFY pgrst, 'reload schema';
