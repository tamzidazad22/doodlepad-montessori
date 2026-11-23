-- Migration: 20261212_payroll_hr_profiles.sql
-- Description: Extend staff compensation profiles with HR, classification, benefits, and payout account fields

ALTER TABLE staff_compensation_profiles
  ADD COLUMN IF NOT EXISTS compensation_type TEXT DEFAULT 'hourly',
  ADD COLUMN IF NOT EXISTS salary_amount NUMERIC(10, 2),
  ADD COLUMN IF NOT EXISTS salary_frequency TEXT,
  ADD COLUMN IF NOT EXISTS project_fee NUMERIC(10, 2),
  ADD COLUMN IF NOT EXISTS project_description TEXT,
  ADD COLUMN IF NOT EXISTS per_session_rate NUMERIC(10, 2),
  ADD COLUMN IF NOT EXISTS employment_classification TEXT DEFAULT 'w2',
  ADD COLUMN IF NOT EXISTS reporting_to_staff_id UUID REFERENCES staff_members(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS supervisor_name TEXT,
  ADD COLUMN IF NOT EXISTS benefits JSONB DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS payout_account JSONB DEFAULT '{}'::jsonb;
