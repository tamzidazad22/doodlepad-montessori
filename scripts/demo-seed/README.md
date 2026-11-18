# Demo school seed

One command builds a believable, fully fictional school for the Copilot demo, and one command removes it.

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

School `Sunflower Microschool (DEMO)` (America/New_York, USD, $900 per child per month), owned by its own
operator. Everything is relative to the day you run it.

| Area | Content |
| --- | --- |
| Accounts (4) | demo operator, demo teacher (Priya Raman), second guide (Marcus Bell), demo parent (Okafor family) |
| Curriculum | 3 plans (Inquiry Science, Literacy Studio, Math in Action), 9 units, 36 activities, each with a learning goal |
| Classes | Sunflowers (5), Maker Studio (4), Explorers (4); the demo teacher guides all three |
| People | 8 families, 14 students (siblings included), 7 grades with a $250 admission fee |
| Sessions | about 47: 2 to 3 per class per week for the past 4 weeks and this week, next week planned |
| Deliberate schedule problems | next week Priya is double-booked (Sunflowers and an extra Explorers session on Wednesday morning); Maker Studio has no sessions next week |
| Learning history | about 165 learning records with attendance and understanding, 2 students with attendance near 67 percent, 1 near 80, several with a clear upward trend, about 45 pieces of student work, about 30 published family updates, plus private teacher notes (`PRIVATE-DEMO-NOTE`) and unpublished drafts |
| Daily feed | milestones, activities and photos (shown in reports) and meal and nap logs (never shown) |
| Billing | 15 invoices: paid, due soon and overdue, an unpaid total of about $8,600, one sliding-scale family (25 percent aid plus a $200 scholarship) |
| Forms | the 4 starter forms published, answered by half the families (some only partly), so `missing_forms` has a real answer |
| Admission | Kofi Mensah is admitted-pending: admission fee invoiced, not in a class, not billed tuition |

## Demo logins

`--apply` prints the four passwords once, in a block between `DEMO ACCOUNT CREDENTIALS` lines. They are not
stored anywhere; copy them. If you lose them, run `--reset --yes-seed-production` (rebuilds everything and
issues new passwords).

1. Open the app and sign in at the normal login page.
2. Operator: `demo-operator@doodlepad-demo.test` lands on `/dashboard` (setup is marked complete). Use this one for Copilot.
3. Teacher: `demo-teacher@doodlepad-demo.test` lands on `/teacher-home` with all three classes.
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
  demo operator (the class trigger requires `auth.uid()` to be the school owner). Sessions go through the
  real `save_learning_session` function.

## No email

The script imports no application code, sends no mail and calls no Supabase auth method that sends mail
(no `signUp`, invite, magic link or password-reset email). Accounts are created confirmed through the admin API.
The demo school has invoice reminders off and recurring tuition off, every open invoice is already marked as
emailed, and every address is `@doodlepad-demo.test`, so the daily invoice cron has nothing to send. Anything the
demo operator does later in the app (for example sending a real invitation from Copilot) is separate from this
script and would use the app's normal email path, to a `.test` address.

## Rehearsal checklist (sign in as the operator)

Use case 1: ask about a child
1. "Show me a progress report for Elsa Johansson." (lower attendance, plenty of gaps to talk about)
2. "How is Chidi doing in the last 3 weeks?" (clear upward trend)
3. "Write a short, warm update for Chidi's family from the report." (must not mention private notes)
4. "Which students have attendance below 85 percent?"

Use case 2: configure
5. "Create a class called Seedlings for Grade 1, with Priya Raman as guide." 
6. "Add Minh Nguyen to Maker Studio."
7. "Schedule Ramp Races: Predict and Test for Maker Studio next Tuesday at 10:30."
8. "Add a new child, Noor Haddad, Grade 1, to the Haddad family."

Use case 3: schedule and money
9. "What is on the schedule next week? Is anyone double-booked?" (expect the Priya conflict)
10. "Which classes have nothing scheduled next week?" (expect Maker Studio)
11. "How many hours did each guide work this week?"
12. "Who still owes tuition, and which forms are missing?"

Also try as the teacher: "Show my schedule for the week", and ask about a student in another school's name to
confirm it is not found.

## Known limits

- Data is relative to the run date. Re-run `--reset` if the demo gets stale, or before an important demo.
- Student photos and media are not seeded (photo posts have captions but no image).
- The sliding-scale invoice amount is computed in the script using the same rules as the app
  (checked against `calculateFamilyNetTuition` in the test).
- The seed does not create attendance clock-in data, payroll exports, messages or announcements. The Copilot
  payroll tool only reads session hours, which exist.
- The demo-day double-booking is created by moving a valid session onto Priya's Sunflowers time with a direct
  service-role update, because the database correctly refuses to create double bookings.
- `staff_members.id` equals the guide's auth user id so the payroll tool can show their names. This is a
  harmless choice for demo rows only.
- Copilot writes made during a demo (new classes, children, sessions) are tagged with the demo school id, so
  `--remove` cleans them up too.
