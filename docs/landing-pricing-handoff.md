# Landing and pricing implementation — 2026-11-05

Branch: `feat/public-pricing-product-hero`, based on `dc6e636`.

## Implementation

- Public `/pricing`: Microschool $99/month or $990/year for up to 50 active students; Growing Microschool $199/month or $1,990/year for 51–200.
- Both regular plans include every core module. Staff and parent accounts are included; payment-processing fees are separate.
- Separate founding pilot: $49/month for six months, up to 50 students, 3 operators and 5 teachers. Pilot CTAs retain `/pilot` and its existing request workflow.
- Regular plan CTAs use the existing `/signup` school-setup flow. This change publishes plan information; it does not implement subscription checkout or automated plan enforcement.
- Cancellation policy confirmed by Tamzid: cancel future renewals; access through the paid month/year, no prorated refunds.
- Landing hero uses an accessible, server-rendered illustrative dashboard, layered payment/progress/session cards, gradient masks and navy/emerald glows. Sample data is labelled. No raster assets or added client JavaScript.
- Two cards float 5–6px over 10–12 seconds. Motion is enabled only under `prefers-reduced-motion: no-preference`. Mobile CSS hides the progress card and simplifies the dashboard.
- Approved 1E Logo component preserved. The approved Plus Jakarta Sans font is bundled locally through `next/font/local`, removing build-time Google Fonts access.
- Pricing links added to the header, lower landing CTA and footer.
- Corrected stale signup copy advertising a free 90-day pilot; authentication code is unchanged. Pilot capacity copy now says up to 50 students.
- Updated route-guard regression coverage for public pricing and the existing admin sign-in gate. Admin APIs and pilot APIs are unchanged.

## Verification

- All 220 local tests pass: `node --test tests/*.test.mjs`.
- Type checking passes: `node node_modules/typescript/bin/tsc --noEmit`.
- Targeted ESLint and `git diff --check` pass.
- Production build passes: `npm run build -- --webpack`, including static generation of `/pricing`.
- Default Turbopack build could not complete under this restricted runtime. The Webpack production build passed.
- Visual desktop/mobile QA remains required. The runtime denies preview-server port binding (EPERM), and browser security blocks opening local HTML previews. Do not treat the responsive CSS as visually verified.
- GitHub push failed: DNS resolution for `github.com` is unavailable.
- Production deployment failed before upload: DNS resolution for `api.vercel.com` is unavailable.
- Verified deployment target from existing project link: Vercel project `doodlepad-microschool`, team scope `tazad22`, production `school.doodlepad.ai`.
- No production deployment, database change or migration occurred.

## Checkout

The original checkout is outside this session's writable roots. Work was isolated in:
`/Users/tamzidazad/Claude/Projects/Doodlepad/microschool-marketing`.

Original local changes (`next-env.d.ts` and the untracked logo ZIP) were preserved in the original checkout. The new checkout points to the same GitHub origin. `.env.local` and Vercel project linking remain ignored; no credentials were added to Git.

## Finish when access is available

1. Run the local app and inspect landing + pricing at desktop and mobile widths (including 320px), check CTA navigation and FAQ interaction, and verify reduced motion.
2. Resolve any visual issues, repeat checks as needed, and commit fixes.
3. Push the topic branch, open the requested PR, and deploy via the authorized Vercel CLI route using scope `tazad22`. Use a fresh token if the stored authentication is no longer valid.
4. Verify the live landing, public `/pricing`, existing `/pilot`, and signup/login navigation.
