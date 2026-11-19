ALTER TABLE public.school_classes ADD COLUMN IF NOT EXISTS custom_subjects jsonb NOT NULL DEFAULT '[]';
ALTER TABLE public.school_classes ADD COLUMN IF NOT EXISTS materials jsonb NOT NULL DEFAULT '[]';
