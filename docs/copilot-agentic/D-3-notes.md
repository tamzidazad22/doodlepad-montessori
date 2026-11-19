# D-3: Copilot report tools

Two read tools, both for operators and teachers: `get_child_report` and `summarize_schedule`. Shared logic is in `src/lib/copilot/report-data.ts` (loaders take the admin client and ids; aggregation is pure) so a parent-facing report or an emailed digest can reuse it.

## Data sources

get_child_report (per student, last N days, default 30, range 7 to 180):

| Section | Table / existing code |
| --- | --- |
| Basics | `students` (id, first_name, last_name, grade_level) and the student's non-archived `school_classes` (via `loadVisibleClasses` in `lookup.ts`) |
| Sessions held and upcoming | `learning_sessions` containing the student in `student_ids`, not cancelled; day bucketing with `localDateTime`/`todayIn` from `week-calendar.ts` in the school time zone (`getSchoolTimeZone` from `school-week.ts`) |
| Attendance | `learning_records.attendance` per session, counted with `attendanceSummary` from `learner-profile.ts` (same source as the teacher learner profile and parent portal). Rate = (present + late) / marked sessions |
| Mastery | `learning_records.understanding/completion/goal_refs`, turned into goal levels (0 to 4) with `buildMasteryByStudent` from `mastery-progress.ts`, the rule the parent mastery view uses. "Change" = level now minus first level in the period |
| Recent work | `learning_work` (session activity title, submitted date, number of attachments). The child's written response is not returned |
| Updates | `family_learning_updates` (published to the family) plus `daily_feed_entries` of type milestone, activity or photo for the child or class-wide, matching what `parent-feed-server.ts` exposes. Meal, nap and potty posts are left out as not progress |
| Upcoming | planned sessions in the next 7 days, max 6 |

summarize_schedule: `learning_sessions` for the range (wide UTC window, then exact local-day filtering), `school_classes` for names, `staff_members` (names only) via `loadGuideNames`, `students` (names only, only for people named in a conflict).

## Privacy decisions

- Never selected: date of birth, medical info, parent contact details, addresses, pickup authorizations, billing/invoices, family notes. Every `select` names its columns (a test asserts no `*` and no forbidden column).
- `learning_records.private_note`, `student_feedback` and the unpublished `family_update` draft are never read; `learning_sessions.private_notes` is never read. Only what a parent can already see is used.
- Student free-text responses are not returned (titles and dates only).
- Every DB string reaching the model goes through `sanitizePromptValue` (names and titles one line, prompt markers stripped, length capped).
- Scoping: all queries carry `school_id`. Operators may report on any student in the school. Teachers only on students in non-archived classes they guide (`getTeacherWorkspace`), and the sessions are restricted to those classes. A foreign-school id, a missing id and a student outside the teacher's classes all return the same `{ found: false, message: 'I could not find that student in your classes.' }`, and the teacher path reads no student data before deciding.
- The tool descriptions tell the model to base the narrative only on the returned facts, to state `dataGaps` plainly and never invent grades, attendance or progress.

## Cards

Both cards are read-only (no confirm button): `child_report` and `schedule_summary`. `SchoolCopilot.tsx` renders these as link-only like the payroll summary. The report card links to `/teacher-learners/<id>` for teachers and `/learning-progress` for operators (no per-student operator page exists). The schedule card links to `/sessions?week=<monday>`.

## Schedule rules

Default range is Monday to Sunday of the current week in the school's time zone. One bound given means a 7-day window; reversed bounds swap; more than 31 days is shortened (`range.capped`). Cancelled sessions are counted in `cancelled` but excluded from days, totals and conflicts. A conflict is two sessions that overlap in time and share a guide or a student (touching end/start is fine). `gaps` are active classes with no live session in range. At most 60 sessions are returned to the model (`truncated`); totals and conflict detection use all sessions (read cap 1000 rows).

## Known gaps and future work

- Daily check-in/out `attendance` table (arrival and departure times) is not used. Attendance comes from per-session learning records; a school that only takes a daily roll call will show "No attendance records in this period".
- Mastery is derived from teacher "understanding" marks, there is no separate grade or standards column. Mastery, work and updates will be empty in a demo school that has not recorded session observations.
- No parent-facing report (parents asking Copilot about their own child) and no "email this report to the family" action. Both are future work; the loaders are reusable but a parent flow needs its own auth scoping (family-to-child) rather than staff scoping.
- No PDF/print export, no comparison with the previous period, no class-level report.
- Conflict detection ignores rooms and sessions in different time zones, and caps the listed conflicts at 20 (`conflictCount` has the true number).
