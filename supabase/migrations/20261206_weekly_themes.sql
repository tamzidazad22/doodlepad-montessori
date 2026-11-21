-- WT-1: Weekly inquiry theme (one cross-subject question per week, school-wide or per class).
-- Additive. Private to the backend: RLS on, no policies, no anon/authenticated grants; all
-- writes go through save_weekly_theme, callable by service_role only. NOT applied by this commit.
BEGIN;
CREATE TABLE IF NOT EXISTS public.weekly_themes (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 school_id uuid NOT NULL REFERENCES public.schools(id),
 class_id uuid, -- NULL = school-wide
 week_start date NOT NULL CHECK(extract(isodow FROM week_start)=1), -- Monday, same week as week-calendar.ts mondayOf
 question text NOT NULL CHECK(char_length(btrim(question)) BETWEEN 1 AND 200),
 summary text NOT NULL DEFAULT '' CHECK(char_length(summary)<=1500),
 subject_focus jsonb NOT NULL DEFAULT '[]' CHECK(jsonb_typeof(subject_focus)='array' AND jsonb_array_length(subject_focus)<=8),
 created_by uuid REFERENCES auth.users(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 version integer NOT NULL DEFAULT 1,
 UNIQUE(school_id,id),
 FOREIGN KEY(school_id,class_id) REFERENCES public.school_classes(school_id,id)
);
CREATE UNIQUE INDEX IF NOT EXISTS weekly_themes_one_per_week
 ON public.weekly_themes(school_id,coalesce(class_id,'00000000-0000-0000-0000-000000000000'::uuid),week_start);
CREATE INDEX IF NOT EXISTS weekly_themes_school_week ON public.weekly_themes(school_id,week_start);

-- Deny by default: RLS on with no policies; only the service role (backend) may touch the table.
ALTER TABLE public.weekly_themes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.weekly_themes FROM anon, authenticated;
GRANT ALL ON public.weekly_themes TO service_role;

-- p_data: {class_id? (omit or null = school-wide), week_start (a Monday), question, summary?, subject_focus?}
-- New theme: p_version 0. Update: the current version. Anything else raises PT409 (PostgREST maps it to HTTP 409; 40001 hangs the Supabase gateway).
-- School-wide themes: school operator only (schools.operator_id or an active school_operators row).
-- Class themes: can_facilitate_learning (operator or a guide of the class); class must not be archived.
CREATE OR REPLACE FUNCTION public.save_weekly_theme(p_actor uuid,p_school uuid,p_data jsonb,p_version integer)
RETURNS public.weekly_themes LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE cl public.school_classes; prior public.weekly_themes; saved public.weekly_themes;
 class_ref uuid; wk date; q text; summ text; focus jsonb; item jsonb; norm jsonb := '[]'::jsonb; subj text; foc text; seen text[] := ARRAY[]::text[];
BEGIN
 IF p_data IS NULL OR jsonb_typeof(p_data)<>'object' THEN RAISE EXCEPTION 'Check the theme details' USING ERRCODE='23514'; END IF;
 IF p_version IS NULL OR p_version<0 THEN RAISE EXCEPTION 'Theme changed. Refresh before saving.' USING ERRCODE='PT409'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.schools WHERE id=p_school) THEN RAISE EXCEPTION 'School not found' USING ERRCODE='42501'; END IF;
 BEGIN
  class_ref := nullif(p_data->>'class_id','')::uuid;
  wk := (p_data->>'week_start')::date;
 EXCEPTION WHEN others THEN RAISE EXCEPTION 'Check the class and week' USING ERRCODE='23514'; END;
 IF wk IS NULL OR extract(isodow FROM wk)<>1 THEN RAISE EXCEPTION 'The week must start on a Monday' USING ERRCODE='23514'; END IF;
 IF class_ref IS NULL THEN
  IF NOT (EXISTS(SELECT 1 FROM public.schools WHERE id=p_school AND operator_id=p_actor)
   OR EXISTS(SELECT 1 FROM public.school_operators WHERE school_id=p_school AND user_id=p_actor AND status='active')) THEN
   RAISE EXCEPTION 'Only school leaders can set the school-wide theme' USING ERRCODE='42501'; END IF;
 ELSE
  SELECT * INTO cl FROM public.school_classes WHERE id=class_ref AND school_id=p_school;
  IF cl.id IS NULL OR cl.archived OR NOT public.can_facilitate_learning(p_actor,cl.id) THEN RAISE EXCEPTION 'Class access denied' USING ERRCODE='42501'; END IF;
 END IF;
 IF jsonb_typeof(p_data->'question')<>'string' THEN RAISE EXCEPTION 'Add the weekly question' USING ERRCODE='23514'; END IF;
 q := btrim(p_data->>'question');
 IF char_length(q) NOT BETWEEN 1 AND 200 THEN RAISE EXCEPTION 'The question needs 1 to 200 characters' USING ERRCODE='23514'; END IF;
 IF p_data ? 'summary' AND jsonb_typeof(p_data->'summary')<>'string' THEN RAISE EXCEPTION 'The summary must be text' USING ERRCODE='23514'; END IF;
 summ := coalesce(p_data->>'summary','');
 IF char_length(summ)>1500 THEN RAISE EXCEPTION 'The summary can be up to 1500 characters' USING ERRCODE='23514'; END IF;
 focus := coalesce(p_data->'subject_focus','[]'::jsonb);
 IF jsonb_typeof(focus)<>'array' OR jsonb_array_length(focus)>8 THEN RAISE EXCEPTION 'Subject focus can have up to 8 subjects' USING ERRCODE='23514'; END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(focus) LOOP
  IF jsonb_typeof(item)<>'object' OR jsonb_typeof(item->'subject')<>'string' OR jsonb_typeof(item->'focus')<>'string' THEN
   RAISE EXCEPTION 'Each subject focus needs a subject and a focus' USING ERRCODE='23514'; END IF;
  subj := btrim(item->>'subject'); foc := btrim(item->>'focus');
  IF char_length(subj) NOT BETWEEN 1 AND 60 THEN RAISE EXCEPTION 'Subjects need 1 to 60 characters' USING ERRCODE='23514'; END IF;
  IF char_length(foc)>300 THEN RAISE EXCEPTION 'A subject focus can be up to 300 characters' USING ERRCODE='23514'; END IF;
  IF lower(subj)=ANY(seen) THEN RAISE EXCEPTION 'Each subject can only appear once' USING ERRCODE='23514'; END IF;
  seen := seen||lower(subj);
  norm := norm||jsonb_build_array(jsonb_build_object('subject',subj,'focus',foc));
 END LOOP;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_school::text||':'||coalesce(class_ref::text,'school')||':'||wk::text,0));
 SELECT * INTO prior FROM public.weekly_themes
  WHERE school_id=p_school AND week_start=wk AND class_id IS NOT DISTINCT FROM class_ref FOR UPDATE;
 IF prior.id IS NOT NULL THEN
  IF prior.version<>p_version THEN RAISE EXCEPTION 'Theme changed. Refresh before saving.' USING ERRCODE='PT409'; END IF;
  UPDATE public.weekly_themes SET question=q,summary=summ,subject_focus=norm,version=version+1,updated_at=now()
   WHERE id=prior.id AND school_id=p_school RETURNING * INTO saved;
 ELSE
  IF p_version<>0 THEN RAISE EXCEPTION 'Theme changed. Refresh before saving.' USING ERRCODE='PT409'; END IF;
  INSERT INTO public.weekly_themes(school_id,class_id,week_start,question,summary,subject_focus,created_by)
  VALUES(p_school,class_ref,wk,q,summ,norm,p_actor) RETURNING * INTO saved;
 END IF;
 RETURN saved;
END $$;
REVOKE ALL ON FUNCTION public.save_weekly_theme(uuid,uuid,jsonb,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.save_weekly_theme(uuid,uuid,jsonb,integer) TO service_role;
COMMIT;
