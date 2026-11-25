-- Reusable message templates: a school drafts an announcement or conversation message once and
-- loads it later to tweak. Additive. Private to the backend: RLS on, no policies, no
-- anon/authenticated grants; the API routes (service role) scope every row to the signed-in
-- operator's school. NOT applied by this commit.
-- The app degrades gracefully while this table is missing (built-in starters still work, saving is hidden).
BEGIN;
CREATE TABLE IF NOT EXISTS public.message_templates (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
 kind text NOT NULL CHECK(kind IN ('announcement','message')),
 name text NOT NULL CHECK(char_length(name) BETWEEN 1 AND 80),
 title text CHECK(title IS NULL OR char_length(title) <= 120), -- announcements only
 body text NOT NULL CHECK(char_length(body) BETWEEN 1 AND 5000),
 audience text CHECK(audience IS NULL OR audience IN ('all','parents','students')), -- optional hint
 created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS message_templates_school_kind ON public.message_templates(school_id, kind, name);

ALTER TABLE public.message_templates ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.message_templates FROM anon, authenticated;
GRANT ALL ON public.message_templates TO service_role;
COMMIT;
