-- Migration: 20261119_attendance_timeclock.sql
-- Description: Timestamped student check-in/out and staff time clock entries

-- 1. Student arrival and departure columns on existing attendance table
ALTER TABLE attendance ADD COLUMN IF NOT EXISTS check_in_at TIMESTAMPTZ;
ALTER TABLE attendance ADD COLUMN IF NOT EXISTS check_out_at TIMESTAMPTZ;
ALTER TABLE attendance ADD COLUMN IF NOT EXISTS check_in_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE attendance ADD COLUMN IF NOT EXISTS check_out_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'attendance_out_after_in'
  ) THEN
    ALTER TABLE attendance ADD CONSTRAINT attendance_out_after_in
      CHECK (check_out_at IS NULL OR check_in_at IS NULL OR check_out_at >= check_in_at);
  END IF;
END $$;

-- 2. Staff time clock entries (several shifts/breaks per day per person)
CREATE TABLE IF NOT EXISTS staff_time_entries (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  staff_member_id UUID NOT NULL REFERENCES staff_members(id) ON DELETE CASCADE,
  clock_in_at TIMESTAMPTZ NOT NULL,
  clock_out_at TIMESTAMPTZ,
  note TEXT,
  edited_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  edited_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (clock_out_at IS NULL OR clock_out_at >= clock_in_at)
);

CREATE INDEX IF NOT EXISTS staff_time_school_in_idx ON staff_time_entries (school_id, clock_in_at DESC);
CREATE INDEX IF NOT EXISTS staff_time_member_in_idx ON staff_time_entries (staff_member_id, clock_in_at DESC);

-- Enforce at most one open shift per staff member at a time
CREATE UNIQUE INDEX IF NOT EXISTS staff_time_one_open_idx
  ON staff_time_entries (staff_member_id) WHERE clock_out_at IS NULL;

-- Enable RLS (Service role access only, consistent with families / pilot_requests pattern)
ALTER TABLE staff_time_entries ENABLE ROW LEVEL SECURITY;
