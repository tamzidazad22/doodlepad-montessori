-- Migration: 20261128_class_materials.sql
-- Description: Decouple curriculum from class organizing, adding Canvas-style class materials & standalone topics

BEGIN;

CREATE TABLE IF NOT EXISTS public.class_materials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  class_id uuid NOT NULL REFERENCES public.school_classes(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 200),
  type text NOT NULL CHECK (type IN ('document', 'text', 'media', 'curriculum_topic')),
  content text NOT NULL DEFAULT '',
  url text,
  file_id uuid,
  file_name text,
  file_size integer,
  mime_type text,
  plan_id uuid,
  unit_title text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS class_materials_school_idx ON public.class_materials (school_id);
CREATE INDEX IF NOT EXISTS class_materials_class_idx ON public.class_materials (class_id);
CREATE INDEX IF NOT EXISTS class_materials_created_at_idx ON public.class_materials (created_at DESC);

ALTER TABLE public.class_materials ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'class_materials' AND policyname = 'Operators manage class materials'
  ) THEN
    CREATE POLICY "Operators manage class materials" ON public.class_materials
      FOR ALL
      USING (
        school_id IN (SELECT id FROM public.schools WHERE operator_id = auth.uid())
      )
      WITH CHECK (
        school_id IN (SELECT id FROM public.schools WHERE operator_id = auth.uid())
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'class_materials' AND policyname = 'Guides access class materials'
  ) THEN
    CREATE POLICY "Guides access class materials" ON public.class_materials
      FOR ALL
      USING (
        EXISTS (
          SELECT 1 FROM public.school_classes c
          JOIN public.staff_members sm ON sm.school_id = c.school_id
          WHERE c.id = class_materials.class_id
            AND sm.user_id = auth.uid()
            AND sm.status = 'active'
            AND sm.role = 'teacher_guide'
            AND sm.id = ANY(c.guide_ids)
        )
      )
      WITH CHECK (
        EXISTS (
          SELECT 1 FROM public.school_classes c
          JOIN public.staff_members sm ON sm.school_id = c.school_id
          WHERE c.id = class_materials.class_id
            AND sm.user_id = auth.uid()
            AND sm.status = 'active'
            AND sm.role = 'teacher_guide'
            AND sm.id = ANY(c.guide_ids)
        )
      );
  END IF;
END $$;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.class_materials TO authenticated;
GRANT ALL ON public.class_materials TO service_role;

-- Allow standalone learning activities not bound to curriculum plans
ALTER TABLE public.learning_activities ALTER COLUMN plan_id DROP NOT NULL;
ALTER TABLE public.learning_activities ALTER COLUMN unit_index DROP NOT NULL;
ALTER TABLE public.learning_activities ALTER COLUMN unit_title DROP NOT NULL;

