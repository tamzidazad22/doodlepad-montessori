# Whiteboard Studio: UX nesting review

## Direction we were given

- Photo, video and materials belong under Session.
- The whiteboard is its own menu option and is also launchable from inside a session.
- When the session ends, the whiteboard output is added to that session's materials.

## What is implemented

| Direction | Implementation |
| --- | --- |
| Own menu option | `Whiteboard Studio` under Learning & Studios (operators, all archetypes) and in the teacher Today group. Gated by Curriculum > Activity library, same as Curriculum. |
| Launchable within a session | `Open Whiteboard Studio` button beside the interactive board field in the session workspace. It opens `/whiteboard?session=<id>&class=<id>`. The header then reads `Session: <title> - <class>`. |
| Output goes to the session | `Save & Add to Session Materials` renders the teacher board (and each student drawing, with the teacher's feedback layer) to PNG, uploads through the existing learning-files API, then appends to the session through `POST /api/whiteboard/materials`. The teacher board becomes an ordinary session resource. Student drawings are kept teacher-side on the session (`activity_snapshot.whiteboard_work`) so classmates never see each other's work. |
| Photo, video, materials under Session | Unchanged. Session remains the container for resources. The whiteboard only adds to it. |
| Gradebook | After saving, `Attach as Gradebook Evidence` links a student's drawing to a skill and level through the existing gradebook scores API. |

## Assessment

The nesting is right: Session owns materials, the whiteboard is a tool that produces materials. Two entry points avoid forcing teachers through the schedule for a quick ad-hoc board, while the session entry point carries the class and session so saving is one click.

Rough edges worth knowing about:

1. Saving is a deliberate button, not automatic at session end. There is no "session ended" event in the app today, so we did not guess at one. Boards are autosaved while live (when the `whiteboard_boards` migration is applied), so nothing is lost; the button turns the board into materials.
2. With no session selected, the board is a class board. It can be downloaded but not added to materials, and the button explains why.
3. Student boards need the migration for live sync. Until it is applied, the teacher board still works and saves to the session, and the grid shows empty tiles with a plain explanation.
4. Sync is persisted API plus a 3 second poll. This is the documented seam in `WhiteboardClient.tsx`; swapping in Supabase realtime does not change the API contract.

## Follow-ups

- Student entry point: students currently reach the board from `My work > Open my whiteboard` (`/student-work/whiteboard`). A per-session `Open whiteboard` link on each session card in My Learning would be the natural next step, plus a teacher "Share board link with class" action.
- Recorded video: a session recording (screen plus audio) saved straight into session materials. Needs a recording consent decision and a media type allow-list change in `learning-file-types.ts`.
- Document uploads: let teachers drop a PDF or image onto the board as a background (the object model has room for an `image` object type; uploads already exist).
- End-of-session prompt: when a session's end time passes with an unsaved board, offer `Add to session materials`.
- Realtime: replace polling with Supabase realtime broadcast for sub-second student tiles.
- Gradebook: allow evidence from the teacher board (class-level) and multiple students in one step.
