-- An announcement can be for one class instead of the whole school. Only the families of children
-- in that class see it and are emailed. Null means the whole school, as before.
ALTER TABLE announcements ADD COLUMN IF NOT EXISTS class_id UUID REFERENCES school_classes(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS announcements_class_idx ON announcements (class_id) WHERE class_id IS NOT NULL;
