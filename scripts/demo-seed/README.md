# Demo school seed

One command builds a believable, fully fictional Montessori school (ages 0 to 6) for demos, and one command
removes it.

```
node scripts/demo-seed/seed.mjs                                   # dry run (default): prints the plan, no network
node scripts/demo-seed/seed.mjs --status                          # read-only: does it exist, with row counts
node scripts/demo-seed/seed.mjs --apply  --yes-seed-production    # create it
node scripts/demo-seed/seed.mjs --remove --yes-seed-production    # delete ONLY the demo data
node scripts/demo-seed/seed.mjs --reset  --yes-seed-production    # remove, then create again
```

Options: `--reset-passwords` (new passwords for existing demo accounts), `--expect-host=<host>` (abort if the
target Supabase host differs). Credentials come from `.env.local` (`NEXT_PUBLIC_SUPABASE_URL`,
`NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`). Only the project host is ever printed.

There is no separate dev database, so this seeds the project `.env.local` points to. It is built to be safe
for that: see "Isolation" below. Never run it with an `.env.local` you do not recognise.

## What it creates

School `Maple Grove Montessori (DEMO)` (America/New_York, USD, $1,450 per child per month), owned by its own
operator. It is invented and not modelled on any real school. Everything is relative to the day you run it.

| Area | Content |
| --- | --- |
| Accounts (4) | demo operator, lead guide (Priya Raman), Toddler guide (Marcus Bell), demo parent (Okafor family) |
| Age ranges | Toddler and Primary, each with a $250 admission fee (stored in `school_grades`) |
| Environments | Toddler Community (5 children, Priya and Marcus) and Primary Environment (8 children, Priya) |
| People | 8 families, 14 children aged 18 months to 6 years (siblings across both environments) |
| Attendance | every school day of the last four weeks with check-in and check-out times, about 45 absent or excused days (two children near 70 percent), and this morning's arrivals when run after 9:00 on a school day |
| Daily feed | Montessori classroom moments (practical life, sensorial, language, math), activities and photos, plus Toddler meal and nap logs |
| Billing | 15 invoices: paid, due soon and overdue, one sliding-scale family (25 percent aid plus a $200 scholarship) |
| Forms | the 4 starter forms published, answered by half the families (some only partly), so `missing_forms` has a real answer |
| Admission | Kofi Mensah is admitted-pending: admission fee invoiced, not in an environment, not billed tuition |

It creates no curriculum, sessions, assignments, gradebook or program data: those microschool features were
removed in Phase 0. Module visibility is the childcare preset plus Montessori records (`curriculum.montessori`).

## Demo logins

`--apply` prints the four passwords once, in a block between `DEMO ACCOUNT CREDENTIALS` lines. They are not
stored anywhere; copy them. If you lose them, run `--reset --yes-seed-production` (rebuilds everything and
issues new passwords).

1. Open the app and sign in at the normal login page.
2. Operator: `demo-operator@doodlepad-demo.test` lands on `/dashboard` (setup is marked complete). Use this one for Copilot.
3. Teacher: `demo-teacher@doodlepad-demo.test` lands on `/teacher-home` with both environments.
4. Parent: `demo-parent@doodlepad-demo.test` opens `/parents` for Chidi and Zara Okafor.
5. Use a private window, or sign out first, when switching roles.

## Isolation from real data

- A new operator account and a new school. `getPrimarySchoolContextForUser` finds a school by
  `operator_id`, so the demo operator only ever sees the demo school and real users never see it.
- Every row written carries the demo school id (`plan.schoolId`, a fixed uuid). The script never reads
  another school's rows. It does list auth users to find its four exact addresses and ignores every other user.
- All four accounts use the reserved `.test` TLD, and are tagged `app_metadata.demo_seed = true`.
  `--remove` refuses to delete any account without that tag.
- `--apply` is idempotent: if the school exists it prints status and changes nothing. A school with the demo
  name owned by anyone else makes `--apply` stop. `--remove` only acts on the school owned by the demo operator
  with the exact demo name, prints counts first, deletes by `school_id` in foreign-key order, and re-checks
  that everything is gone.
- Writes that need the service role use the admin client. `school_classes` is written while signed in as the
  demo operator (the class trigger requires `auth.uid()` to be the school owner).

## No email

The script imports no application code, sends no mail and calls no Supabase auth method that sends mail
(no `signUp`, invite, magic link or password-reset email). Accounts are created confirmed through the admin API.
The demo school has invoice reminders off and recurring tuition off, every open invoice is already marked as
emailed, and every address is `@doodlepad-demo.test`, so the daily invoice cron has nothing to send. Anything the
demo operator does later in the app (for example sending a real invitation from Copilot) is separate from this
script and would use the app's normal email path, to a `.test` address.

## Rehearsal checklist (sign in as the operator)

Attendance and the day
1. Open Attendance: today's arrivals are checked in; earlier days show times, absences and excused notes.
2. Open the Toddler Community daily feed: meals, naps and classroom moments.

Families and money
3. "Who still owes tuition, and which forms are missing?" (open and overdue invoices, partly answered forms)
4. Open the Brooks-Lee family billing profile (sliding scale plus scholarship).
5. Open Kofi Mensah: admission fee pending, not yet in an environment.

Configure
6. "Add Minh Nguyen's sibling Noor Nguyen, Primary, to the Nguyen family."
7. "Create an environment called Nido for children under 18 months, with Priya Raman as guide."

Also sign in as Marcus (Toddler guide) to confirm he only sees the Toddler Community.

## Known limits

- Data is relative to the run date. Re-run `--reset` if the demo gets stale, or before an important demo.
- Student photos and media are not seeded (photo posts have captions but no image).
- The sliding-scale invoice amount is computed in the script using the same rules as the app
  (checked against `calculateFamilyNetTuition` in the test).
- No Montessori lesson records, payroll exports, messages or announcements are seeded.
- The Copilot child report is still built on the removed microschool sessions, so it shows no attendance for
  these children yet (Phase 1 follow-up). The Attendance page shows the seeded data.
- `staff_members.id` equals the guide's auth user id so staff tools can show their names. This is a
  harmless choice for demo rows only.
- Writes made during a demo (new environments, children) are tagged with the demo school id, so `--remove`
  cleans them up too. An older `Sunflower Microschool (DEMO)` seed is not recognised: remove it before this one.
