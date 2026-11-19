-- Each family's balances are denominated in the currency in which funds were received.
CREATE TABLE public.family_credit_accounts (
  family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  currency text NOT NULL CHECK (currency IN ('USD', 'CAD', 'GBP', 'EUR', 'AUD', 'NZD')),
  holding_balance numeric(12,2) NOT NULL DEFAULT 0 CHECK (holding_balance >= 0),
  advance_balance numeric(12,2) NOT NULL DEFAULT 0 CHECK (advance_balance >= 0),
  credit_balance numeric(12,2) GENERATED ALWAYS AS (holding_balance + advance_balance) STORED,
  PRIMARY KEY (family_id, currency)
);

CREATE TABLE public.family_credit_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL,
  currency text NOT NULL,
  type text NOT NULL CHECK (type IN (
    'holding_deposit', 'advance_payment', 'apply_credit', 'refund_deposit', 'restore_credit'
  )),
  invoice_id uuid REFERENCES public.invoices(id) DEFERRABLE INITIALLY DEFERRED,
  request_id uuid,
  holding_change numeric(12,2) NOT NULL,
  advance_change numeric(12,2) NOT NULL,
  reference text,
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (family_id, currency) REFERENCES public.family_credit_accounts(family_id, currency) ON DELETE CASCADE,
  UNIQUE (family_id, request_id),
  CHECK (holding_change <> 0 OR advance_change <> 0)
);

CREATE INDEX family_credit_accounts_school_idx ON public.family_credit_accounts(school_id);
CREATE INDEX family_credit_ledger_invoice_idx ON public.family_credit_ledger(invoice_id)
  WHERE invoice_id IS NOT NULL;

ALTER TABLE public.family_credit_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.family_credit_ledger ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.family_credit_accounts, public.family_credit_ledger FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.family_credit_accounts TO service_role;
GRANT SELECT, INSERT ON public.family_credit_ledger TO service_role;

ALTER TABLE public.invoices ADD COLUMN credit_applied_amount numeric(10,2)
  NOT NULL DEFAULT 0 CHECK (credit_applied_amount >= 0);

-- Existing manual invoices were linked by the family's unique, school-scoped email.
UPDATE public.invoices i SET family_id = f.id
FROM public.families f
WHERE i.family_id IS NULL AND i.billing_period IS NULL AND i.school_id = f.school_id
  AND lower(i.parent_email) = lower(f.email);

-- Open invoices use amount as the collectible total, with offline_paid_amount applied separately.
-- Lock the invoice before the credit account, matching the lock order in the issue trigger.
CREATE FUNCTION public.record_family_credit(
  p_family_id uuid, p_school_id uuid, p_actor_id uuid, p_type text, p_amount numeric,
  p_currency text, p_invoice_id uuid, p_expected_session text, p_reference text, p_request_id uuid
) RETURNS jsonb
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_family public.families%ROWTYPE;
  v_account public.family_credit_accounts%ROWTYPE;
  v_invoice public.invoices%ROWTYPE;
  v_entry public.family_credit_ledger%ROWTYPE;
  v_currency text := p_currency;
  v_holding_change numeric := 0;
  v_advance_change numeric := 0;
