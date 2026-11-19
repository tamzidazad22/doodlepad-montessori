ALTER TABLE invoices
  ADD COLUMN IF NOT EXISTS period_start DATE,
  ADD COLUMN IF NOT EXISTS period_end DATE;

ALTER TABLE invoices ADD CONSTRAINT invoice_coverage_dates_valid
  CHECK (
    (period_start IS NULL AND period_end IS NULL)
    OR (period_start IS NOT NULL AND period_end IS NOT NULL AND period_start <= period_end)
  );

UPDATE invoices
SET period_start = billing_period,
    period_end = (billing_period + INTERVAL '1 month - 1 day')::DATE
WHERE billing_period IS NOT NULL AND period_start IS NULL;
