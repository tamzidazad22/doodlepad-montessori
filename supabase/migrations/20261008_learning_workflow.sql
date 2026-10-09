BEGIN;
CREATE TABLE public.learning_activities (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), school_id uuid NOT NULL REFERENCES public.schools(id),
 plan_id uuid NOT NULL REFERENCES public.curriculum_plans(id), unit_index integer NOT NULL CHECK(unit_index>=0),
 unit_title text NOT NULL, title text NOT NULL CHECK(length(title) BETWEEN 1 AND 160),
 instructions text NOT NULL DEFAULT '', goals jsonb NOT NULL DEFAULT '[]', materials text NOT NULL DEFAULT '', resources jsonb NOT NULL DEFAULT '[]',
 legacy_type text CHECK(legacy_type IN ('lesson','course')), legacy_id uuid, source_snapshot jsonb,
 archived boolean NOT NULL DEFAULT false, version integer NOT NULL DEFAULT 1,
 created_by uuid NOT NULL REFERENCES auth.users(id), updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(school_id,id)
);
CREATE UNIQUE INDEX learning_activity_source_unique ON public.learning_activities(school_id,plan_id,unit_index,legacy_type,legacy_id) WHERE legacy_id IS NOT NULL AND NOT archived;
CREATE TABLE public.learning_sessions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), school_id uuid NOT NULL REFERENCES public.schools(id), class_id uuid NOT NULL REFERENCES public.school_classes(id),
 activity_id uuid NOT NULL REFERENCES public.learning_activities(id), activity_snapshot jsonb NOT NULL,
 student_ids uuid[] NOT NULL, guide_ids uuid[] NOT NULL, adaptations jsonb NOT NULL DEFAULT '{}',
 starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL, timezone text NOT NULL DEFAULT 'America/Toronto',
 status text NOT NULL DEFAULT 'planned' CHECK(status IN ('planned','completed','cancelled')), private_notes text NOT NULL DEFAULT '',
 version integer NOT NULL DEFAULT 1, updated_by uuid NOT NULL REFERENCES auth.users(id), updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK(ends_at>starts_at AND ends_at-starts_at<=interval '24 hours'), UNIQUE(school_id,id)
);
CREATE INDEX learning_sessions_school_time ON public.learning_sessions(school_id,starts_at);
CREATE INDEX learning_sessions_students ON public.learning_sessions USING gin(student_ids);
CREATE TABLE public.learning_session_history (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, session_id uuid NOT NULL REFERENCES public.learning_sessions(id),
 school_id uuid NOT NULL REFERENCES public.schools(id), version integer NOT NULL, state jsonb NOT NULL,
 recorded_by uuid NOT NULL REFERENCES auth.users(id), recorded_at timestamptz NOT NULL DEFAULT now(), UNIQUE(session_id,version)
);
CREATE TABLE public.learning_records (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), school_id uuid NOT NULL REFERENCES public.schools(id),
 session_id uuid NOT NULL REFERENCES public.learning_sessions(id), student_id uuid NOT NULL REFERENCES public.students(id),
 attendance text NOT NULL DEFAULT 'unknown' CHECK(attendance IN ('unknown','present','absent','late','excused')),
 completion text NOT NULL DEFAULT 'not_started' CHECK(completion IN ('not_started','in_progress','completed')),
 understanding text NOT NULL DEFAULT 'not_observed' CHECK(understanding IN ('not_observed','emerging','developing','secure')),
 goal_refs jsonb NOT NULL DEFAULT '[]', private_note text NOT NULL DEFAULT '', student_feedback text NOT NULL DEFAULT '', family_update text NOT NULL DEFAULT '',
 version integer NOT NULL DEFAULT 1, updated_by uuid NOT NULL REFERENCES auth.users(id), updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(session_id,student_id)
);
CREATE TABLE public.learning_work (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), school_id uuid NOT NULL REFERENCES public.schools(id), session_id uuid NOT NULL REFERENCES public.learning_sessions(id),
 student_id uuid NOT NULL REFERENCES public.students(id), response text NOT NULL CHECK(length(response) BETWEEN 1 AND 10000), resources jsonb NOT NULL DEFAULT '[]',
 version integer NOT NULL DEFAULT 1, submitted_at timestamptz NOT NULL DEFAULT now(), UNIQUE(session_id,student_id)
);
CREATE TABLE public.family_learning_updates (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), school_id uuid NOT NULL REFERENCES public.schools(id), session_id uuid NOT NULL REFERENCES public.learning_sessions(id),
 student_id uuid NOT NULL REFERENCES public.students(id), title text NOT NULL, body text NOT NULL,
 completion text NOT NULL, understanding text NOT NULL, goals jsonb NOT NULL, published_by uuid NOT NULL REFERENCES auth.users(id), published_at timestamptz NOT NULL DEFAULT now(), UNIQUE(session_id,student_id)
);
CREATE TABLE public.learning_files (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), school_id uuid NOT NULL REFERENCES public.schools(id), path text NOT NULL UNIQUE,
 name text NOT NULL, media_type text NOT NULL, session_id uuid REFERENCES public.learning_sessions(id), bytes integer NOT NULL CHECK(bytes>0 AND bytes<=10485760), uploaded_by uuid NOT NULL REFERENCES auth.users(id), created_at timestamptz NOT NULL DEFAULT now()
);
-- None of these tables can be accessed through the public Data API. Role projections
-- and user-scoped writes are enforced by authenticated server handlers and the RPCs below.
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['learning_activities','learning_sessions','learning_session_history','learning_records','learning_work','family_learning_updates','learning_files'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated',t);
  EXECUTE format('GRANT ALL ON public.%I TO service_role',t);
 END LOOP;
END $$;
GRANT USAGE, SELECT ON SEQUENCE public.learning_session_history_id_seq TO service_role;

CREATE FUNCTION public.can_facilitate_learning(p_actor uuid,p_class uuid) RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM public.school_classes c JOIN public.schools s ON s.id=c.school_id WHERE c.id=p_class AND
 (s.operator_id=p_actor OR EXISTS(SELECT 1 FROM public.staff_members g WHERE g.school_id=c.school_id AND g.user_id=p_actor AND g.status='active' AND g.role='teacher_guide' AND g.id=ANY(c.guide_ids))));
