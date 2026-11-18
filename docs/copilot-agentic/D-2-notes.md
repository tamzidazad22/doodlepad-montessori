# D-2: Copilot configure tools

## Tools (src/lib/copilot/registry/tools/)

| Tool | Kind / risk | Roles | Notes |
| --- | --- | --- | --- |
| `list_staff` | read | operator | `{id, name, role, status}`, filter by name, cap 50, no emails or phones |
| `list_curriculum_plans` | read | both | `{id, title, subject, unitCount}`, cap 30. Operator: all school plans. Teacher: only plans already assigned to their own classes (from their workspace snapshots, no subject, no school-wide query) |
| `create_class` | write / low | operator | name 1..80, grouping (`same_age` default or `mixed_age`), gradeNotes, guideIds (max 10, at least 1 needed), studentIds (max 40), planIds (max 5) |
| `add_students_to_class` | write / low | operator | classId + studentIds (1..30). Skips students already in the class |
| `add_child_to_family` | write / low | operator | familyId, first and last name, gradeLevel (name), dateOfBirth |
| `schedule_session` (changed) | write / low | both | preview now checks the activity is assigned to the class, shows names and school-zone time |

Helpers: `src/lib/copilot/configure.ts` (clock, time zone parsing and formatting, scoped student/staff/plan loaders and the shared checks) and `activityMatchesAssignment` / `assignmentForActivity` / `assignedPlanTitles` in `lookup.ts` (the single "is this activity schedulable for this class" rule, now also used by `list_activities`).

## Data-model facts

- Class membership is `school_classes.student_ids uuid[]` and `guide_ids uuid[]`. Guide ids are `staff_members.id`. There is no join table and no mirror of membership on `students`.
- Plan assignment is `school_classes.assignments` jsonb. The client sends `{plan_id, approach, overrides}`; the `validate_school_class` trigger builds the `snapshot` (and keeps an existing snapshot on update). `create_class` therefore sends `{plan_id, approach: 'together', overrides: []}` (the same shape `setup_school_suite` and the class form use) and does not build snapshots itself.
- The trigger enforces: one plan per subject, guides must be `staff_members` with role `teacher_guide`, people must belong to the school, an active class needs at least one guide, unique active name per school (case-insensitive).
- The classes API also refuses students whose `admission_status = 'pending_payment'`. The tools apply the same rule in preview and run.
- `dual-rostering.ts` has no write-time rule (it classifies cohorts and detects schedule conflicts for display), so a student can be in several classes. Nothing to mirror.

## How writes happen

The `school_classes` trigger only accepts the school owner (`auth.uid()` must be the school's operator) and the history trigger records `auth.uid()`. The service-role `ctx.admin` client has no `auth.uid()`, so it cannot write classes. `create_class` and `add_students_to_class` therefore write through `getClassesContext()` (`src/lib/classes-server.ts`), the same user-scoped client the classes API uses, after checking its school id equals `ctx.schoolId`. All reads still use `ctx.admin` scoped by `ctx.schoolId`. `add_students_to_class` reads the row and version, then updates only `student_ids` with `.eq('version', current)`; no row back means HTTP 409 with a "reload and retry" message.

`add_child_to_family` calls `addChildToFamily` (`src/lib/add-child-server.ts`) after re-checking the family (active, this school), the 12 child limit and a same-name sibling. A grade with an admission fee leaves the child `pending_payment` with an admission invoice; the success message says which.

## Time zones

- The system prompt gets `School Time Zone` and `Current local date and time` (weekday, date, time, UTC offset) from `ctx.school.timeZone` and an injectable `now` (default `new Date()`); the zone string is sanitized and validated, falling back to UTC.
- `schedule_session` preview parses `startsAt` as ISO 8601. With an offset or `Z` it is exact; without one the wall-clock time is read in the school zone (DST aware). It is normalized to UTC ISO in the payload, shown in the school zone in the card, refused if more than 5 minutes in the past or more than 400 days ahead.

## Gaps and risks

- `setup_school_suite` inserts classes with `ctx.admin`. Per the trigger above that would fail with 42501 in a real database (the offline tests use a fake). Not touched here; worth checking before relying on it.
- `add_child_to_family` has no request object, so the invoice email origin comes from `NEXT_PUBLIC_SITE_URL` only (empty if unset, which would give relative links in the admission invoice email).
- Class name limit is 80 in the tool (the API allows 100).
- A teacher's `schedule_session` preview cannot suggest plan titles (teachers do not get school-wide curriculum); it asks them to contact an operator.
- `tests/copilot-stream.test.mjs` "abort mid-stream" and the two tests after it are flaky on a loaded machine (also on the unmodified base); unrelated.
