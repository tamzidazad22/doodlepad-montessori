-- Log of who a form was emailed to, so staff can see who has already been sent it and avoid
-- accidental double-sends. Backend-only: row level security is on with no policies.
CREATE TABLE IF NOT EXISTS public.form_sends (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  form_id UUID NOT NULL REFERENCES forms(id) ON DELETE CASCADE,
  family_id UUID REFERENCES families(id) ON DELETE SET NULL,
  email TEXT,
  channel TEXT NOT NULL DEFAULT 'email' CHECK (channel IN ('email', 'portal')),
  sent_by UUID,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE public.form_sends ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS form_sends_form_idx ON public.form_sends (form_id, family_id);
