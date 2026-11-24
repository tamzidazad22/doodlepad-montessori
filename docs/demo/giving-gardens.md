# Giving Gardens of Indiana demo school

Seeded by `node scripts/seed-giving-gardens.mjs --apply` (dry run by default; `--remove` deletes only this school and the demo users it created). Re-running `--apply` is safe. School time zone: America/Indiana/Indianapolis.

All accounts use the password `DoodleDemo2026!`.

| Role | Email | Name |
| --- | --- | --- |
| School admin / operator | admin@givinggardens.demo | Dana Whitfield |
| Teacher (use for the live clock-in) | teacher1@givinggardens.demo | Maria Alvarez |
| Teacher (has a missing clock-out) | teacher2@givinggardens.demo | James Okoye |
| Teacher (has an edited entry) | teacher3@givinggardens.demo | Priya Raman |
| Parent, Brandt family (Owen K, Lila Gr 2) | parent1@givinggardens.demo | Kayla Brandt |
| Parent, Hollis family (Jaylen Gr 3) | parent2@givinggardens.demo | Marcus Hollis |
| Parent, Kowalski family (Nora Gr 1, Henry Gr 4) | parent3@givinggardens.demo | Sarah Kowalski |
| Parent, Fischer family (Violet Gr 5) | parent4@givinggardens.demo | Tom Fischer |

## Clock in / clock out walkthrough

1. Sign in as `teacher1@givinggardens.demo`, open `/attendance`, and choose the **Staff** tab. Tap **Clock In**, then **Clock Out** later. Maria has no open shift, so she can clock in right away.
2. Sign in as `admin@givinggardens.demo`, open `/attendance?tab=staff` to see everyone's shifts and who is clocked in now. Use `/staff?tab=timesheets` for timesheets and CSV export.
3. Seeded history (last 14 days, weekdays): about 35 shifts, some split by a lunch break. James Okoye's last shift (the previous weekday) has no clock-out, so it shows as active; the admin corrects it from the timesheet. Priya Raman has one entry marked edited. Maria has one long field-trip day.
4. Do not clock James in during the demo (he already has an open shift); fix his shift as admin first.

## Notes

- Student attendance for the same 10 school days is seeded for the six students (mostly present, a few late, absent and excused).
- Payroll pay profiles (`staff_compensation_profiles`) are seeded only when the payroll migrations (`20261120_payroll_adp.sql`, `20261212_payroll_hr_profiles.sql`) are applied on the Supabase project; the script skips them with a note otherwise, and the Payroll page will not show rates until they are.
- Parents sign in to `/parents`; families are linked by user id and email.
