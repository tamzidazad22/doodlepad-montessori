-- Multiple operators may administer the same school. The legacy schools.operator_id
-- remains the primary owner while this membership table carries co-operators.
CREATE TABLE IF NOT EXISTS public.school_operators (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  school_id UUID NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  name TEXT,
  role TEXT NOT NULL DEFAULT 'operator'
    CHECK (role IN ('operator', 'co_operator', 'admin')),
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'invited', 'inactive')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT school_operators_school_user_key UNIQUE (school_id, user_id)
);

-- PostgreSQL expression uniqueness is enforced with a unique index rather than
-- a table-level UNIQUE constraint.
CREATE UNIQUE INDEX IF NOT EXISTS school_operators_school_email_key
  ON public.school_operators (school_id, lower(email));
CREATE INDEX IF NOT EXISTS school_operators_school_id_idx
  ON public.school_operators (school_id);
CREATE INDEX IF NOT EXISTS school_operators_user_id_idx
  ON public.school_operators (user_id);
CREATE INDEX IF NOT EXISTS school_operators_email_idx
  ON public.school_operators (lower(email));

ALTER TABLE public.school_operators ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.invitations
  ADD COLUMN IF NOT EXISTS school_operator_id UUID
  REFERENCES public.school_operators(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS invitations_school_operator_id_idx
  ON public.invitations (school_operator_id);

ALTER TABLE public.invitations DROP CONSTRAINT IF EXISTS invitations_role_check;
ALTER TABLE public.invitations ADD CONSTRAINT invitations_role_check
  CHECK (role IN ('teacher_guide', 'parent', 'operator'));

-- Preserve every legacy owner as an active operator membership. The fallback
-- email only covers old/inconsistent rows whose auth user is no longer present.
INSERT INTO public.school_operators (school_id, user_id, email, name, role, status)
SELECT
  schools.id,
  schools.operator_id,
  lower(COALESCE(users.email, schools.operator_id::text || '@legacy.invalid')),
  COALESCE(users.raw_user_meta_data ->> 'full_name', users.raw_user_meta_data ->> 'name'),
  'operator',
  'active'
FROM public.schools AS schools
LEFT JOIN auth.users AS users ON users.id = schools.operator_id
WHERE schools.operator_id IS NOT NULL
ON CONFLICT DO NOTHING;