-- Update save_learning_session to decouple session scheduling from mandatory curriculum units
CREATE OR REPLACE FUNCTION public.save_learning_session(p_actor uuid,p_school uuid,p_id uuid,p_version integer,p_data jsonb) RETURNS public.learning_sessions LANGUAGE plpgsql SET search_path='' AS $$
DECLARE c public.school_classes; a public.learning_activities; prior public.learning_sessions; saved public.learning_sessions;
 learners uuid[]; guides uuid[]; start_time timestamptz; end_time timestamptz; session_status text; assignment jsonb; adapt jsonb; sid uuid;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended(p_school::text,0));
 SELECT * INTO c FROM public.school_classes WHERE id=(p_data->>'class_id')::uuid AND school_id=p_school;
 IF c.id IS NULL OR c.archived OR NOT public.can_facilitate_learning(p_actor,c.id) THEN RAISE EXCEPTION 'Class access denied' USING ERRCODE='42501'; END IF;
 IF p_id IS NOT NULL THEN
  SELECT * INTO prior FROM public.learning_sessions WHERE id=p_id AND school_id=p_school FOR UPDATE;
  IF prior.id IS NULL OR NOT public.can_facilitate_learning(p_actor,prior.class_id) THEN RAISE EXCEPTION 'Session access denied' USING ERRCODE='42501'; END IF;
  IF prior.version<>p_version THEN RAISE EXCEPTION 'Session changed. Refresh before saving.' USING ERRCODE='40001'; END IF;
  IF prior.class_id<>c.id THEN RAISE EXCEPTION 'A session cannot move to another class' USING ERRCODE='23514'; END IF;
 END IF;
 SELECT * INTO a FROM public.learning_activities WHERE id=(p_data->>'activity_id')::uuid AND school_id=p_school;
 IF a.id IS NULL OR a.archived THEN
  RAISE EXCEPTION 'Choose a valid activity' USING ERRCODE='23514'; END IF;
 IF a.plan_id IS NOT NULL THEN
  SELECT value INTO assignment FROM jsonb_array_elements(c.assignments) WHERE value->>'plan_id'=a.plan_id::text;
  IF assignment IS NOT NULL AND assignment->'snapshot'->'units'->a.unit_index->>'title' IS DISTINCT FROM a.unit_title THEN
   RAISE EXCEPTION 'Choose an activity from an assigned curriculum unit' USING ERRCODE='23514'; END IF;
 END IF;
 SELECT coalesce(array_agg(value::uuid),'{}') INTO learners FROM jsonb_array_elements_text(p_data->'student_ids');
 SELECT coalesce(array_agg(value::uuid),'{}') INTO guides FROM jsonb_array_elements_text(p_data->'guide_ids');
 IF cardinality(learners)=0 OR cardinality(guides)=0 OR NOT learners<@c.student_ids OR NOT guides<@c.guide_ids OR
 cardinality(learners)<>(SELECT count(DISTINCT x) FROM unnest(learners) x) OR cardinality(guides)<>(SELECT count(DISTINCT x) FROM unnest(guides) x) OR
 EXISTS(SELECT 1 FROM unnest(learners) x WHERE NOT EXISTS(SELECT 1 FROM public.students WHERE id=x AND school_id=p_school AND status='active')) OR
 EXISTS(SELECT 1 FROM unnest(guides) x WHERE NOT EXISTS(SELECT 1 FROM public.staff_members WHERE id=x AND school_id=p_school AND status='active')) THEN
  RAISE EXCEPTION 'Choose active students and guides from this class' USING ERRCODE='23514'; END IF;
 start_time := (p_data->>'starts_at')::timestamptz; end_time := (p_data->>'ends_at')::timestamptz; session_status:=p_data->>'status';
 IF session_status NOT IN ('planned','completed','cancelled') OR end_time<=start_time OR end_time-start_time>interval '24 hours' OR NOT EXISTS(SELECT 1 FROM pg_timezone_names WHERE name=p_data->>'timezone') THEN RAISE EXCEPTION 'Check session dates and timezone' USING ERRCODE='23514'; END IF;
 IF prior.id IS NOT NULL AND EXISTS(SELECT 1 FROM public.learning_records WHERE session_id=prior.id UNION ALL SELECT 1 FROM public.learning_work WHERE session_id=prior.id) AND (prior.activity_id<>a.id OR prior.student_ids<>learners) THEN
  RAISE EXCEPTION 'Preserve the activity and learner roster after work or observations are recorded' USING ERRCODE='23514'; END IF;
 IF session_status<>'cancelled' AND EXISTS(SELECT 1 FROM public.learning_sessions s WHERE s.school_id=p_school AND s.id IS DISTINCT FROM p_id AND s.status<>'cancelled' AND s.starts_at<end_time AND s.ends_at>start_time AND (s.student_ids&&learners OR s.guide_ids&&guides)) THEN
  RAISE EXCEPTION 'A student or guide already has a session at this time' USING ERRCODE='23P01'; END IF;
 adapt:=coalesce(p_data->'adaptations','{}');
 IF jsonb_typeof(adapt)<>'object' OR EXISTS(SELECT 1 FROM jsonb_each_text(adapt) e WHERE NOT e.key=ANY(learners::text[]) OR length(e.value)>2000) OR length(coalesce(p_data->>'private_notes',''))>5000 THEN RAISE EXCEPTION 'Check private adaptations and notes' USING ERRCODE='23514'; END IF;
 sid:=coalesce(p_id,gen_random_uuid());
 IF p_id IS NULL THEN
  INSERT INTO public.learning_sessions(id,school_id,class_id,activity_id,activity_snapshot,student_ids,guide_ids,adaptations,starts_at,ends_at,timezone,status,private_notes,updated_by)
  VALUES(sid,p_school,c.id,a.id,to_jsonb(a),learners,guides,adapt,start_time,end_time,p_data->>'timezone',session_status,coalesce(p_data->>'private_notes',''),p_actor) RETURNING * INTO saved;
 ELSE
  UPDATE public.learning_sessions SET activity_id=a.id,activity_snapshot=CASE WHEN prior.activity_id=a.id THEN prior.activity_snapshot ELSE to_jsonb(a) END,
  student_ids=learners,guide_ids=guides,adaptations=adapt,starts_at=start_time,ends_at=end_time,timezone=p_data->>'timezone',status=session_status,private_notes=coalesce(p_data->>'private_notes',''),version=version+1,updated_at=now(),updated_by=p_actor WHERE id=sid RETURNING * INTO saved;
 END IF;
 INSERT INTO public.learning_session_history(session_id,school_id,version,state,recorded_by) VALUES(sid,p_school,saved.version,to_jsonb(saved),p_actor);
 RETURN saved;
END $$;

COMMIT;
