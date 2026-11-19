-- Expression of Interest (EOI) inquiries. A lightweight public inquiry is stored as an
-- enrolment_applications row with status = 'inquiry': minimal child and guardian details, with
-- the EOI extras (target start date, notes) kept in custom_answers. These leads are not signed
-- enrolment packets. Sending an offer changes the lead status to 'offer_sent' and gives
-- the parent a link to submit a separate full application.
ALTER TABLE enrolment_applications DROP CONSTRAINT IF EXISTS enrolment_applications_status_check;
ALTER TABLE enrolment_applications
  ADD CONSTRAINT enrolment_applications_status_check
  CHECK (status IN ('pending', 'approved', 'rejected', 'inquiry', 'offer_sent'));
