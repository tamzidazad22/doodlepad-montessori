-- Migration: 20261124_parent_absences_and_pickups.sql
-- Description: Parent Advance Absence Reporting & Self-Serve Authorized Pickups (Sprint 3)

-- =============================================================================
-- Authorized pickups: trusted adults a family allows to collect their children
-- =============================================================================
CREATE TABLE IF NOT EXISTS authorized_pickups (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  family_id UUID NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  student_ids UUID[] NOT NULL DEFAULT '{}',
  name TEXT NOT NULL,
  relationship TEXT NOT NULL DEFAULT 'other',
  phone TEXT NOT NULL DEFAULT '',
  photo_url TEXT,
  notes TEXT NOT NULL DEFAULT '',
  is_emergency_contact BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS authorized_pickups_school_idx ON authorized_pickups (school_id);
CREATE INDEX IF NOT EXISTS authorized_pickups_family_idx ON authorized_pickups (family_id);

ALTER TABLE authorized_pickups ENABLE ROW LEVEL SECURITY;

-- Operators manage every pickup in their school; a parent manages their own family's.
CREATE POLICY "Operators manage school authorized pickups" ON authorized_pickups
  FOR ALL USING (
    school_id IN (SELECT id FROM schools WHERE operator_id = auth.uid())
  );

CREATE POLICY "Families manage their authorized pickups" ON authorized_pickups
  FOR ALL USING (
    family_id IN (SELECT id FROM families WHERE user_id = auth.uid())
  );

-- =============================================================================
-- Advance absences: a family's advance notice of an absence, late arrival or
-- early pickup for a single child.
-- =============================================================================
CREATE TABLE IF NOT EXISTS advance_absences (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  type TEXT NOT NULL DEFAULT 'absence' CHECK (type IN ('absence', 'late_arrival', 'early_pickup')),
  reason TEXT NOT NULL DEFAULT 'other' CHECK (
    reason IN ('illness', 'medical_appointment', 'family_travel', 'bereavement', 'religious', 'other')
  ),
  note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'acknowledged' CHECK (status IN ('acknowledged', 'cancelled')),
  submitted_by_parent_name TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS advance_absences_school_idx ON advance_absences (school_id);
CREATE INDEX IF NOT EXISTS advance_absences_student_idx ON advance_absences (student_id);
CREATE INDEX IF NOT EXISTS advance_absences_dates_idx ON advance_absences (start_date, end_date);

ALTER TABLE advance_absences ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Operators and guides manage school advance absences" ON advance_absences
  FOR ALL USING (
    school_id IN (SELECT id FROM schools WHERE operator_id = auth.uid())
  );

-- A parent can see and manage absences for children in their own families.
CREATE POLICY "Families manage their advance absences" ON advance_absences
  FOR ALL USING (
    student_id IN (
      SELECT s.id FROM students s
      JOIN families f ON f.id = s.family_id
      WHERE f.user_id = auth.uid()
    )
  );
