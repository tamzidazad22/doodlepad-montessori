# Microschool portal — handover (written 2026-11-05)

## The deadline
Demo with **Raj Vekaria (ABC Montessori)** — **today, Thu 5 Nov, 8–9am PST**.

## Who is who
- **Abrar** (`abrarhasan@doodlepad.ai`, GitHub `AlchemistReturns`) is the developer. Tamzid relays
  his Slack messages; Abrar has no Vercel/Supabase admin rights.
- Tamzid does not run command lines. Claude runs everything end to end.

## Repo / infra
- Repo `tamzidazad22/doodlepad-microschool`, checkout `/Users/tamzidazad/Documents/Codebases/doodlepad-microschool`.
- Live at **school.doodlepad.ai** (also `doodlepad-microschool.vercel.app`). Returns 200.
- Supabase project **`dfcikdyctsycrmgieigu`** ("Microschool OS", Doodlepad org, **Free plan**).
- Vercel token at `/private/tmp/claude-501/-Users-tamzidazad-Documents/a78c3e21-85ac-4c7b-9bae-424b68ae40b8/scratchpad/vct`
  (chmod 600). **Revoke when done.** The `RESEND_API_KEY` was pasted in plaintext in the old session —
  **rotate it.**

## State as of this handover
- **No open PRs.** #5–#18 all merged.
- `main` tip: `db5ba7b` (a revert of `a8a751a` "Launch Doodlepad Microschools brand mark" — someone
  landed a brand mark and immediately reverted it; find out who/why before re-landing).
- Untracked in the working dir: `Doodlepad_Microschools_Final_Logo_Package.zip` — related to that
  brand mark, not committed.
- `main` verified clean: `tsc --noEmit` exit 0, **220/220 tests**, `npm run build` compiles.

## Open items, highest first

1. **`main` is NOT deployed.** The last deploy I made was `dpl_KZx2vkWmCbefMuQgugYVaGmYsMmD` at the
   #16 merge. PRs **#17 (student portal) and #18 (demo changes) are merged but not in production.**
   Verify what production is actually serving before deciding.
2. **Migration `20261113_invoice_generation_day.sql` is unapplied.** Remote history ends at
   `20261112`. The cron route falls back to a query without the column, so nothing breaks — the
   Settings control just won't persist. Apply with the hold-back technique (see below).
3. **Nobody has signed in since any of the last five merges.** Not one role walked. The student
   portal was rewritten twice, billing twice, the teacher panel is brand new, the demo role switcher
   is gone. This is the single biggest risk to the demo.
4. **Seed ABC Montessori data** — Abrar asked for this. Blocked on facts: school name, time zone,
   currency, monthly fee, class names + teacher per class, student count, and whether it replaces
   "Doodlepad Demo Microschool" or sits beside it. Do not invent a real school's roster.
5. **Turn off Supabase "Confirm email"** — Abrar asked; Tamzid was walked to the page
   (Authentication → Sign In / Providers → toggle → Save changes) but it is unconfirmed whether he
   did it. Note: with signups open too, anyone who finds the domain can make an account. Turn both
   back on after the demo.
6. **Supabase is on the Free plan and has auto-paused twice.** A pause this morning kills the demo.
7. **Invitation email has never sent once.** Resend domain `mail.doodlepad.ai` verification is
   Abrar's step and unconfirmed. DNS records are in at Namecheap.
8. **`gitForkProtection`** blocks every Git-triggered production deploy of Abrar's commits. Deploy
   via CLI: `npx vercel deploy --prod --yes --token <vct> --scope tazad22`.
9. **Mystery `zz-e2e-*` users in production auth** (4, paired `-p@`/`-op@example.test`) plus two
   orphan `zz-e2e-*` schools. The DB test suite uses PGlite and is NOT the cause — something else
   points at production. Ask Abrar.
10. Two empty orphan schools ("Dawah", "Dawahnet") still present; safe to drop.
11. `NEXT_PUBLIC_DEMO_PASSWORD` / `NEXT_PUBLIC_DEMO_LOGIN` are now dead vars shipping a password to
    every browser. Remove them.

## Things that will bite you

- **Deployment policy flipped.** `AGENTS.md` used to grant standing auto-deploy authorization.
  PR #17 replaced it with: *"Do not deploy automatically... Deploy and run database migrations only
  when the user explicitly says so."* Honour the new text.
- **Migration hold-back technique.** `supabase/migrations` has many files sharing a version prefix,
  and the CLI keys history by prefix only, so a plain `db push` fails. To apply a new migration:
  move aside every file whose prefix duplicates another, keeping exactly one per recorded version
  plus the new file; `npx supabase db push --linked --dry-run`; push; move the files back.
- **Stale `.next` causes false TS2307 errors** after routes are deleted. `rm -rf .next` before `tsc`.
- **Tests run on isolated PGlite**, never Supabase.
- `AGENTS.md`: this is a modified Next.js — read `node_modules/next/dist/docs/` before writing code.
  Read `BRAND_GUIDELINES.md` before changing UI.
- Don't verify a PR in a git worktree under the scratchpad: symlinked `node_modules` breaks the
  turbopack build. Check out the tip as a local branch in the main checkout instead.
- Never remove worktrees or branches — Codex runs in parallel on these repos.

## Recently done (so you don't redo it)
- `school.doodlepad.ai` set up end to end (Vercel domain, Namecheap CNAME, Supabase redirect URLs).
- Resend DNS records added at Namecheap; Google Workspace mail untouched.
- Four Vercel env vars set (`RESEND_API_KEY`, `EMAIL_FROM`, `NEXT_PUBLIC_SITE_URL`, `PAYMENTS_APP_URL`)
  and Supabase custom SMTP pointed at Resend.
- Migrations `20261104`–`20261112` applied to production.
- `golammostaeen@gmail.com` purged from the portal.
