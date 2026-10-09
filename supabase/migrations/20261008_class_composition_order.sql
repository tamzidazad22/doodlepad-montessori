BEGIN;
ALTER TABLE public.schools
  ADD COLUMN IF NOT EXISTS setup_class_count smallint NOT NULL DEFAULT 1;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'schools_setup_class_count_check'
      AND conrelid = 'public.schools'::regclass
  ) THEN
    ALTER TABLE public.schools ADD CONSTRAINT schools_setup_class_count_check
      CHECK (setup_class_count BETWEEN 1 AND 50);
  END IF;
END $$;
COMMIT;
