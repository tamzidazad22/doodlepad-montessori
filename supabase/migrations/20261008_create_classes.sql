-- Additive: no existing teaching records are replaced or re-associated.
BEGIN;
CREATE TABLE public.school_classes (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 school_id uuid NOT NULL REFERENCES public.schools(id),
 name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 100),
 grouping text NOT NULL DEFAULT 'unspecified' CHECK (grouping IN ('unspecified','same_age','mixed_age')),
 grade_notes text NOT NULL DEFAULT '' CHECK (char_length(grade_notes) <= 300),
 archived boolean NOT NULL DEFAULT false,
 student_ids uuid[] NOT NULL DEFAULT '{}', guide_ids uuid[] NOT NULL DEFAULT '{}',
 assignments jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(assignments) = 'array'),
 version integer NOT NULL DEFAULT 1, updated_at timestamptz NOT NULL DEFAULT now(),
 created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(school_id,id)
);
CREATE UNIQUE INDEX school_class_name_unique ON public.school_classes(school_id,lower(btrim(name))) WHERE NOT archived;
CREATE TABLE public.school_class_history (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 school_id uuid NOT NULL, class_id uuid NOT NULL,
 version integer NOT NULL, recorded_at timestamptz NOT NULL DEFAULT now(),
 recorded_by uuid NOT NULL, state jsonb NOT NULL,
 FOREIGN KEY (school_id,class_id) REFERENCES public.school_classes(school_id,id), UNIQUE(class_id,version)
);
-- Validate all references even for direct authenticated database writes. Plan snapshots
-- pin unit indexes to a curriculum version; later reusable-plan edits cannot shift them.
CREATE FUNCTION public.validate_school_class() RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE a jsonb; o jsonb; p jsonb; prior jsonb; result jsonb := '[]'; subjects uuid[] := '{}'; subject uuid;
BEGIN
 IF NOT EXISTS (SELECT 1 FROM public.schools WHERE id=NEW.school_id AND operator_id=auth.uid()) THEN
   RAISE EXCEPTION 'School owner required by row-level security' USING ERRCODE='42501'; END IF;
 IF TG_OP = 'UPDATE' AND (NEW.id <> OLD.id OR NEW.school_id <> OLD.school_id OR NEW.created_at <> OLD.created_at) THEN
   RAISE EXCEPTION 'Class identity cannot change' USING ERRCODE='23514';
 END IF;
 IF cardinality(NEW.student_ids)>500 OR cardinality(NEW.guide_ids)>500 OR
    (NOT NEW.archived AND cardinality(NEW.guide_ids)=0) OR
    cardinality(NEW.student_ids) <> (SELECT count(DISTINCT x) FROM unnest(NEW.student_ids) x) OR
    cardinality(NEW.guide_ids) <> (SELECT count(DISTINCT x) FROM unnest(NEW.guide_ids) x) THEN
   RAISE EXCEPTION 'Invalid class roster' USING ERRCODE='23514'; END IF;
 IF EXISTS (SELECT 1 FROM unnest(NEW.student_ids) x WHERE NOT EXISTS (SELECT 1 FROM public.students s WHERE s.id=x AND s.school_id=NEW.school_id)) OR
    EXISTS (SELECT 1 FROM unnest(NEW.guide_ids) x WHERE NOT EXISTS (SELECT 1 FROM public.staff_members s WHERE s.id=x AND s.school_id=NEW.school_id AND s.role='teacher_guide')) THEN
   RAISE EXCEPTION 'People must belong to this school' USING ERRCODE='23514'; END IF;
 IF jsonb_array_length(NEW.assignments)>100 THEN RAISE EXCEPTION 'Too many assignments' USING ERRCODE='23514'; END IF;
 FOR a IN SELECT value FROM jsonb_array_elements(NEW.assignments) LOOP
   SELECT to_jsonb(cp), cp.subject_id INTO p,subject FROM public.curriculum_plans cp WHERE cp.id=(a->>'plan_id')::uuid AND cp.school_id=NEW.school_id;
   IF p IS NULL OR subject=ANY(subjects) OR coalesce(a->>'approach','') NOT IN ('together','individual','combination','later') OR jsonb_typeof(a->'overrides') IS DISTINCT FROM 'array' THEN
     RAISE EXCEPTION 'Invalid curriculum assignment' USING ERRCODE='23514'; END IF;
   subjects := array_append(subjects,subject);
   prior := NULL;
   IF TG_OP='UPDATE' THEN SELECT value->'snapshot' INTO prior FROM jsonb_array_elements(OLD.assignments) WHERE value->>'plan_id'=a->>'plan_id'; END IF;
   p := coalesce(prior,p);
   IF jsonb_array_length(a->'overrides')>500 OR (SELECT count(*) FROM jsonb_array_elements(a->'overrides')) <> (SELECT count(DISTINCT value->>'student_id') FROM jsonb_array_elements(a->'overrides')) THEN
     RAISE EXCEPTION 'Invalid overrides' USING ERRCODE='23514'; END IF;
   FOR o IN SELECT value FROM jsonb_array_elements(a->'overrides') LOOP
     IF coalesce((o->>'student_id')::uuid=ANY(NEW.student_ids),false)=false OR
       (o->>'start_unit' IS NOT NULL AND ((o->>'start_unit')::integer<0 OR (o->>'start_unit')::integer>=jsonb_array_length(p->'units'))) OR
       char_length(coalesce(o->>'pace',''))>300 OR char_length(coalesce(o->>'notes',''))>2000 THEN
       RAISE EXCEPTION 'Invalid learner starting point' USING ERRCODE='23514'; END IF;
   END LOOP;
   result := result || jsonb_build_array(jsonb_build_object('plan_id',a->>'plan_id','approach',a->>'approach','overrides',a->'overrides','snapshot',p));
 END LOOP;
 NEW.assignments := result; NEW.version := CASE WHEN TG_OP='INSERT' THEN 1 ELSE OLD.version+1 END; NEW.updated_at := now();
 RETURN NEW;
