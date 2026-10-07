-- Add Stripe payment gateway tracking columns to invoices
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS stripe_checkout_session_id TEXT;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS stripe_payment_intent_id TEXT;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS payment_method TEXT;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS receipt_url TEXT;

-- Add Stripe account linkage to schools for operator payouts
ALTER TABLE schools ADD COLUMN IF NOT EXISTS stripe_account_id TEXT;
ALTER TABLE schools ADD COLUMN IF NOT EXISTS stripe_customer_id TEXT;

-- Add Course and Grade Level linkage to daily schedules
ALTER TABLE schedules ADD COLUMN IF NOT EXISTS course_id UUID REFERENCES courses(id) ON DELETE SET NULL;
ALTER TABLE schedules ADD COLUMN IF NOT EXISTS grade_level TEXT;

-- Index for instant Stripe webhook lookup by session ID
CREATE INDEX IF NOT EXISTS invoices_stripe_session_idx ON invoices (stripe_checkout_session_id) WHERE stripe_checkout_session_id IS NOT NULL;
