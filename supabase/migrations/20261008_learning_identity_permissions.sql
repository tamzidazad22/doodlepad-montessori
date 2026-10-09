-- Backend-only execution remains required. Resolve the authenticated learner's
-- identity inside this fixed-search-path function without granting access to
-- the auth.users table to the service role or any client role.
ALTER FUNCTION public.submit_learning_work(uuid,uuid,uuid,uuid,integer,text,jsonb) SECURITY DEFINER;
REVOKE ALL ON FUNCTION public.submit_learning_work(uuid,uuid,uuid,uuid,integer,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.submit_learning_work(uuid,uuid,uuid,uuid,integer,text,jsonb) TO service_role;
