ALTER TABLE enrolment_applications
  DROP CONSTRAINT IF EXISTS enrolment_applications_payment_method_check,
  ADD CONSTRAINT enrolment_applications_payment_method_check
    CHECK (payment_method IS NULL OR payment_method IN ('debit', 'credit', 'wire', 'cash', 'cheque'));

ALTER TABLE families
  DROP CONSTRAINT IF EXISTS families_payment_method_check,
  ADD CONSTRAINT families_payment_method_check
    CHECK (payment_method IS NULL OR payment_method IN ('debit', 'credit', 'wire', 'cash', 'cheque'));
