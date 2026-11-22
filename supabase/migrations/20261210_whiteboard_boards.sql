-- Whiteboard Studio: persisted boards for live teacher/student sync and session materials.
-- Additive. Private to the backend: RLS on, no policies, no anon/authenticated grants; the API
-- routes (service role) enforce who may read or write which row. NOT applied by this commit.
-- The app degrades gracefully while this table is missing (boards stay local to the browser).
BEGIN;
CREATE TABLE IF NOT EXISTS public.whiteboard_boards (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 school_id uuid NOT NULL REFERENCES public.schools(id),
 class_id uuid NOT NULL,
 session_id uuid,
 student_id uuid, -- NULL for the teacher board
 kind text NOT NULL CHECK(kind IN ('teacher','student','feedback')),
 -- scope (session or class) + student + kind; see boardKey() in src/lib/whiteboard.ts
 board_key text NOT NULL CHECK(char_length(board_key) BETWEEN 1 AND 200),
 doc jsonb NOT NULL DEFAULT '{}' CHECK(jsonb_typeof(doc)='object'),
 ready boolean NOT NULL DEFAULT false, -- student marked the work ready for review
 version integer NOT NULL DEFAULT 1,
 updated_by uuid REFERENCES auth.users(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(school_id, board_key),
 FOREIGN KEY(school_id, class_id) REFERENCES public.school_classes(school_id, id)
);
CREATE INDEX IF NOT EXISTS whiteboard_boards_scope ON public.whiteboard_boards(school_id, class_id, session_id);

ALTER TABLE public.whiteboard_boards ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.whiteboard_boards FROM anon, authenticated;
GRANT ALL ON public.whiteboard_boards TO service_role;
COMMIT;
