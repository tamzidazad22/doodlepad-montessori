-- Secondary parent / guardian fields on families table to support dual guardians per child and family.

ALTER TABLE families
  ADD COLUMN IF NOT EXISTS secondary_parent_name TEXT,
  ADD COLUMN IF NOT EXISTS secondary_parent_email TEXT,
  ADD COLUMN IF NOT EXISTS secondary_parent_phone TEXT;

CREATE INDEX IF NOT EXISTS families_secondary_email_idx ON families (school_id, lower(secondary_parent_email)) WHERE secondary_parent_email IS NOT NULL;
