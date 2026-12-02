-- WT-3: Simpler weekly theme. Adds a rich description, a thumbnail and attachments. Only the
-- question is required; subject focus text may now be empty. Additive: old rows keep their plain
-- summary and are still shown. NOT applied by this commit.
-- Version conflicts raise PT409 (PostgREST maps it to HTTP 409; 40001 hangs the Supabase gateway).
BEGIN;
ALTER TABLE public.weekly_themes ADD COLUMN IF NOT EXISTS description_html text NOT NULL DEFAULT '' CHECK(char_length(description_html)<=20000);
ALTER TABLE public.weekly_themes ADD COLUMN IF NOT EXISTS thumbnail_path text;
ALTER TABLE public.weekly_themes ADD COLUMN IF NOT EXISTS attachments jsonb NOT NULL DEFAULT '[]' CHECK(jsonb_typeof(attachments)='array' AND jsonb_array_length(attachments)<=10);

-- p_data: {class_id?, week_start (a Monday), question, summary?, description_html?, thumbnail_path?, attachments?, subject_focus?}
-- Same access rules as before: school-wide themes by the school operator, class themes by can_facilitate_learning.
CREATE OR REPLACE FUNCTION public.save_weekly_theme(p_actor uuid,p_school uuid,p_data jsonb,p_version integer)
RETURNS public.weekly_themes LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE cl public.school_classes; prior public.weekly_themes; saved public.weekly_themes;
 class_ref uuid; wk date; q text; summ text; descr text; thumb text; files jsonb; file jsonb; focus jsonb; item jsonb; norm jsonb := '[]'::jsonb; subj text; foc text; seen text[] := ARRAY[]::text[];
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
 IF p_data ? 'summary' AND jsonb_typeof(p_data->'summary') NOT IN ('string','null') THEN RAISE EXCEPTION 'The summary must be text' USING ERRCODE='23514'; END IF;
 summ := coalesce(p_data->>'summary','');
 IF char_length(summ)>1500 THEN RAISE EXCEPTION 'The summary can be up to 1500 characters' USING ERRCODE='23514'; END IF;
 IF p_data ? 'description_html' AND jsonb_typeof(p_data->'description_html') NOT IN ('string','null') THEN RAISE EXCEPTION 'The description must be text' USING ERRCODE='23514'; END IF;
 descr := coalesce(p_data->>'description_html','');
 IF char_length(descr)>20000 THEN RAISE EXCEPTION 'The description can be up to 20000 characters' USING ERRCODE='23514'; END IF;
 IF p_data ? 'thumbnail_path' AND jsonb_typeof(p_data->'thumbnail_path') NOT IN ('string','null') THEN RAISE EXCEPTION 'The thumbnail is not valid' USING ERRCODE='23514'; END IF;
 thumb := nullif(btrim(coalesce(p_data->>'thumbnail_path','')),'');
 IF thumb IS NOT NULL AND (char_length(thumb)>400 OR thumb NOT LIKE 'weekly-themes/'||p_school::text||'/%' OR position('..' IN thumb)>0) THEN
  RAISE EXCEPTION 'The thumbnail is not valid' USING ERRCODE='23514'; END IF;
 files := coalesce(p_data->'attachments','[]'::jsonb);
 IF jsonb_typeof(files)<>'array' OR jsonb_array_length(files)>10 THEN RAISE EXCEPTION 'Attach up to 10 files' USING ERRCODE='23514'; END IF;
 FOR file IN SELECT value FROM jsonb_array_elements(files) LOOP
  IF jsonb_typeof(file)<>'object' OR jsonb_typeof(file->'name')<>'string' OR jsonb_typeof(file->'path')<>'string'
   OR jsonb_typeof(file->'size')<>'number' OR jsonb_typeof(file->'type')<>'string' THEN
   RAISE EXCEPTION 'An attachment is missing its details' USING ERRCODE='23514'; END IF;
  IF (file->>'path') NOT LIKE 'weekly-themes/'||p_school::text||'/%' OR position('..' IN (file->>'path'))>0 THEN
   RAISE EXCEPTION 'An attachment is not valid' USING ERRCODE='23514'; END IF;
 END LOOP;
 focus := coalesce(p_data->'subject_focus','[]'::jsonb);
 IF jsonb_typeof(focus)<>'array' OR jsonb_array_length(focus)>8 THEN RAISE EXCEPTION 'Subject focus can have up to 8 subjects' USING ERRCODE='23514'; END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(focus) LOOP
  IF jsonb_typeof(item)<>'object' OR jsonb_typeof(item->'subject')<>'string'
   OR (item ? 'focus' AND jsonb_typeof(item->'focus') NOT IN ('string','null')) THEN
   RAISE EXCEPTION 'Each subject needs a name' USING ERRCODE='23514'; END IF;
  subj := btrim(item->>'subject'); foc := btrim(coalesce(item->>'focus',''));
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
  UPDATE public.weekly_themes SET question=q,summary=summ,description_html=descr,thumbnail_path=thumb,attachments=files,subject_focus=norm,version=version+1,updated_at=now()
   WHERE id=prior.id AND school_id=p_school RETURNING * INTO saved;
 ELSE
  IF p_version<>0 THEN RAISE EXCEPTION 'Theme changed. Refresh before saving.' USING ERRCODE='PT409'; END IF;
  INSERT INTO public.weekly_themes(school_id,class_id,week_start,question,summary,description_html,thumbnail_path,attachments,subject_focus,created_by)
  VALUES(p_school,class_ref,wk,q,summ,descr,thumb,files,norm,p_actor) RETURNING * INTO saved;
 END IF;
 RETURN saved;
END $$;
REVOKE ALL ON FUNCTION public.save_weekly_theme(uuid,uuid,jsonb,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.save_weekly_theme(uuid,uuid,jsonb,integer) TO service_role;
COMMIT;