BEGIN
  IF p_request_id IS NULL OR p_amount IS NULL OR p_amount <= 0 OR p_amount >= 1000000
     OR p_amount <> round(p_amount, 2) OR p_type IS NULL
     OR p_type NOT IN ('holding_deposit', 'advance_payment', 'apply_credit', 'refund_deposit')
     OR (p_type = 'apply_credit') <> (p_invoice_id IS NOT NULL) THEN
    RAISE EXCEPTION 'Invalid credit transaction.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_family FROM public.families
  WHERE id = p_family_id AND school_id = p_school_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Family not found.' USING ERRCODE = 'P0002';
  END IF;

  IF p_type = 'apply_credit' THEN
    SELECT * INTO v_invoice FROM public.invoices
    WHERE id = p_invoice_id AND school_id = p_school_id
      AND (family_id = p_family_id OR (family_id IS NULL AND lower(parent_email) = lower(v_family.email)))
    FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Invoice not found for this family.' USING ERRCODE = 'P0002';
    END IF;
    v_currency := upper(coalesce(v_invoice.currency, 'USD'));
    IF p_currency IS NOT NULL AND p_currency <> v_currency THEN
      RAISE EXCEPTION 'The credit currency must match the invoice.' USING ERRCODE = '22023';
    END IF;
  ELSE
    SELECT upper(coalesce(p_currency, currency, 'USD')) INTO v_currency
    FROM public.schools WHERE id = p_school_id;
  END IF;

  IF v_currency NOT IN ('USD', 'CAD', 'GBP', 'EUR', 'AUD', 'NZD') THEN
    RAISE EXCEPTION 'Choose a supported billing currency.' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.family_credit_accounts (family_id, school_id, currency)
    VALUES (p_family_id, p_school_id, v_currency) ON CONFLICT DO NOTHING;
  SELECT * INTO v_account FROM public.family_credit_accounts
    WHERE family_id = p_family_id AND currency = v_currency FOR UPDATE;

  SELECT * INTO v_entry FROM public.family_credit_ledger
    WHERE family_id = p_family_id AND request_id = p_request_id;
  IF FOUND THEN
    IF v_entry.type <> p_type OR v_entry.currency <> v_currency OR v_entry.actor_id IS DISTINCT FROM p_actor_id OR
       v_entry.invoice_id IS DISTINCT FROM p_invoice_id OR v_entry.reference IS DISTINCT FROM p_reference OR
       abs(v_entry.holding_change + v_entry.advance_change) <> p_amount THEN
      RAISE EXCEPTION 'This request already recorded a different transaction.' USING ERRCODE = '23505';
    END IF;
  ELSE
    CASE p_type
    WHEN 'holding_deposit' THEN
      v_holding_change := p_amount;
    WHEN 'advance_payment' THEN
      v_advance_change := p_amount;
    WHEN 'refund_deposit' THEN
      IF p_amount > v_account.holding_balance THEN
        RAISE EXCEPTION 'The refund exceeds the available holding deposit.' USING ERRCODE = 'P0001';
      END IF;
      v_holding_change := -p_amount;
    WHEN 'apply_credit' THEN
      IF v_invoice.status IS DISTINCT FROM 'sent' OR v_invoice.stripe_checkout_session_id IS DISTINCT FROM p_expected_session THEN
        RAISE EXCEPTION 'The invoice changed before the credit could be applied. Refresh and try again.' USING ERRCODE = 'P0001';
      END IF;
      IF p_amount > v_invoice.amount - v_invoice.offline_paid_amount THEN
        RAISE EXCEPTION 'The credit exceeds the amount due on this invoice.' USING ERRCODE = 'P0001';
      END IF;
      IF p_amount > v_account.credit_balance THEN
        RAISE EXCEPTION 'The credit exceeds the available balance.' USING ERRCODE = 'P0001';
      END IF;
      v_advance_change := -least(p_amount, v_account.advance_balance);
      v_holding_change := -p_amount - v_advance_change;
      UPDATE public.invoices SET
        family_id = p_family_id,
        stripe_checkout_session_id = NULL,
        amount = amount - p_amount,
        credit_applied_amount = credit_applied_amount + p_amount,
        status = CASE WHEN amount - p_amount = offline_paid_amount THEN 'paid' ELSE status END,
        paid_at = CASE WHEN amount - p_amount = offline_paid_amount THEN now() ELSE paid_at END,
        payment_method = CASE WHEN amount - p_amount = offline_paid_amount
          THEN coalesce(payment_method, 'family_credit') ELSE payment_method END,
        updated_at = now()
      WHERE id = p_invoice_id RETURNING * INTO v_invoice;
    END CASE;

    UPDATE public.family_credit_accounts SET
      holding_balance = holding_balance + v_holding_change,
      advance_balance = advance_balance + v_advance_change
    WHERE family_id = p_family_id AND currency = v_currency;

    INSERT INTO public.family_credit_ledger (
      family_id, currency, type, invoice_id, request_id,
      holding_change, advance_change, reference, actor_id
    ) VALUES (
      p_family_id, v_currency, p_type, p_invoice_id, p_request_id,
      v_holding_change, v_advance_change, p_reference, p_actor_id
    ) RETURNING * INTO v_entry;
  END IF;

  RETURN jsonb_build_object(
    'entry', to_jsonb(v_entry) - 'actor_id',
    'accounts', (SELECT jsonb_agg(a ORDER BY a.currency) FROM public.family_credit_accounts a
                 WHERE a.family_id = p_family_id),
    'invoice', CASE WHEN p_invoice_id IS NULL THEN null ELSE jsonb_build_object(
      'id', v_invoice.id, 'status', v_invoice.status, 'kind', v_invoice.kind,
      'student_id', v_invoice.student_id, 'school_id', v_invoice.school_id,
      'amount', v_invoice.amount, 'credit_applied_amount', v_invoice.credit_applied_amount
    ) END
  );
