-- Migration: program_form_builder_deposit
-- Adds form_config to programs, and form_responses/deposit tracking to program_applications

ALTER TABLE public.programs
  ADD COLUMN IF NOT EXISTS form_config jsonb DEFAULT '{}'::jsonb;

ALTER TABLE public.program_applications
  ADD COLUMN IF NOT EXISTS form_responses jsonb DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS deposit_amount integer DEFAULT 0,
  ADD COLUMN IF NOT EXISTS deposit_status text DEFAULT 'none',
  ADD COLUMN IF NOT EXISTS payment_reference text,
  ADD COLUMN IF NOT EXISTS paid_at timestamptz;

NOTIFY pgrst, 'reload schema';
