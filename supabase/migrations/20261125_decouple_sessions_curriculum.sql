-- Migration: 20261125_decouple_sessions_curriculum.sql
-- Description: Decouple session scheduling from mandatory curriculum activities.
-- Allows standalone lessons/topics with custom title and notes without requiring a pre-existing activity UUID.

BEGIN;

ALTER TABLE public.learning_sessions ALTER COLUMN activity_id DROP NOT NULL;

CREATE OR REPLACE FUNCTION public.save_learning_session(
  p_actor uuid,
  p_school uuid,
  p_id uuid,
  p_version integer,
  p_data jsonb
) RETURNS public.learning_sessions LANGUAGE plpgsql SET search_path='' AS $$
DECLARE
  c public.school_classes;
  a public.learning_activities;
  prior public.learning_sessions;
  saved public.learning_sessions;
  learners uuid[];
  guides uuid[];
  start_time timestamptz;
  end_time timestamptz;
  session_status text;
  assignment jsonb;
  adapt jsonb;
  sid uuid;
  act_id uuid;
  act_snap jsonb;
  custom_title text;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(p_school::text,0));
  SELECT * INTO c FROM public.school_classes WHERE id=(p_data->>'class_id')::uuid AND school_id=p_school;
  IF c.id IS NULL OR c.archived OR NOT public.can_facilitate_learning(p_actor,c.id) THEN
    RAISE EXCEPTION 'Class access denied' USING ERRCODE='42501';
  END IF;

  IF p_id IS NOT NULL THEN
    SELECT * INTO prior FROM public.learning_sessions WHERE id=p_id AND school_id=p_school FOR UPDATE;
    IF prior.id IS NULL OR NOT public.can_facilitate_learning(p_actor,prior.class_id) THEN
      RAISE EXCEPTION 'Session access denied' USING ERRCODE='42501';
    END IF;
    IF prior.version<>p_version THEN
      RAISE EXCEPTION 'Session changed. Refresh before saving.' USING ERRCODE='40001';
    END IF;
    IF prior.class_id<>c.id THEN
      RAISE EXCEPTION 'A session cannot move to another class' USING ERRCODE='23514';
    END IF;
  END IF;

  -- Determine activity vs standalone custom topic
  custom_title := coalesce(p_data->>'title', p_data->>'topic', p_data->>'custom_topic');

  IF (p_data->>'activity_id') IS NOT NULL AND (p_data->>'activity_id') <> '' THEN
    act_id := (p_data->>'activity_id')::uuid;
    SELECT * INTO a FROM public.learning_activities WHERE id=act_id AND school_id=p_school;
    IF a.id IS NULL OR a.archived THEN
      RAISE EXCEPTION 'Choose a valid activity' USING ERRCODE='23514';
    END IF;
    IF a.plan_id IS NOT NULL THEN
      SELECT value INTO assignment FROM jsonb_array_elements(c.assignments) WHERE value->>'plan_id'=a.plan_id::text;
      IF assignment IS NOT NULL AND assignment->'snapshot'->'units'->a.unit_index->>'title' IS DISTINCT FROM a.unit_title THEN
        RAISE EXCEPTION 'Choose an activity from an assigned curriculum unit' USING ERRCODE='23514';
      END IF;
    END IF;
    act_snap := to_jsonb(a);
  ELSE
    IF custom_title IS NULL OR btrim(custom_title) = '' THEN
      RAISE EXCEPTION 'Choose an activity or enter a class topic' USING ERRCODE='23514';
    END IF;
    act_id := NULL;
    act_snap := jsonb_build_object(
      'id', gen_random_uuid(),
      'school_id', p_school,
      'plan_id', null,
      'unit_index', null,
      'unit_title', null,
      'title', custom_title,
      'instructions', coalesce(p_data->>'instructions', ''),
      'goals', coalesce(p_data->'goals', '[]'::jsonb),
      'materials', coalesce(p_data->>'materials', ''),
      'resources', coalesce(p_data->'resources', '[]'::jsonb),
      'archived', false,
      'version', 1
    );
  END IF;

  SELECT coalesce(array_agg(value::uuid),'{}') INTO learners FROM jsonb_array_elements_text(p_data->'student_ids');
  SELECT coalesce(array_agg(value::uuid),'{}') INTO guides FROM jsonb_array_elements_text(p_data->'guide_ids');
  IF cardinality(learners)=0 OR cardinality(guides)=0 OR NOT learners<@c.student_ids OR NOT guides<@c.guide_ids OR
  cardinality(learners)<>(SELECT count(DISTINCT x) FROM unnest(learners) x) OR cardinality(guides)<>(SELECT count(DISTINCT x) FROM unnest(guides) x) OR
  EXISTS(SELECT 1 FROM unnest(learners) x WHERE NOT EXISTS(SELECT 1 FROM public.students WHERE id=x AND school_id=p_school AND status='active')) OR
  EXISTS(SELECT 1 FROM unnest(guides) x WHERE NOT EXISTS(SELECT 1 FROM public.staff_members WHERE id=x AND school_id=p_school AND status='active')) THEN
    RAISE EXCEPTION 'Choose active students and guides from this class' USING ERRCODE='23514';
  END IF;

  start_time := (p_data->>'starts_at')::timestamptz;
  end_time := (p_data->>'ends_at')::timestamptz;
  session_status := p_data->>'status';

  IF session_status NOT IN ('planned','completed','cancelled') OR end_time<=start_time OR end_time-start_time>interval '24 hours' OR NOT EXISTS(SELECT 1 FROM pg_timezone_names WHERE name=p_data->>'timezone') THEN
    RAISE EXCEPTION 'Check session dates and timezone' USING ERRCODE='23514';
  END IF;

  IF prior.id IS NOT NULL AND EXISTS(SELECT 1 FROM public.learning_records WHERE session_id=prior.id UNION ALL SELECT 1 FROM public.learning_work WHERE session_id=prior.id) AND (prior.activity_id IS DISTINCT FROM act_id OR prior.student_ids<>learners) THEN
    RAISE EXCEPTION 'Preserve the activity and learner roster after work or observations are recorded' USING ERRCODE='23514';
  END IF;

  IF session_status<>'cancelled' AND EXISTS(SELECT 1 FROM public.learning_sessions s WHERE s.school_id=p_school AND s.id IS DISTINCT FROM p_id AND s.status<>'cancelled' AND s.starts_at<end_time AND s.ends_at>start_time AND (s.student_ids&&learners OR s.guide_ids&&guides)) THEN
    RAISE EXCEPTION 'A student or guide already has a session at this time' USING ERRCODE='23P01';
  END IF;

  adapt := coalesce(p_data->'adaptations','{}');
  IF jsonb_typeof(adapt)<>'object' OR EXISTS(SELECT 1 FROM jsonb_each_text(adapt) e WHERE NOT e.key=ANY(learners::text[]) OR length(e.value)>2000) OR length(coalesce(p_data->>'private_notes',''))>5000 THEN
    RAISE EXCEPTION 'Check private adaptations and notes' USING ERRCODE='23514';
  END IF;

  sid := coalesce(p_id, gen_random_uuid());
  IF p_id IS NULL THEN
    INSERT INTO public.learning_sessions(id,school_id,class_id,activity_id,activity_snapshot,student_ids,guide_ids,adaptations,starts_at,ends_at,timezone,status,private_notes,updated_by)
    VALUES(sid,p_school,c.id,act_id,act_snap,learners,guides,adapt,start_time,end_time,p_data->>'timezone',session_status,coalesce(p_data->>'private_notes',''),p_actor)
    RETURNING * INTO saved;
  ELSE
    UPDATE public.learning_sessions SET
      activity_id=act_id,
      activity_snapshot=CASE WHEN prior.activity_id IS NOT DISTINCT FROM act_id AND prior.activity_id IS NOT NULL THEN prior.activity_snapshot ELSE act_snap END,
      student_ids=learners,
      guide_ids=guides,
      adaptations=adapt,
      starts_at=start_time,
      ends_at=end_time,
      timezone=p_data->>'timezone',
      status=session_status,
      private_notes=coalesce(p_data->>'private_notes',''),
      version=version+1,
      updated_at=now(),
      updated_by=p_actor
    WHERE id=sid
    RETURNING * INTO saved;
  END IF;

  INSERT INTO public.learning_session_history(session_id,school_id,version,state,recorded_by)
  VALUES(sid,p_school,saved.version,to_jsonb(saved),p_actor);

  RETURN saved;
END $$;

COMMIT;
