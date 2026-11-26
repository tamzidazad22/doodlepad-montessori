-- Add a cached 4-digit PIN column to student_accounts so the kiosk sign-in route can look up a
-- student by code without iterating over every account and re-deriving the hash each time.
-- NULL means "not yet backfilled"; the sign-in route falls back to deriveLearnerPinHint for those.
ALTER TABLE student_accounts ADD COLUMN IF NOT EXISTS pin TEXT;
CREATE INDEX IF NOT EXISTS student_accounts_pin_idx ON student_accounts (pin) WHERE pin IS NOT NULL;
