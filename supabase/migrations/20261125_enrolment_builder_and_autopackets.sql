-- Migration: 20261125_enrolment_builder_and_autopackets.sql
-- Description: Custom Question Builder & Auto-Packets for Enrolment

CREATE TABLE IF NOT EXISTS school_enrolment_settings (
  school_id UUID PRIMARY KEY REFERENCES schools(id) ON DELETE CASCADE,
  custom_questions JSONB DEFAULT '[]'::jsonb,
  auto_packet_templates TEXT[] DEFAULT ARRAY['medical-emergency', 'field-trip-waiver', 'media-release']::TEXT[],
  auto_assign_packet_on_approval BOOLEAN DEFAULT TRUE,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE school_enrolment_settings ENABLE ROW LEVEL SECURITY;

ALTER TABLE enrolment_applications ADD COLUMN IF NOT EXISTS custom_answers JSONB DEFAULT '{}'::jsonb;
