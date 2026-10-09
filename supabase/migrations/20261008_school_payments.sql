-- Stripe linkage and OAuth state are backend-owned, never client-writable.
CREATE TABLE IF NOT EXISTS public.school_payment_accounts (
 school_id uuid PRIMARY KEY REFERENCES public.schools(id) ON DELETE CASCADE,
 stripe_account_id text NOT NULL UNIQUE,
 livemode boolean NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.stripe_connect_states (
 state_hash text PRIMARY KEY,
 school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS public.invoice_checkouts (
 session_id text PRIMARY KEY,
 invoice_id uuid NOT NULL REFERENCES public.invoices(id),
 school_id uuid NOT NULL REFERENCES public.schools(id),
 stripe_account_id text NOT NULL,
 livemode boolean NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.school_payment_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stripe_connect_states ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_checkouts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.school_payment_accounts, public.stripe_connect_states, public.invoice_checkouts FROM anon, authenticated;
GRANT ALL ON public.school_payment_accounts, public.stripe_connect_states, public.invoice_checkouts TO service_role;
CREATE INDEX IF NOT EXISTS invoice_checkouts_invoice_idx ON public.invoice_checkouts(invoice_id);
-- Invoice mutations go through scoped APIs; client writes could bypass checkout locks.
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.invoices FROM anon, authenticated;
ALTER TABLE public.invoices ADD COLUMN IF NOT EXISTS payment_reference text;
ALTER TABLE public.invoices ADD COLUMN IF NOT EXISTS payment_note text;
ALTER TABLE public.invoices ADD COLUMN IF NOT EXISTS payment_recorded_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.invoices ADD COLUMN IF NOT EXISTS payment_recorded_at timestamptz;
