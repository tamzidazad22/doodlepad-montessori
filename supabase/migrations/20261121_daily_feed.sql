-- Migration: 20261121_daily_feed.sql
-- Description: Classroom Daily Feed & Live Parent Moments Feed (Brightwheel/Procare standard)

CREATE TABLE IF NOT EXISTS daily_feed_entries (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  class_id UUID NOT NULL REFERENCES school_classes(id) ON DELETE CASCADE,
  student_ids UUID[] NOT NULL DEFAULT '{}',
  entry_type TEXT NOT NULL CHECK (entry_type IN ('meal', 'nap', 'potty', 'milestone', 'activity', 'photo')),
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  author_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  media_url TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS daily_feed_school_idx ON daily_feed_entries (school_id);
CREATE INDEX IF NOT EXISTS daily_feed_class_idx ON daily_feed_entries (class_id);
CREATE INDEX IF NOT EXISTS daily_feed_timestamp_idx ON daily_feed_entries (timestamp DESC);

ALTER TABLE daily_feed_entries ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Operators and guides manage daily feed" ON daily_feed_entries
  FOR ALL USING (
    school_id IN (SELECT id FROM schools WHERE operator_id = auth.uid())
    OR author_id = auth.uid()
  );
