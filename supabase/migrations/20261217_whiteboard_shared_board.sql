-- Whiteboard Studio: collaborative "shared" board (one per class/session, student_id NULL).
-- Additive and idempotent. Only widens the kind CHECK on public.whiteboard_boards so it also allows
-- 'shared'; no data is touched. NOT applied by this commit. Until it is applied the app answers
-- shared-board requests with 503 { unavailable: true, reason: 'shared_board_not_migrated' } and the
-- rest of the whiteboard keeps working.
BEGIN;
DO $$
DECLARE
 c record;
BEGIN
 -- Drop whichever CHECK constraint(s) on this table mention the kind column (the auto-name is
 -- whiteboard_boards_kind_check, but look it up rather than assume), then add the wider one.
 FOR c IN
  SELECT con.conname
  FROM pg_constraint con
  JOIN pg_attribute att ON att.attrelid = con.conrelid AND att.attnum = ANY (con.conkey)
  WHERE con.conrelid = 'public.whiteboard_boards'::regclass
   AND con.contype = 'c'
   AND att.attname = 'kind'
 LOOP
  EXECUTE format('ALTER TABLE public.whiteboard_boards DROP CONSTRAINT %I', c.conname);
 END LOOP;
 ALTER TABLE public.whiteboard_boards
  ADD CONSTRAINT whiteboard_boards_kind_check CHECK (kind IN ('teacher','student','feedback','shared'));
END $$;
COMMIT;
