-- Audience tag on families/contacts so the directory can segment by audience
-- (current family, prospective, alumni, grant / donor, community partner).
-- Nullable + no default so untagged rows are treated as current families in app code.

ALTER TABLE families
  ADD COLUMN IF NOT EXISTS audience TEXT;

CREATE INDEX IF NOT EXISTS families_audience_idx ON families (school_id, audience) WHERE audience IS NOT NULL;
