-- Each offline payment has its own receipt and private attachment.
CREATE TABLE public.invoice_offline_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id uuid NOT NULL REFERENCES public.invoices(id) ON DELETE CASCADE,
  amount numeric(10,2) NOT NULL CHECK (amount > 0),
  method text NOT NULL CHECK (method IN ('cash', 'check', 'bank_transfer', 'other')),
  paid_at timestamptz NOT NULL,
  reference text,
  note text,
  check_number text,
  check_photo_path text,
  recorded_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  receipt_delivery text NOT NULL CHECK (receipt_delivery IN ('skipped', 'pending', 'sent', 'mock', 'failed')),
  receipt_emailed_at timestamptz,
  receipt_attempted_at timestamptz,
  CONSTRAINT invoice_offline_payments_check_details CHECK (
    (method = 'check' AND nullif(btrim(check_number), '') IS NOT NULL)
    OR (method <> 'check' AND check_number IS NULL AND check_photo_path IS NULL)
  )
);
CREATE INDEX invoice_offline_payments_invoice_idx ON public.invoice_offline_payments(invoice_id);
ALTER TABLE public.invoice_offline_payments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.invoice_offline_payments FROM anon, authenticated;
GRANT ALL ON TABLE public.invoice_offline_payments TO service_role;

ALTER TABLE public.invoices
  ADD COLUMN offline_paid_amount numeric(10,2) NOT NULL DEFAULT 0 CHECK (offline_paid_amount >= 0);

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('invoice-check-photos', 'invoice-check-photos', false, 4194304,
  ARRAY['image/jpeg', 'image/png', 'application/pdf']);

CREATE FUNCTION public.record_invoice_offline_payment(
  p_payment_id uuid,
  p_invoice_id uuid,
  p_school_id uuid,
  p_expected_session text,
  p_amount numeric,
  p_method text,
  p_paid_at timestamptz,
  p_reference text,
  p_note text,
  p_check_number text,
  p_check_photo_path text,
  p_user_id uuid,
  p_send_receipt boolean
) RETURNS jsonb
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  current_invoice public.invoices%ROWTYPE;
  prior_payment public.invoice_offline_payments%ROWTYPE;
  remaining numeric;
  payment_amount numeric;
BEGIN
  SELECT * INTO current_invoice FROM public.invoices
    WHERE id = p_invoice_id AND school_id = p_school_id
    FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('outcome', 'not_found');
  END IF;

  SELECT * INTO prior_payment FROM public.invoice_offline_payments WHERE id = p_payment_id;
  IF FOUND THEN
    IF prior_payment.invoice_id <> p_invoice_id OR prior_payment.recorded_by IS DISTINCT FROM p_user_id
      OR (p_amount IS NOT NULL AND prior_payment.amount <> p_amount)
      OR prior_payment.method <> p_method OR prior_payment.paid_at <> p_paid_at
      OR prior_payment.reference IS DISTINCT FROM p_reference
      OR prior_payment.note IS DISTINCT FROM p_note
      OR prior_payment.check_number IS DISTINCT FROM p_check_number
      OR (prior_payment.check_photo_path IS NULL) <> (p_check_photo_path IS NULL)
    THEN
      RETURN jsonb_build_object('outcome', 'conflict');
    END IF;
    RETURN jsonb_build_object('outcome', 'already_recorded', 'amount', prior_payment.amount);
  END IF;

  IF current_invoice.status IS DISTINCT FROM 'sent'
    OR current_invoice.stripe_checkout_session_id IS DISTINCT FROM p_expected_session
  THEN
    RETURN jsonb_build_object('outcome', 'conflict');
  END IF;

  remaining := current_invoice.amount - current_invoice.offline_paid_amount;
  payment_amount := coalesce(p_amount, remaining);
  IF payment_amount <= 0 OR payment_amount > remaining OR payment_amount <> round(payment_amount, 2) THEN
    RETURN jsonb_build_object('outcome', 'invalid_amount');
  END IF;

  INSERT INTO public.invoice_offline_payments (
    id, invoice_id, amount, method, paid_at, reference, note, check_number, check_photo_path,
    recorded_by, receipt_delivery
  ) VALUES (
    p_payment_id, p_invoice_id, payment_amount, p_method, p_paid_at, p_reference, p_note,
    p_check_number, p_check_photo_path, p_user_id,
    CASE WHEN p_send_receipt THEN 'pending' ELSE 'skipped' END
  );

  UPDATE public.invoices
  SET offline_paid_amount = offline_paid_amount + payment_amount,
      status = CASE WHEN payment_amount = remaining THEN 'paid' ELSE 'sent' END,
      paid_at = CASE WHEN payment_amount = remaining THEN p_paid_at ELSE NULL END,
      payment_method = CASE WHEN p_method = 'check' THEN 'offline_cheque' ELSE 'offline_' || p_method END,
      payment_reference = coalesce(p_check_number, p_reference),
      payment_note = p_note,
      payment_recorded_by = p_user_id,
      payment_recorded_at = now(),
      stripe_checkout_session_id = NULL,
      updated_at = now()
  WHERE id = p_invoice_id;

  RETURN jsonb_build_object('outcome', 'recorded', 'amount', payment_amount);
END;
$$;

REVOKE ALL ON FUNCTION public.record_invoice_offline_payment(uuid, uuid, uuid, text, numeric, text, timestamptz, text, text, text, text, uuid, boolean)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_invoice_offline_payment(uuid, uuid, uuid, text, numeric, text, timestamptz, text, text, text, text, uuid, boolean)
  TO service_role;

-- A retry can recover pending delivery without running in parallel with a current attempt.
CREATE FUNCTION public.claim_invoice_offline_receipt(p_payment_id uuid, p_invoice_id uuid)
RETURNS timestamptz
LANGUAGE sql
SET search_path = ''
AS $$
  UPDATE public.invoice_offline_payments
  SET receipt_delivery = 'pending', receipt_attempted_at = now()
  WHERE id = p_payment_id AND invoice_id = p_invoice_id
    AND receipt_delivery IN ('pending', 'failed')
    AND (receipt_attempted_at IS NULL OR receipt_attempted_at < now() - interval '30 seconds')
  RETURNING receipt_attempted_at;
$$;

REVOKE ALL ON FUNCTION public.claim_invoice_offline_receipt(uuid, uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_invoice_offline_receipt(uuid, uuid)
  TO service_role;
