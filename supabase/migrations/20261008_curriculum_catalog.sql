BEGIN;
CREATE TABLE public.curriculum_imports (
 school_id uuid NOT NULL REFERENCES public.schools(id), source_key text NOT NULL,
 plan_id uuid NOT NULL REFERENCES public.curriculum_plans(id), provenance jsonb NOT NULL,
 PRIMARY KEY(school_id,source_key)
);
ALTER TABLE public.curriculum_imports ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.curriculum_imports FROM anon,authenticated;
GRANT ALL ON public.curriculum_imports TO service_role;
GRANT SELECT,INSERT ON public.curriculum_subjects,public.curriculum_plans TO service_role;
CREATE FUNCTION public.import_school_curriculum(p_actor uuid,p_school uuid,p_bundles jsonb) RETURNS jsonb
LANGUAGE plpgsql SET search_path='' AS $$
DECLARE b jsonb; p jsonb; a jsonb; sid uuid; pid uuid; saved public.curriculum_plans; result jsonb:='[]';
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.schools WHERE id=p_school AND operator_id=p_actor) THEN RAISE EXCEPTION 'School access denied' USING ERRCODE='42501'; END IF;
 IF jsonb_typeof(p_bundles) IS DISTINCT FROM 'array' OR jsonb_array_length(p_bundles) NOT BETWEEN 1 AND 30 THEN RAISE EXCEPTION 'Choose between 1 and 30 subjects'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_school::text,0));
 FOR b IN SELECT value FROM jsonb_array_elements(p_bundles) LOOP
  IF length(b->>'key') NOT BETWEEN 1 AND 200 OR length(btrim(b->>'name')) NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'Invalid curriculum selection'; END IF;
  SELECT plan_id INTO pid FROM public.curriculum_imports WHERE school_id=p_school AND source_key=b->>'key';
  IF pid IS NULL THEN
   SELECT id INTO sid FROM public.curriculum_subjects WHERE school_id=p_school AND lower(btrim(name))=lower(btrim(b->>'name'));
   IF sid IS NULL THEN INSERT INTO public.curriculum_subjects(school_id,name) VALUES(p_school,btrim(b->>'name')) RETURNING id INTO sid; END IF;
   p:=b->'plan';
   IF jsonb_typeof(p->'units') IS DISTINCT FROM 'array' OR jsonb_array_length(p->'units') NOT BETWEEN 1 AND 60 OR jsonb_typeof(b->'activities') IS DISTINCT FROM 'array' OR jsonb_array_length(b->'activities')<>jsonb_array_length(p->'units') THEN RAISE EXCEPTION 'Topics and activities must match'; END IF;
   INSERT INTO public.curriculum_plans(school_id,subject_id,title,source_type,source_name,source_url,overview,goals,units)
    VALUES(p_school,sid,p->>'title',p->>'source_type',p->>'source_name',p->>'source_url',p->>'overview',p->'goals',p->'units') RETURNING id INTO pid;
   FOR a IN SELECT value FROM jsonb_array_elements(b->'activities') LOOP
    IF (a->>'unit_index')::integer<0 OR (a->>'unit_index')::integer>=jsonb_array_length(p->'units') OR length(a->>'instructions') NOT BETWEEN 1 AND 100000 THEN RAISE EXCEPTION 'Invalid topic instructions'; END IF;
    INSERT INTO public.learning_activities(school_id,plan_id,unit_index,unit_title,title,instructions,goals,created_by,source_snapshot)
     VALUES(p_school,pid,(a->>'unit_index')::integer,p->'units'->((a->>'unit_index')::integer)->>'title',a->>'title',a->>'instructions',a->'goals',p_actor,b->'provenance');
   END LOOP;
   INSERT INTO public.curriculum_imports(school_id,source_key,plan_id,provenance) VALUES(p_school,b->>'key',pid,b->'provenance');
  END IF;
  SELECT * INTO saved FROM public.curriculum_plans WHERE id=pid AND school_id=p_school;
  result:=result||jsonb_build_array(to_jsonb(saved));
 END LOOP;
 RETURN result;
END;
$$;
REVOKE ALL ON FUNCTION public.import_school_curriculum(uuid,uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.import_school_curriculum(uuid,uuid,jsonb) TO service_role;
CREATE TABLE public.school_curriculum_ai_usage(school_id uuid REFERENCES public.schools(id),day date,count integer NOT NULL,PRIMARY KEY(school_id,day));
ALTER TABLE public.school_curriculum_ai_usage ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.school_curriculum_ai_usage FROM anon,authenticated;
GRANT ALL ON public.school_curriculum_ai_usage TO service_role;
CREATE FUNCTION public.claim_curriculum_generation(p_actor uuid,p_school uuid) RETURNS boolean LANGUAGE plpgsql SET search_path='' AS $$
DECLARE n integer;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.schools WHERE id=p_school AND operator_id=p_actor) THEN RAISE EXCEPTION 'School access denied' USING ERRCODE='42501'; END IF;
 INSERT INTO public.school_curriculum_ai_usage(school_id,day,count) VALUES(p_school,CURRENT_DATE,1)
 ON CONFLICT(school_id,day) DO UPDATE SET count=public.school_curriculum_ai_usage.count+1 WHERE public.school_curriculum_ai_usage.count<20 RETURNING count INTO n;
 RETURN n IS NOT NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.claim_curriculum_generation(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.claim_curriculum_generation(uuid,uuid) TO service_role;
COMMIT;
