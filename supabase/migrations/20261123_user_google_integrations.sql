CREATE TABLE IF NOT EXISTS public.user_google_integrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT,
  access_token TEXT NOT NULL,
  refresh_token TEXT,
  scope TEXT,
  expiry_date BIGINT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  CONSTRAINT user_google_integrations_user_id_key UNIQUE (user_id)
);
ALTER TABLE public.user_google_integrations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own google integration" ON public.user_google_integrations
  FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
