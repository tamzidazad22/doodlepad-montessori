-- Announcements can end on a date: after it they stop showing to parents and students.
ALTER TABLE announcements ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ;
