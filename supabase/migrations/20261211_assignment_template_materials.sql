ALTER TABLE public.assignments
  ADD COLUMN IF NOT EXISTS template_materials jsonb NOT NULL DEFAULT '[]';