END;
$$;

REVOKE ALL ON FUNCTION public.record_family_credit(uuid, uuid, uuid, text, numeric, text, uuid, text, text, uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_family_credit(uuid, uuid, uuid, text, numeric, text, uuid, text, text, uuid)
  TO service_role;

-- Reserve credit when the invoice is issued. Drafts remain editable and holding deposits remain
-- available until explicitly applied. Return applied credit if an open invoice is withdrawn.
CREATE FUNCTION public.invoice_family_credit() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_account public.family_credit_accounts%ROWTYPE;
  v_currency text := upper(coalesce(NEW.currency, 'USD'));
  v_amount numeric;
  v_holding numeric;
  v_advance numeric;
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.status = 'sent' AND NEW.status IN ('draft', 'void')
    AND OLD.credit_applied_amount > 0 THEN
    SELECT -sum(holding_change), -sum(advance_change) INTO v_holding, v_advance
      FROM public.family_credit_ledger WHERE invoice_id = OLD.id;
    UPDATE public.family_credit_accounts SET
      holding_balance = holding_balance + v_holding, advance_balance = advance_balance + v_advance
      WHERE family_id = OLD.family_id AND currency = upper(coalesce(OLD.currency, 'USD'));
    INSERT INTO public.family_credit_ledger (family_id, currency, type, invoice_id, holding_change, advance_change)
      VALUES (OLD.family_id, upper(coalesce(OLD.currency, 'USD')), 'restore_credit', OLD.id, v_holding, v_advance);
    NEW.amount := NEW.amount + OLD.credit_applied_amount;
    NEW.credit_applied_amount := 0;
    RETURN NEW;
  END IF;

  -- Admission invoices retain the explicit settle-and-admit path.
  IF NEW.status IS DISTINCT FROM 'sent' OR NEW.kind = 'admission' OR NEW.family_id IS NULL
    OR NEW.stripe_checkout_session_id IS NOT NULL OR NEW.amount <= NEW.offline_paid_amount
    OR (TG_OP = 'UPDATE' AND OLD.status IS DISTINCT FROM 'draft') THEN
    RETURN NEW;
  END IF;

  SELECT * INTO v_account FROM public.family_credit_accounts
    WHERE family_id = NEW.family_id AND school_id = NEW.school_id AND currency = v_currency FOR UPDATE;
  IF NOT FOUND OR v_account.advance_balance <= 0 THEN
    RETURN NEW;
  END IF;

  v_amount := least(NEW.amount - NEW.offline_paid_amount, v_account.advance_balance);
  UPDATE public.family_credit_accounts SET advance_balance = advance_balance - v_amount
    WHERE family_id = NEW.family_id AND currency = v_currency;
  INSERT INTO public.family_credit_ledger (family_id, currency, type, invoice_id, holding_change, advance_change)
    VALUES (NEW.family_id, v_currency, 'apply_credit', NEW.id, 0, -v_amount);
  NEW.amount := NEW.amount - v_amount;
  NEW.credit_applied_amount := NEW.credit_applied_amount + v_amount;
  IF NEW.amount = NEW.offline_paid_amount THEN
    NEW.status := 'paid';
    NEW.paid_at := now();
    NEW.payment_method := coalesce(NEW.payment_method, 'family_credit');
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.invoice_family_credit() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.invoice_family_credit() TO service_role;

CREATE TRIGGER invoice_family_credit
  BEFORE INSERT OR UPDATE OF status ON public.invoices
  FOR EACH ROW EXECUTE FUNCTION public.invoice_family_credit();