$$;
CREATE FUNCTION public.save_learning_session(p_actor uuid,p_school uuid,p_id uuid,p_version integer,p_data jsonb) RETURNS public.learning_sessions LANGUAGE plpgsql SET search_path='' AS $$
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
 SELECT value INTO assignment FROM jsonb_array_elements(c.assignments) WHERE value->>'plan_id'=a.plan_id::text;
 IF a.id IS NULL OR a.archived OR assignment IS NULL OR assignment->'snapshot'->'units'->a.unit_index->>'title' IS DISTINCT FROM a.unit_title THEN
  RAISE EXCEPTION 'Choose an activity from an assigned curriculum unit' USING ERRCODE='23514'; END IF;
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
CREATE FUNCTION public.save_learning_record(p_actor uuid,p_school uuid,p_session uuid,p_student uuid,p_version integer,p_data jsonb) RETURNS public.learning_records LANGUAGE plpgsql SET search_path='' AS $$
DECLARE s public.learning_sessions; r public.learning_records; saved public.learning_records;
BEGIN
 SELECT * INTO s FROM public.learning_sessions WHERE id=p_session AND school_id=p_school FOR UPDATE;
 IF s.id IS NULL OR NOT public.can_facilitate_learning(p_actor,s.class_id) OR NOT p_student=ANY(s.student_ids) THEN RAISE EXCEPTION 'Learner session access denied' USING ERRCODE='42501'; END IF;
 IF s.status='cancelled' THEN RAISE EXCEPTION 'Cancelled sessions cannot receive observations' USING ERRCODE='23514'; END IF;
 SELECT * INTO r FROM public.learning_records WHERE session_id=p_session AND student_id=p_student FOR UPDATE;
 IF coalesce(r.version,0)<>p_version THEN RAISE EXCEPTION 'Observation changed. Refresh before saving.' USING ERRCODE='40001'; END IF;
 IF jsonb_typeof(p_data->'goal_refs')<>'array' OR NOT ((s.activity_snapshot->'goals') @> (p_data->'goal_refs')) OR length(coalesce(p_data->>'private_note',''))>5000 OR length(coalesce(p_data->>'student_feedback',''))>5000 OR length(coalesce(p_data->>'family_update',''))>5000 THEN RAISE EXCEPTION 'Check learning goals and notes' USING ERRCODE='23514'; END IF;
 INSERT INTO public.learning_records(school_id,session_id,student_id,attendance,completion,understanding,goal_refs,private_note,student_feedback,family_update,updated_by)
 VALUES(p_school,p_session,p_student,p_data->>'attendance',p_data->>'completion',p_data->>'understanding',p_data->'goal_refs',coalesce(p_data->>'private_note',''),coalesce(p_data->>'student_feedback',''),coalesce(p_data->>'family_update',''),p_actor)
 ON CONFLICT(session_id,student_id) DO UPDATE SET attendance=excluded.attendance,completion=excluded.completion,understanding=excluded.understanding,goal_refs=excluded.goal_refs,private_note=excluded.private_note,student_feedback=excluded.student_feedback,family_update=excluded.family_update,updated_by=p_actor,updated_at=now(),version=public.learning_records.version+1 RETURNING * INTO saved;
 RETURN saved;
