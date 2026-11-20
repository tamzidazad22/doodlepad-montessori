-- GB-1: Gradebook skills and per-skill 0-4 mastery scores with attempt history.
-- Additive. Does not touch learning_records or the legacy assignment/grade tables.
-- Tables are private to the backend (RLS on, no policies, no anon/authenticated grants);
-- all writes go through save_gradebook_score, callable by service_role only.
BEGIN;
CREATE TABLE IF NOT EXISTS public.gradebook_skills (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 school_id uuid NOT NULL REFERENCES public.schools(id),
 class_id uuid, -- NULL = school-wide skill
 subject text NOT NULL DEFAULT '' CHECK(char_length(subject)<=120),
 name text NOT NULL CHECK(char_length(btrim(name)) BETWEEN 1 AND 160),
 description text NOT NULL DEFAULT '' CHECK(char_length(description)<=2000),
 source text NOT NULL DEFAULT 'custom' CHECK(source IN ('goal','custom')),
 source_activity_id uuid REFERENCES public.learning_activities(id),
 source_goal text,
 archived boolean NOT NULL DEFAULT false,
 sort_order integer NOT NULL DEFAULT 0,
 created_by uuid NOT NULL REFERENCES auth.users(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 version integer NOT NULL DEFAULT 1,
 UNIQUE(school_id,id),
 FOREIGN KEY(school_id,class_id) REFERENCES public.school_classes(school_id,id)
);
CREATE UNIQUE INDEX IF NOT EXISTS gradebook_skills_name_unique
 ON public.gradebook_skills(school_id,coalesce(class_id,'00000000-0000-0000-0000-000000000000'::uuid),lower(btrim(name))) WHERE NOT archived;
CREATE INDEX IF NOT EXISTS gradebook_skills_school_class ON public.gradebook_skills(school_id,class_id);

CREATE TABLE IF NOT EXISTS public.gradebook_scores (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 school_id uuid NOT NULL REFERENCES public.schools(id),
 student_id uuid NOT NULL REFERENCES public.students(id),
 skill_id uuid NOT NULL REFERENCES public.gradebook_skills(id),
 class_id uuid NOT NULL,
 level smallint NOT NULL CHECK(level BETWEEN 0 AND 4),
 attempt smallint NOT NULL CHECK(attempt>=1),
 assessed_on date NOT NULL DEFAULT current_date,
 session_id uuid REFERENCES public.learning_sessions(id),
 note text NOT NULL DEFAULT '' CHECK(char_length(note)<=2000), -- parent-facing
 evidence jsonb NOT NULL DEFAULT '[]' CHECK(jsonb_typeof(evidence)='array'),
 created_by uuid NOT NULL REFERENCES auth.users(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 version integer NOT NULL DEFAULT 1,
 UNIQUE(student_id,skill_id,attempt),
 FOREIGN KEY(school_id,class_id) REFERENCES public.school_classes(school_id,id)
);
CREATE INDEX IF NOT EXISTS gradebook_scores_school_class ON public.gradebook_scores(school_id,class_id);
CREATE INDEX IF NOT EXISTS gradebook_scores_student_skill ON public.gradebook_scores(student_id,skill_id);
CREATE INDEX IF NOT EXISTS gradebook_scores_skill ON public.gradebook_scores(skill_id);

-- Deny by default: RLS on with no policies; only the service role (backend) may touch the tables.
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['gradebook_skills','gradebook_scores'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated',t);
  EXECUTE format('GRANT ALL ON public.%I TO service_role',t);
 END LOOP;
END $$;

-- p_data: {level, attempt?, assessed_on?, class_id? (school-wide skills only), session_id?, note?, evidence?}
-- New attempt: omit attempt (or send max+1) with p_version 0. Edit: send an existing attempt with its current version.
CREATE OR REPLACE FUNCTION public.save_gradebook_score(p_actor uuid,p_school uuid,p_student uuid,p_skill uuid,p_data jsonb,p_version integer)
RETURNS public.gradebook_scores LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE sk public.gradebook_skills; st public.students; cl public.school_classes; ses public.learning_sessions;
 prior public.gradebook_scores; saved public.gradebook_scores;
 lvl numeric; att integer; max_att integer; class_ref uuid; assessed date; note_text text; ev jsonb; item jsonb;
BEGIN
 IF p_data IS NULL OR jsonb_typeof(p_data)<>'object' THEN RAISE EXCEPTION 'Check the score details' USING ERRCODE='23514'; END IF;
 SELECT * INTO sk FROM public.gradebook_skills WHERE id=p_skill AND school_id=p_school;
 IF sk.id IS NULL OR sk.archived THEN RAISE EXCEPTION 'Choose an active skill from this school' USING ERRCODE='23514'; END IF;
 SELECT * INTO st FROM public.students WHERE id=p_student AND school_id=p_school;
 IF st.id IS NULL THEN RAISE EXCEPTION 'Choose a student from this school' USING ERRCODE='23514'; END IF;
 class_ref := coalesce(sk.class_id,(p_data->>'class_id')::uuid);
 IF class_ref IS NULL OR (sk.class_id IS NOT NULL AND p_data->>'class_id' IS NOT NULL AND (p_data->>'class_id')::uuid<>sk.class_id) THEN
  RAISE EXCEPTION 'Choose the class this score belongs to' USING ERRCODE='23514'; END IF;
 SELECT * INTO cl FROM public.school_classes WHERE id=class_ref AND school_id=p_school;
 IF cl.id IS NULL OR cl.archived OR NOT public.can_facilitate_learning(p_actor,cl.id) THEN RAISE EXCEPTION 'Class access denied' USING ERRCODE='42501'; END IF;
 IF NOT p_student=ANY(cl.student_ids) THEN RAISE EXCEPTION 'This student is not enrolled in the class' USING ERRCODE='23514'; END IF;
 IF jsonb_typeof(p_data->'level')<>'number' THEN RAISE EXCEPTION 'Level must be a whole number from 0 to 4' USING ERRCODE='23514'; END IF;
 lvl := (p_data->>'level')::numeric;
 IF lvl<>trunc(lvl) OR lvl<0 OR lvl>4 THEN RAISE EXCEPTION 'Level must be a whole number from 0 to 4' USING ERRCODE='23514'; END IF;
 note_text := coalesce(p_data->>'note','');
 IF char_length(note_text)>2000 THEN RAISE EXCEPTION 'Notes can be up to 2000 characters' USING ERRCODE='23514'; END IF;
 ev := coalesce(p_data->'evidence','[]'::jsonb);
 IF jsonb_typeof(ev)<>'array' THEN RAISE EXCEPTION 'Evidence must be a list' USING ERRCODE='23514'; END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(ev) LOOP
  IF jsonb_typeof(item)<>'object' OR (item->>'file_id' IS NULL AND item->>'url' IS NULL) THEN RAISE EXCEPTION 'Each evidence item needs a file or link' USING ERRCODE='23514'; END IF;
 END LOOP;
 assessed := coalesce((p_data->>'assessed_on')::date,current_date);
 IF p_data->>'session_id' IS NOT NULL THEN
  SELECT * INTO ses FROM public.learning_sessions WHERE id=(p_data->>'session_id')::uuid AND school_id=p_school;
  IF ses.id IS NULL OR ses.class_id<>cl.id OR NOT p_student=ANY(ses.student_ids) THEN RAISE EXCEPTION 'Choose a session this student attended in this class' USING ERRCODE='23514'; END IF;
 END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_student::text||':'||p_skill::text,0));
 SELECT coalesce(max(attempt),0) INTO max_att FROM public.gradebook_scores WHERE student_id=p_student AND skill_id=p_skill;
 att := coalesce((p_data->>'attempt')::integer,max_att+1);
 IF att<1 OR att>max_att+1 THEN RAISE EXCEPTION 'Attempts must be recorded in order' USING ERRCODE='23514'; END IF;
 IF att<=max_att THEN
  SELECT * INTO prior FROM public.gradebook_scores WHERE student_id=p_student AND skill_id=p_skill AND attempt=att AND school_id=p_school FOR UPDATE;
  IF prior.version<>p_version THEN RAISE EXCEPTION 'Score changed. Refresh before saving.' USING ERRCODE='40001'; END IF;
  UPDATE public.gradebook_scores SET level=lvl::smallint,assessed_on=assessed,session_id=(p_data->>'session_id')::uuid,note=note_text,evidence=ev,
   version=version+1,updated_at=now() WHERE id=prior.id RETURNING * INTO saved;
 ELSE
  IF p_version<>0 THEN RAISE EXCEPTION 'Score changed. Refresh before saving.' USING ERRCODE='40001'; END IF;
  INSERT INTO public.gradebook_scores(school_id,student_id,skill_id,class_id,level,attempt,assessed_on,session_id,note,evidence,created_by)
  VALUES(p_school,p_student,p_skill,cl.id,lvl::smallint,att,assessed,(p_data->>'session_id')::uuid,note_text,ev,p_actor) RETURNING * INTO saved;
 END IF;
 RETURN saved;
END $$;
REVOKE ALL ON FUNCTION public.save_gradebook_score(uuid,uuid,uuid,uuid,jsonb,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.save_gradebook_score(uuid,uuid,uuid,uuid,jsonb,integer) TO service_role;
COMMIT;
