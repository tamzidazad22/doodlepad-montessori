-- Migration: 20261126_student_age_mode_and_revisions.sql
-- Description: Student age mode (Young Learner vs Standard) and Work Revision loop

-- 1. Add interface_mode to students table
ALTER TABLE public.students
  ADD COLUMN IF NOT EXISTS interface_mode text DEFAULT 'standard'
  CHECK (interface_mode IN ('young_learner', 'standard'));

-- 2. Add revision and self-reflection columns to learning_work table
ALTER TABLE public.learning_work
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'submitted'
  CHECK (status IN ('submitted', 'revision_requested', 'resubmitted', 'reviewed')),
  ADD COLUMN IF NOT EXISTS revision_note text,
  ADD COLUMN IF NOT EXISTS revision_requested_at timestamptz,
  ADD COLUMN IF NOT EXISTS revision_history jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS self_reflection jsonb NOT NULL DEFAULT '{}'::jsonb;

-- 3. Support student_work table or view if present in any environment
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'student_work') THEN
    ALTER TABLE public.student_work
      ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'submitted'
      CHECK (status IN ('submitted', 'revision_requested', 'resubmitted', 'reviewed')),
      ADD COLUMN IF NOT EXISTS revision_note text,
      ADD COLUMN IF NOT EXISTS revision_requested_at timestamptz,
      ADD COLUMN IF NOT EXISTS revision_history jsonb NOT NULL DEFAULT '[]'::jsonb,
      ADD COLUMN IF NOT EXISTS self_reflection jsonb NOT NULL DEFAULT '{}'::jsonb;
  END IF;
END $$;
