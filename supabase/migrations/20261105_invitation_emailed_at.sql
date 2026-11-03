-- When an invitation was last emailed, so the same person cannot be emailed repeatedly.
ALTER TABLE invitations ADD COLUMN IF NOT EXISTS emailed_at TIMESTAMPTZ;
