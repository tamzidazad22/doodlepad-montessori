-- Schedule send for newsletters: an operator picks a date and time (in the school's time zone) and a
-- cron job (/api/cron/newsletters) sends the newsletter when it is due. Additive and idempotent.
-- NOT applied by this commit. Until it is applied the app hides the "Schedule send" option and keeps
-- working as before (draft -> sent).
--
-- Statuses: draft -> scheduled -> sending -> sent. 'failed' is a scheduled send that could not go out
-- (last_error says why); the operator can retry, reschedule or return it to a draft. save_newsletter
-- already refuses edits to any row that is not a draft, so scheduled/sending/failed rows are locked.
-- Claiming (scheduled -> sending) is a single guarded UPDATE in the app, so overlapping cron runs
-- cannot both send the same newsletter.
BEGIN;
ALTER TABLE public.newsletters ADD COLUMN IF NOT EXISTS scheduled_for timestamptz;
ALTER TABLE public.newsletters ADD COLUMN IF NOT EXISTS scheduled_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;
ALTER TABLE public.newsletters ADD COLUMN IF NOT EXISTS send_attempts integer NOT NULL DEFAULT 0;
ALTER TABLE public.newsletters ADD COLUMN IF NOT EXISTS send_claimed_at timestamptz;
ALTER TABLE public.newsletters ADD COLUMN IF NOT EXISTS last_error text CHECK(last_error IS NULL OR char_length(last_error) <= 500);

ALTER TABLE public.newsletters DROP CONSTRAINT IF EXISTS newsletters_status_check;
ALTER TABLE public.newsletters ADD CONSTRAINT newsletters_status_check
 CHECK(status IN ('draft','scheduled','sending','failed','sent'));

ALTER TABLE public.newsletters DROP CONSTRAINT IF EXISTS newsletters_scheduled_needs_time;
ALTER TABLE public.newsletters ADD CONSTRAINT newsletters_scheduled_needs_time
 CHECK(status NOT IN ('scheduled','sending','failed') OR scheduled_for IS NOT NULL);

-- The cron job looks for due rows across all schools.
CREATE INDEX IF NOT EXISTS newsletters_due ON public.newsletters(scheduled_for) WHERE status='scheduled';
COMMIT;
