-- Room log access is scoped by the server to each school, room and role.
ALTER TABLE public.daily_feed_entries ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Operators and guides manage daily feed" ON public.daily_feed_entries;
REVOKE ALL ON TABLE public.daily_feed_entries FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.daily_feed_entries TO service_role;
