-- Migration: 20261123_tuition_plans.sql
-- Description: Multi-Tier Tuition Plans and State Voucher Reconciliation

-- 1. Create tuition_plans table
CREATE TABLE IF NOT EXISTS tuition_plans (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  amount NUMERIC(10,2) NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USD',
  billing_frequency TEXT NOT NULL DEFAULT 'monthly',
  schedule_days INTEGER NOT NULL DEFAULT 5,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE tuition_plans ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS tuition_plans_school_idx ON tuition_plans(school_id);
CREATE INDEX IF NOT EXISTS tuition_plans_active_idx ON tuition_plans(school_id, is_active);

-- 2. Add columns to students for multi-tier plan assignments & state vouchers
ALTER TABLE students ADD COLUMN IF NOT EXISTS tuition_plan_id UUID REFERENCES tuition_plans(id) ON DELETE SET NULL;
ALTER TABLE students ADD COLUMN IF NOT EXISTS state_voucher_program TEXT NOT NULL DEFAULT 'none';
ALTER TABLE students ADD COLUMN IF NOT EXISTS state_voucher_id TEXT;
ALTER TABLE students ADD COLUMN IF NOT EXISTS state_voucher_amount NUMERIC(10,2) NOT NULL DEFAULT 0;
ALTER TABLE students ADD COLUMN IF NOT EXISTS sibling_discount_pct NUMERIC(5,2) NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS students_tuition_plan_idx ON students(tuition_plan_id);
CREATE INDEX IF NOT EXISTS students_voucher_program_idx ON students(school_id, state_voucher_program);