END $$;
CREATE FUNCTION public.publish_learning_update(p_actor uuid,p_school uuid,p_record uuid,p_version integer,p_publish boolean) RETURNS void LANGUAGE plpgsql SET search_path='' AS $$
DECLARE r public.learning_records; s public.learning_sessions;
BEGIN
 SELECT * INTO r FROM public.learning_records WHERE id=p_record AND school_id=p_school FOR UPDATE;
 SELECT * INTO s FROM public.learning_sessions WHERE id=r.session_id AND school_id=p_school;
 IF r.id IS NULL OR s.id IS NULL OR NOT public.can_facilitate_learning(p_actor,s.class_id) THEN RAISE EXCEPTION 'Publication access denied' USING ERRCODE='42501'; END IF;
 IF r.version<>p_version THEN RAISE EXCEPTION 'Observation changed. Review it before publishing.' USING ERRCODE='40001'; END IF;
 IF NOT p_publish THEN DELETE FROM public.family_learning_updates WHERE session_id=r.session_id AND student_id=r.student_id; RETURN; END IF;
 IF length(btrim(r.family_update))=0 THEN RAISE EXCEPTION 'Write a family update before publishing' USING ERRCODE='23514'; END IF;
 INSERT INTO public.family_learning_updates(school_id,session_id,student_id,title,body,completion,understanding,goals,published_by)
 VALUES(p_school,r.session_id,r.student_id,s.activity_snapshot->>'title',r.family_update,r.completion,r.understanding,r.goal_refs,p_actor)
 ON CONFLICT(session_id,student_id) DO UPDATE SET title=excluded.title,body=excluded.body,completion=excluded.completion,understanding=excluded.understanding,goals=excluded.goals,published_by=p_actor,published_at=now();
END $$;
CREATE FUNCTION public.submit_learning_work(p_actor uuid,p_school uuid,p_student uuid,p_session uuid,p_version integer,p_response text,p_resources jsonb) RETURNS public.learning_work LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE s public.learning_sessions; w public.learning_work; saved public.learning_work;
BEGIN
 SELECT * INTO s FROM public.learning_sessions WHERE id=p_session AND school_id=p_school FOR UPDATE;
 IF s.id IS NULL OR s.status='cancelled' OR NOT p_student=ANY(s.student_ids) OR NOT EXISTS(SELECT 1 FROM public.students st JOIN auth.users u ON lower(u.email)=lower(st.student_email) WHERE st.id=p_student AND st.school_id=p_school AND st.status='active' AND u.id=p_actor) THEN RAISE EXCEPTION 'Student session access denied' USING ERRCODE='42501'; END IF;
 SELECT * INTO w FROM public.learning_work WHERE session_id=p_session AND student_id=p_student FOR UPDATE;
 IF coalesce(w.version,0)<>p_version THEN RAISE EXCEPTION 'Work changed. Refresh before saving.' USING ERRCODE='40001'; END IF;
 INSERT INTO public.learning_work(school_id,student_id,session_id,response,resources) VALUES(p_school,p_student,p_session,p_response,p_resources)
 ON CONFLICT(session_id,student_id) DO UPDATE SET response=excluded.response,resources=excluded.resources,submitted_at=now(),version=public.learning_work.version+1 RETURNING * INTO saved;
 RETURN saved;
END $$;
REVOKE ALL ON FUNCTION public.can_facilitate_learning(uuid,uuid),public.save_learning_session(uuid,uuid,uuid,integer,jsonb),public.save_learning_record(uuid,uuid,uuid,uuid,integer,jsonb),public.publish_learning_update(uuid,uuid,uuid,integer,boolean),public.submit_learning_work(uuid,uuid,uuid,uuid,integer,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.can_facilitate_learning(uuid,uuid),public.save_learning_session(uuid,uuid,uuid,integer,jsonb),public.save_learning_record(uuid,uuid,uuid,uuid,integer,jsonb),public.publish_learning_update(uuid,uuid,uuid,integer,boolean),public.submit_learning_work(uuid,uuid,uuid,uuid,integer,text,jsonb) TO service_role;
-- Private resource bucket. Downloads use short-lived URLs after a fresh role check.
INSERT INTO storage.buckets(id,name,public,file_size_limit,allowed_mime_types) VALUES('learning-resources','learning-resources',false,10485760,ARRAY['application/pdf','image/jpeg','image/png','image/webp','text/plain','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.presentationml.presentation','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']) ON CONFLICT(id) DO NOTHING;
COMMIT;
