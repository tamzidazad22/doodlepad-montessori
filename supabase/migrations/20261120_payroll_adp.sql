-- Migration: 20261120_payroll_adp.sql
-- Description: Dedicated Operator Payroll Center tables for staff compensation profiles and payroll cycles

-- 1. Staff Compensation Profiles (rates, AOID, pay type)
CREATE TABLE IF NOT EXISTS staff_compensation_profiles (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  staff_id UUID NOT NULL REFERENCES staff_members(id) ON DELETE CASCADE,
  hourly_rate NUMERIC(10, 2) NOT NULL DEFAULT 40.00,
  prep_rate NUMERIC(10, 2),
  meeting_rate NUMERIC(10, 2),
  overtime_rate NUMERIC(10, 2),
  adp_associate_oid TEXT,
  employee_id TEXT,
  pay_type TEXT DEFAULT 'hourly' CHECK (pay_type IN ('hourly', 'salary', 'stipend')),
  stipend_amount NUMERIC(10, 2) DEFAULT 0.00,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(school_id, staff_id)
);

CREATE INDEX IF NOT EXISTS staff_comp_school_idx ON staff_compensation_profiles (school_id);
CREATE INDEX IF NOT EXISTS staff_comp_staff_idx ON staff_compensation_profiles (staff_id);

-- 2. Payroll Cycles (records of generated/synced payroll periods)
CREATE TABLE IF NOT EXISTS payroll_cycles (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  cycle_type TEXT NOT NULL DEFAULT 'biweekly' CHECK (cycle_type IN ('weekly', 'biweekly', 'semimonthly', 'monthly')),
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'review', 'approved', 'synced')),
  total_gross_pay NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
  total_hours NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
  adp_batch_id TEXT,
  synced_at TIMESTAMPTZ,
  payload_snapshot JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(school_id, cycle_type, start_date, end_date)
);

CREATE INDEX IF NOT EXISTS payroll_cycles_school_dates_idx ON payroll_cycles (school_id, start_date DESC);

-- Enable RLS
ALTER TABLE staff_compensation_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE payroll_cycles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Operators manage compensation profiles" ON staff_compensation_profiles
  FOR ALL USING (
    school_id IN (SELECT id FROM schools WHERE operator_id = auth.uid())
  );

CREATE POLICY "Operators manage payroll cycles" ON payroll_cycles
  FOR ALL USING (
    school_id IN (SELECT id FROM schools WHERE operator_id = auth.uid())
  );
