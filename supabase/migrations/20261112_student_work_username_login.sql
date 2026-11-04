-- Students who sign in with a username (a login a parent or the school set up) have no
-- students.student_email, so submit_learning_work refused their work with "Student session access
-- denied". Accept the student's own account link as well as the email match. Nothing else changes.
CREATE OR REPLACE FUNCTION public.submit_learning_work(p_actor uuid,p_school uuid,p_student uuid,p_session uuid,p_version integer,p_response text,p_resources jsonb) RETURNS public.learning_work LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE s public.learning_sessions; w public.learning_work; saved public.learning_work;
BEGIN
 SELECT * INTO s FROM public.learning_sessions WHERE id=p_session AND school_id=p_school FOR UPDATE;
 IF s.id IS NULL OR s.status='cancelled' OR NOT p_student=ANY(s.student_ids) OR NOT EXISTS(
   SELECT 1 FROM public.students st
   WHERE st.id=p_student AND st.school_id=p_school AND st.status='active'
     AND (
       EXISTS(SELECT 1 FROM public.student_accounts sa WHERE sa.student_id=st.id AND sa.school_id=p_school AND sa.user_id=p_actor)
       OR EXISTS(SELECT 1 FROM auth.users u WHERE lower(u.email)=lower(st.student_email) AND u.id=p_actor)
     )
 ) THEN RAISE EXCEPTION 'Student session access denied' USING ERRCODE='42501'; END IF;
 SELECT * INTO w FROM public.learning_work WHERE session_id=p_session AND student_id=p_student FOR UPDATE;
 IF coalesce(w.version,0)<>p_version THEN RAISE EXCEPTION 'Work changed. Refresh before saving.' USING ERRCODE='40001'; END IF;
 INSERT INTO public.learning_work(school_id,student_id,session_id,response,resources) VALUES(p_school,p_student,p_session,p_response,p_resources)
 ON CONFLICT(session_id,student_id) DO UPDATE SET response=excluded.response,resources=excluded.resources,submitted_at=now(),version=public.learning_work.version+1 RETURNING * INTO saved;
 RETURN saved;
END $$;
REVOKE ALL ON FUNCTION public.submit_learning_work(uuid,uuid,uuid,uuid,integer,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.submit_learning_work(uuid,uuid,uuid,uuid,integer,text,jsonb) TO service_role;
