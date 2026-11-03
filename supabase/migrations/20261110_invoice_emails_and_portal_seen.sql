-- Invoice emails and reminders, and "unread" badges for families.

-- When each email about an invoice last went out, so nobody is emailed twice for the same thing.
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS emailed_at TIMESTAMPTZ;          -- "new invoice"
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS due_reminder_at TIMESTAMPTZ;     -- automatic, before the due date
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS overdue_reminder_at TIMESTAMPTZ; -- automatic, after the due date
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS last_reminder_at TIMESTAMPTZ;    -- any reminder, to limit manual ones

-- Schools can switch automatic reminders off. The "new invoice" email is always sent.
ALTER TABLE schools ADD COLUMN IF NOT EXISTS invoice_reminders BOOLEAN NOT NULL DEFAULT TRUE;

-- The last time a signed-in person opened an area of the portal. Anything newer is "unread".
-- Backend-only: row level security is on with no policies.
CREATE TABLE IF NOT EXISTS portal_seen (
  user_id UUID NOT NULL,
  area TEXT NOT NULL CHECK (area IN ('messages', 'billing')),
  seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, area)
);
ALTER TABLE portal_seen ENABLE ROW LEVEL SECURITY;
