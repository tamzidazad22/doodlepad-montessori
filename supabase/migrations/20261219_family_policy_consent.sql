ALTER TABLE families ADD COLUMN IF NOT EXISTS policies_consented_at TIMESTAMPTZ;
ALTER TABLE families ADD COLUMN IF NOT EXISTS policies_consented_by TEXT;
ALTER TABLE families ADD COLUMN IF NOT EXISTS policies_consent_details JSONB;

-- Grandfather existing families from other schools so they are not blocked:
UPDATE families
SET policies_consented_at = NOW(), policies_consented_by = 'system_grandfathered'
WHERE policies_consented_at IS NULL
  AND school_id != 'ebf28897-84dc-5184-b951-21147220f3bd';
