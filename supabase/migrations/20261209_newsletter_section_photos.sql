-- Migration: 20261209_newsletter_section_photos.sql
-- Description: save_newsletter keeps the optional section photo (imageUrl) and caption (imageCaption).
--
-- Why: the AI Newsletter Studio lets a section carry a photo. Until now save_newsletter rebuilt every
-- section from id/kind/heading/body only, so photos were dropped on save.
-- What: replaces the FUNCTION BODY only (same signature and grants). No tables, no data. imageUrl is an
-- https link or a base64 image data URL up to 700000 characters; imageCaption up to 200 characters.
-- NOT APPLIED: run only when explicitly asked.

CREATE OR REPLACE FUNCTION public.save_newsletter(p_actor uuid,p_school uuid,p_data jsonb,p_version integer)
RETURNS public.newsletters LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE prior public.newsletters; saved public.newsletters; nid uuid; class_ref uuid; d1 date; d2 date;
 t text; secs jsonb; img text; cap text; item jsonb; norm jsonb := '[]'::jsonb; h text; b text; k text; sid text;
BEGIN
 IF p_data IS NULL OR jsonb_typeof(p_data)<>'object' THEN RAISE EXCEPTION 'Check the newsletter details' USING ERRCODE='23514'; END IF;
 IF p_version IS NULL OR p_version<0 THEN RAISE EXCEPTION 'Newsletter changed. Refresh before saving.' USING ERRCODE='PT409'; END IF;
 IF NOT (EXISTS(SELECT 1 FROM public.schools WHERE id=p_school AND operator_id=p_actor)
  OR EXISTS(SELECT 1 FROM public.school_operators WHERE school_id=p_school AND user_id=p_actor AND status='active')) THEN
  RAISE EXCEPTION 'Only school leaders can manage newsletters' USING ERRCODE='42501'; END IF;
 BEGIN
  nid := nullif(p_data->>'id','')::uuid;
  class_ref := nullif(p_data->>'class_id','')::uuid;
  d1 := (p_data->>'date_from')::date;
  d2 := (p_data->>'date_to')::date;
 EXCEPTION WHEN others THEN RAISE EXCEPTION 'Check the class and dates' USING ERRCODE='23514'; END;
 IF d1 IS NULL OR d2 IS NULL OR d2<d1 OR d2-d1>93 THEN RAISE EXCEPTION 'Choose a date range of up to 93 days' USING ERRCODE='23514'; END IF;
 IF class_ref IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.school_classes WHERE id=class_ref AND school_id=p_school) THEN
  RAISE EXCEPTION 'Class not found' USING ERRCODE='42501'; END IF;
 IF jsonb_typeof(p_data->'title')<>'string' THEN RAISE EXCEPTION 'Add a title' USING ERRCODE='23514'; END IF;
 t := btrim(p_data->>'title');
 IF char_length(t) NOT BETWEEN 1 AND 160 THEN RAISE EXCEPTION 'The title needs 1 to 160 characters' USING ERRCODE='23514'; END IF;
 secs := coalesce(p_data->'sections','[]'::jsonb);
 IF jsonb_typeof(secs)<>'array' OR jsonb_array_length(secs)>12 THEN RAISE EXCEPTION 'A newsletter can have up to 12 sections' USING ERRCODE='23514'; END IF;
 FOR item IN SELECT value FROM jsonb_array_elements(secs) LOOP
  IF jsonb_typeof(item)<>'object' OR jsonb_typeof(item->'id')<>'string' OR jsonb_typeof(item->'kind')<>'string'
   OR jsonb_typeof(item->'heading')<>'string' OR jsonb_typeof(item->'body')<>'string' THEN
   RAISE EXCEPTION 'Each section needs an id, kind, heading and body' USING ERRCODE='23514'; END IF;
  sid := item->>'id'; k := item->>'kind'; h := item->>'heading'; b := item->>'body';
  IF char_length(sid) NOT BETWEEN 1 AND 64 THEN RAISE EXCEPTION 'Check the section ids' USING ERRCODE='23514'; END IF;
  IF k NOT IN ('theme','sessions','skills','text') THEN RAISE EXCEPTION 'Unknown section kind' USING ERRCODE='23514'; END IF;
  IF char_length(h)>120 THEN RAISE EXCEPTION 'A heading can be up to 120 characters' USING ERRCODE='23514'; END IF;
  IF char_length(b)>5000 THEN RAISE EXCEPTION 'A section can be up to 5000 characters' USING ERRCODE='23514'; END IF;
  img := CASE WHEN jsonb_typeof(item->'imageUrl')='string' THEN item->>'imageUrl' END;
  cap := CASE WHEN jsonb_typeof(item->'imageCaption')='string' THEN item->>'imageCaption' END;
  IF img IS NOT NULL AND (char_length(img)>700000 OR img !~* '^(https://[^[:space:]]+|data:image/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+)$') THEN
   RAISE EXCEPTION 'A section photo must be an uploaded image or a secure image link' USING ERRCODE='23514'; END IF;
  IF cap IS NOT NULL AND char_length(cap)>200 THEN RAISE EXCEPTION 'A photo caption can be up to 200 characters' USING ERRCODE='23514'; END IF;
  norm := norm||jsonb_build_array(jsonb_build_object('id',sid,'kind',k,'heading',h,'body',b)
   ||CASE WHEN img IS NOT NULL AND img<>'' THEN jsonb_build_object('imageUrl',img) ELSE '{}'::jsonb END
   ||CASE WHEN cap IS NOT NULL AND cap<>'' THEN jsonb_build_object('imageCaption',cap) ELSE '{}'::jsonb END);
 END LOOP;
 IF nid IS NOT NULL THEN
  SELECT * INTO prior FROM public.newsletters WHERE id=nid AND school_id=p_school FOR UPDATE;
  IF prior.id IS NULL THEN RAISE EXCEPTION 'Newsletter not found' USING ERRCODE='42501'; END IF;
  IF prior.status<>'draft' THEN RAISE EXCEPTION 'Sent newsletters cannot be edited' USING ERRCODE='23514'; END IF;
  IF prior.version<>p_version THEN RAISE EXCEPTION 'Newsletter changed. Refresh before saving.' USING ERRCODE='PT409'; END IF;
  UPDATE public.newsletters SET class_id=class_ref,title=t,date_from=d1,date_to=d2,sections=norm,version=version+1,updated_at=now()
   WHERE id=nid AND school_id=p_school AND status='draft' RETURNING * INTO saved;
 ELSE
  IF p_version<>0 THEN RAISE EXCEPTION 'Newsletter changed. Refresh before saving.' USING ERRCODE='PT409'; END IF;
  INSERT INTO public.newsletters(school_id,class_id,title,date_from,date_to,sections,created_by)
  VALUES(p_school,class_ref,t,d1,d2,norm,p_actor) RETURNING * INTO saved;
 END IF;
 RETURN saved;
END $$;
REVOKE ALL ON FUNCTION public.save_newsletter(uuid,uuid,jsonb,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.save_newsletter(uuid,uuid,jsonb,integer) TO service_role;
