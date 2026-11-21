-- NL-1: Newsletter composer drafts (family newsletter built from a date range, school-wide or per class).
-- Additive. Private to the backend: RLS on, no policies, no anon/authenticated grants; all writes
-- go through save_newsletter and mark_newsletter_sent, callable by service_role only. 'sent' rows are
-- immutable. NOT applied by this commit. NL-2 amended this file in place (mark_newsletter_sent); it has
-- never been applied anywhere, so no second migration file is needed.
BEGIN;
CREATE TABLE IF NOT EXISTS public.newsletters (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 school_id uuid NOT NULL REFERENCES public.schools(id),
 class_id uuid, -- NULL = all families
 title text NOT NULL CHECK(char_length(btrim(title)) BETWEEN 1 AND 160),
 date_from date NOT NULL,
 date_to date NOT NULL,
 sections jsonb NOT NULL DEFAULT '[]' CHECK(jsonb_typeof(sections)='array' AND jsonb_array_length(sections)<=12),
 status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','sent')),
 sent_at timestamptz,
 recipient_count integer CHECK(recipient_count IS NULL OR recipient_count>=0),
 created_by uuid REFERENCES auth.users(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 version integer NOT NULL DEFAULT 1,
 UNIQUE(school_id,id),
 FOREIGN KEY(school_id,class_id) REFERENCES public.school_classes(school_id,id),
 CHECK(date_to>=date_from AND date_to-date_from<=93)
);
CREATE INDEX IF NOT EXISTS newsletters_school_updated ON public.newsletters(school_id,updated_at DESC);

-- Deny by default: RLS on with no policies; only the service role (backend) may touch the table.
ALTER TABLE public.newsletters ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.newsletters FROM anon, authenticated;
GRANT ALL ON public.newsletters TO service_role;

-- p_data: {id? (omit to create), class_id? (omit or null = all families), title, date_from, date_to,
--          sections: [{id, kind: theme|sessions|skills|text, heading (<=120), body (<=5000)}] (<=12)}
-- New draft: p_version 0. Update: the current version, else PT409 (HTTP 409; 40001 hangs the gateway). Sent newsletters are immutable (23514).
-- Operator only (schools.operator_id or an active school_operators row).
CREATE OR REPLACE FUNCTION public.save_newsletter(p_actor uuid,p_school uuid,p_data jsonb,p_version integer)
RETURNS public.newsletters LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE prior public.newsletters; saved public.newsletters; nid uuid; class_ref uuid; d1 date; d2 date;
 t text; secs jsonb; item jsonb; norm jsonb := '[]'::jsonb; h text; b text; k text; sid text;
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
  norm := norm||jsonb_build_array(jsonb_build_object('id',sid,'kind',k,'heading',h,'body',b));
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

-- NL-2: the atomic draft -> sent transition. This is the double-send guard: the app sends email only after
-- this call succeeds. Operator only (same check as save_newsletter). The row must exist in the school, be a
-- draft (else 23514) and match p_version (else PT409). Sets status='sent', sent_at, recipient_count and bumps version.
CREATE OR REPLACE FUNCTION public.mark_newsletter_sent(p_actor uuid,p_school uuid,p_id uuid,p_version integer,p_recipient_count integer)
RETURNS public.newsletters LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE prior public.newsletters; saved public.newsletters;
BEGIN
 IF p_version IS NULL OR p_version<1 THEN RAISE EXCEPTION 'Newsletter changed. Refresh before sending.' USING ERRCODE='PT409'; END IF;
 IF p_recipient_count IS NULL OR p_recipient_count<1 THEN RAISE EXCEPTION 'There are no families to send to' USING ERRCODE='23514'; END IF;
 IF NOT (EXISTS(SELECT 1 FROM public.schools WHERE id=p_school AND operator_id=p_actor)
  OR EXISTS(SELECT 1 FROM public.school_operators WHERE school_id=p_school AND user_id=p_actor AND status='active')) THEN
  RAISE EXCEPTION 'Only school leaders can manage newsletters' USING ERRCODE='42501'; END IF;
 SELECT * INTO prior FROM public.newsletters WHERE id=p_id AND school_id=p_school FOR UPDATE;
 IF prior.id IS NULL THEN RAISE EXCEPTION 'Newsletter not found' USING ERRCODE='42501'; END IF;
 IF prior.status<>'draft' THEN RAISE EXCEPTION 'This newsletter was already sent' USING ERRCODE='23514'; END IF;
 IF prior.version<>p_version THEN RAISE EXCEPTION 'Newsletter changed. Refresh before sending.' USING ERRCODE='PT409'; END IF;
 UPDATE public.newsletters SET status='sent',sent_at=now(),recipient_count=p_recipient_count,version=version+1,updated_at=now()
  WHERE id=p_id AND school_id=p_school AND status='draft' RETURNING * INTO saved;
 RETURN saved;
END $$;
REVOKE ALL ON FUNCTION public.mark_newsletter_sent(uuid,uuid,uuid,integer,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.mark_newsletter_sent(uuid,uuid,uuid,integer,integer) TO service_role;
COMMIT;
