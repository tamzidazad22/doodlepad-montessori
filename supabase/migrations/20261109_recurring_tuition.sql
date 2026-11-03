-- Recurring tuition. The school sets a monthly fee per child; a draft invoice is created for each
-- family before the 1st of every month, and the operator reviews it before it is sent.
ALTER TABLE schools ADD COLUMN IF NOT EXISTS monthly_fee NUMERIC(10,2)
  CHECK (monthly_fee IS NULL OR (monthly_fee > 0 AND monthly_fee < 1000000));

ALTER TABLE invoices ADD COLUMN IF NOT EXISTS family_id UUID REFERENCES families(id) ON DELETE SET NULL;
-- The 1st of the month an automatic invoice covers. Null for invoices typed in by hand.
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS billing_period DATE
  CHECK (billing_period IS NULL OR EXTRACT(DAY FROM billing_period) = 1);

-- One automatic invoice per family per month, whatever its status (invoices typed in by hand have
-- no period, and nulls never clash). A voided invoice is not made
-- again, so the generator can run any number of times without duplicating anything.
CREATE UNIQUE INDEX IF NOT EXISTS invoices_family_period_idx
  ON invoices (family_id, billing_period);
