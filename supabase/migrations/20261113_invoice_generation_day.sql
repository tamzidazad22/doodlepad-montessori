-- The day of the month from which next month's tuition drafts are prepared. The school picks it in
-- Settings; 25 was the fixed day before. Capped at 28 so every month has the day.
ALTER TABLE schools ADD COLUMN IF NOT EXISTS invoice_generation_day INTEGER NOT NULL DEFAULT 25
  CHECK (invoice_generation_day BETWEEN 1 AND 28);
