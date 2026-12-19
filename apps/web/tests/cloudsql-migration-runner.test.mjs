import test from 'node:test'
import assert from 'node:assert/strict'

import {
  COMPATIBILITY_BOOTSTRAP_SQL,
  MIGRATION_DEPENDENCIES,
  SCHEMA_MIGRATION,
  checksum,
  loadMigrationPlan,
  prepareSql,
  topologicalSort,
} from '../../../scripts/run-cloudsql-migrations.mjs'

test('compatibility bootstrap defines Supabase auth roles, helpers, and required schemas', () => {
  for (const role of ['anon', 'authenticated', 'service_role']) {
    assert.match(COMPATIBILITY_BOOTSTRAP_SQL, new RegExp(`rolname = '${role}'`))
  }
  assert.match(COMPATIBILITY_BOOTSTRAP_SQL, /CREATE ROLE service_role NOLOGIN BYPASSRLS/)
  assert.match(COMPATIBILITY_BOOTSTRAP_SQL, /ALTER DEFAULT PRIVILEGES IN SCHEMA public/)
  assert.match(COMPATIBILITY_BOOTSTRAP_SQL, /CREATE EXTENSION IF NOT EXISTS pgcrypto/)
  assert.match(COMPATIBILITY_BOOTSTRAP_SQL, /CREATE SCHEMA IF NOT EXISTS auth/)
  assert.match(COMPATIBILITY_BOOTSTRAP_SQL, /CREATE TABLE IF NOT EXISTS auth\.users/)
  assert.match(COMPATIBILITY_BOOTSTRAP_SQL, /id uuid PRIMARY KEY DEFAULT gen_random_uuid\(\)/)
  assert.match(COMPATIBILITY_BOOTSTRAP_SQL, /encrypted_password text/)
  assert.match(COMPATIBILITY_BOOTSTRAP_SQL, /raw_app_meta_data jsonb/)
  assert.match(COMPATIBILITY_BOOTSTRAP_SQL, /raw_user_meta_data jsonb/)
  assert.match(COMPATIBILITY_BOOTSTRAP_SQL, /confirmation_token text/)
  assert.match(COMPATIBILITY_BOOTSTRAP_SQL, /recovery_token text/)
  assert.match(COMPATIBILITY_BOOTSTRAP_SQL, /auth_users_email_lower_key/)
  assert.match(
    COMPATIBILITY_BOOTSTRAP_SQL,
    /REVOKE ALL ON TABLE auth\.users FROM anon, authenticated, service_role/,
  )
  assert.match(COMPATIBILITY_BOOTSTRAP_SQL, /CREATE OR REPLACE FUNCTION auth\.uid\(\)/)
  assert.match(COMPATIBILITY_BOOTSTRAP_SQL, /request\.jwt\.claim\.sub/)
  assert.match(COMPATIBILITY_BOOTSTRAP_SQL, /CREATE OR REPLACE FUNCTION auth\.role\(\)/)
  assert.match(COMPATIBILITY_BOOTSTRAP_SQL, /request\.jwt\.claim\.role/)
  assert.match(COMPATIBILITY_BOOTSTRAP_SQL, /CREATE TABLE IF NOT EXISTS storage\.buckets/)
  assert.match(COMPATIBILITY_BOOTSTRAP_SQL, /GRANT SELECT, INSERT, UPDATE, DELETE/)
  assert.match(COMPATIBILITY_BOOTSTRAP_SQL, /cloudsql_schema_migrations/)
})

test('topological sort orders same-date migrations by dependencies, not filenames', () => {
  const names = [
    '20261008_create_classes.sql',
    '20261008_create_curriculum.sql',
    '20261008_curriculum_catalog.sql',
    '20261008_learning_identity_permissions.sql',
    '20261008_learning_workflow.sql',
  ]
  const ordered = topologicalSort(names)
  const position = (name) => ordered.indexOf(name)
  assert.ok(position('20261008_create_curriculum.sql') < position('20261008_create_classes.sql'))
  assert.ok(position('20261008_create_classes.sql') < position('20261008_learning_workflow.sql'))
  assert.ok(position('20261008_learning_workflow.sql') < position('20261008_curriculum_catalog.sql'))
  assert.ok(
    position('20261008_learning_workflow.sql') <
      position('20261008_learning_identity_permissions.sql'),
  )
})

test('topological sort fails closed on missing dependencies and cycles', () => {
  assert.throws(
    () => topologicalSort(['b.sql'], { 'b.sql': ['a.sql'] }),
    /depends on missing migration a\.sql/,
  )
  assert.throws(
    () => topologicalSort(['a.sql', 'b.sql'], { 'a.sql': ['b.sql'], 'b.sql': ['a.sql'] }),
    /dependency cycle/,
  )
})

test('SQL preparation removes only transaction wrapper lines and makes policies replaceable', () => {
  const source = `BEGIN;
DO $$ BEGIN
  PERFORM 1;
END $$;
CREATE POLICY "Operators manage assignments" ON assignments FOR ALL USING (true);
COMMIT;`
  const prepared = prepareSql(source)
  assert.doesNotMatch(prepared, /^BEGIN;$/m)
  assert.doesNotMatch(prepared, /^COMMIT;$/m)
  assert.match(prepared, /DO \$\$ BEGIN/)
  assert.match(
    prepared,
    /DROP POLICY IF EXISTS "Operators manage assignments" ON assignments;/,
  )
  assert.match(prepared, /CREATE POLICY "Operators manage assignments" ON assignments/)
})

test('checksum is deterministic and detects SQL changes', () => {
  assert.equal(checksum('SELECT 1'), checksum('SELECT 1'))
  assert.notEqual(checksum('SELECT 1'), checksum('SELECT 2'))
})

test('repository migration plan starts with schema and satisfies every declared dependency', async () => {
  const plan = await loadMigrationPlan()
  assert.equal(plan[0].name, SCHEMA_MIGRATION)
  assert.ok(plan.length > 60)
  const positions = new Map(plan.map((migration, index) => [migration.name, index]))
  for (const [name, dependencies] of Object.entries(MIGRATION_DEPENDENCIES)) {
    assert.ok(positions.has(name), `${name} is missing from the plan`)
    for (const dependency of dependencies) {
      assert.ok(positions.get(dependency) < positions.get(name), `${dependency} must precede ${name}`)
    }
  }
  assert.ok(plan.every((migration) => /^[a-f0-9]{64}$/.test(migration.checksum)))
})
