-- Enrolment form details. The form now also asks for emergency contacts, people who may collect
-- a child, a family doctor, subsidy information and the home language. These are family-level
-- answers, kept as one JSON object on the application: { parent_relationship, languages_at_home,
-- emergency_contacts, pickup_people, doctor_name, doctor_phone, subsidy, subsidy_reference,
-- siblings_at_school }. Per-child answers (health, start date and so on) live inside the existing
-- "children" JSON. Apply this before deploying the new form: the submit API writes this column.
ALTER TABLE enrolment_applications
  ADD COLUMN IF NOT EXISTS details JSONB NOT NULL DEFAULT '{}'::jsonb;
