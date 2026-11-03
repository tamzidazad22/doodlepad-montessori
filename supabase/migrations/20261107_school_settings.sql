-- School-level settings: the time zone sessions and "today" are read in, the default invoice
-- currency, and how families can pay when online payment is not available.
ALTER TABLE schools ADD COLUMN IF NOT EXISTS time_zone TEXT NOT NULL DEFAULT 'America/Toronto';
ALTER TABLE schools ADD COLUMN IF NOT EXISTS currency TEXT NOT NULL DEFAULT 'USD'
  CHECK (currency IN ('USD', 'CAD', 'GBP', 'EUR', 'AUD', 'NZD'));
ALTER TABLE schools ADD COLUMN IF NOT EXISTS payment_instructions TEXT
  CHECK (payment_instructions IS NULL OR char_length(payment_instructions) <= 1000);

-- Keep existing schools on the time zone their sessions were already scheduled in.
UPDATE schools s
SET time_zone = latest.timezone
FROM (
  SELECT DISTINCT ON (school_id) school_id, timezone
  FROM learning_sessions
  ORDER BY school_id, starts_at DESC
) latest
WHERE latest.school_id = s.id;