END; $$;
CREATE TRIGGER validate_school_class BEFORE INSERT OR UPDATE ON public.school_classes FOR EACH ROW EXECUTE FUNCTION public.validate_school_class();
-- Only this trigger can append immutable revisions. No caller-supplied school or author.
CREATE FUNCTION public.record_school_class_history() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
 INSERT INTO public.school_class_history(school_id,class_id,version,recorded_by,state) VALUES(NEW.school_id,NEW.id,NEW.version,auth.uid(),to_jsonb(NEW));
 RETURN NEW;
END; $$;
CREATE TRIGGER record_school_class_history AFTER INSERT OR UPDATE ON public.school_classes FOR EACH ROW EXECUTE FUNCTION public.record_school_class_history();
ALTER TABLE public.school_classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.school_class_history ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners manage classes" ON public.school_classes FOR ALL TO authenticated
 USING (school_id IN (SELECT id FROM public.schools WHERE operator_id=(SELECT auth.uid())))
 WITH CHECK (school_id IN (SELECT id FROM public.schools WHERE operator_id=(SELECT auth.uid())));
CREATE POLICY "Owners read class history" ON public.school_class_history FOR SELECT TO authenticated
 USING (school_id IN (SELECT id FROM public.schools WHERE operator_id=(SELECT auth.uid())));
REVOKE ALL ON public.school_classes,public.school_class_history FROM authenticated;
GRANT SELECT,INSERT,UPDATE ON public.school_classes TO authenticated;
GRANT SELECT ON public.school_class_history TO authenticated;
REVOKE ALL ON public.school_classes,public.school_class_history FROM anon;
REVOKE ALL ON FUNCTION public.record_school_class_history() FROM PUBLIC;
COMMIT;
