# Curriculum verification

Use Node 22.18+ (or a newer Node version with native TypeScript stripping).

```sh
node --test tests/curriculum.test.mjs
node node_modules/typescript/bin/tsc --noEmit --incremental false
node node_modules/eslint/bin/eslint.js 'src/app/(dashboard)/curriculum' src/app/api/curriculum src/lib/curriculum.ts src/lib/curriculum-server.ts src/components/layout/Sidebar.tsx
npm run build
```

The database suite runs the actual migration in isolated PGlite PostgreSQL. It never reads .env.local or connects to Supabase. Install PGlite in a temporary test directory, then point `PGLITE_MODULE` to its `dist/index.js` file URL:

```sh
npm install --prefix /tmp/doodlepad-curriculum-test --no-audit --no-fund @electric-sql/pglite
PGLITE_MODULE=file:///tmp/doodlepad-curriculum-test/node_modules/@electric-sql/pglite/dist/index.js node --test tests/curriculum-database.mjs
```

Before rollout, apply the migration to a test Supabase project and test the real API with an operator for each of two schools, a guide, and a parent. Confirm plan creation/editing, duplicate subject handling, stale-version conflicts and cross-school denial. The isolated SQL suite is not a replacement for this environment check.
