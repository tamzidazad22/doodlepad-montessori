import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
const { PGlite } = await import(process.env.PGLITE_MODULE || '@electric-sql/pglite')
const db = new PGlite()
await db.exec(`CREATE ROLE authenticated; CREATE ROLE anon; CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.user_id', true), '')::uuid $$;
CREATE TABLE public.schools(id uuid PRIMARY KEY, operator_id uuid);
GRANT USAGE ON SCHEMA auth TO authenticated, anon;
GRANT SELECT ON public.schools TO authenticated;
INSERT INTO schools VALUES ('11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),('22222222-2222-4222-8222-222222222222','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');`)
await db.exec(await readFile(new URL('../../../supabase/migrations/20261008_create_curriculum.sql', import.meta.url), 'utf8'))
const schoolA='11111111-1111-4111-8111-111111111111',schoolB='22222222-2222-4222-8222-222222222222'
await db.exec(`INSERT INTO curriculum_subjects(id,school_id,name) VALUES ('33333333-3333-4333-8333-333333333333','${schoolA}','Nature'),('44444444-4444-4444-8444-444444444444','${schoolB}','Nature');
INSERT INTO curriculum_plans(id,school_id,subject_id,title,source_type) VALUES ('55555555-5555-4555-8555-555555555555','${schoolA}','33333333-3333-4333-8333-333333333333','Plants','school_created'),('66666666-6666-4666-8666-666666666666','${schoolB}','44444444-4444-4444-8444-444444444444','Rivers','blended');
SET ROLE authenticated; SET test.user_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';`)
await test('operator reads only their school subjects and plans', async () => { assert.equal((await db.query('SELECT * FROM curriculum_subjects')).rows.length,1); assert.deepEqual((await db.query('SELECT title FROM curriculum_plans')).rows,[{title:'Plants'}]) })
await test('cross-school update cannot change another plan', async () => { assert.equal((await db.query("UPDATE curriculum_plans SET title='Changed' WHERE id='66666666-6666-4666-8666-666666666666' RETURNING id")).rows.length,0) })
await test('cross-school insert is rejected by RLS', async () => { await assert.rejects(db.query(`INSERT INTO curriculum_subjects(school_id,name) VALUES ('${schoolB}','Math')`),/row-level security/) })
await test('cannot associate a plan with another school subject', async () => { await assert.rejects(db.query(`INSERT INTO curriculum_plans(school_id,subject_id,title,source_type) VALUES ('${schoolA}','44444444-4444-4444-8444-444444444444','Invalid','existing')`),/foreign key/) })
await test('same-school case-insensitive duplicate subject is rejected', async () => { await assert.rejects(db.query(`INSERT INTO curriculum_subjects(school_id,name) VALUES ('${schoolA}',' nature ')`),/unique/) })
await test('same-school writes persist and increment version', async () => { const result=await db.query("UPDATE curriculum_plans SET overview='A new overview' WHERE id='55555555-5555-4555-8555-555555555555' AND version=1 RETURNING version,overview"); assert.deepEqual(result.rows,[{version:2,overview:'A new overview'}]); assert.equal((await db.query("UPDATE curriculum_plans SET overview='Stale edit' WHERE id='55555555-5555-4555-8555-555555555555' AND version=1 RETURNING id")).rows.length,0) })
await test('authenticated non-owner cannot read or create school curriculum', async () => { await db.exec("SET test.user_id='cccccccc-cccc-4ccc-8ccc-cccccccccccc'"); assert.equal((await db.query('SELECT * FROM curriculum_plans')).rows.length,0); await assert.rejects(db.query(`INSERT INTO curriculum_subjects(school_id,name) VALUES ('${schoolA}','Math')`),/row-level security/) })
await test('anonymous access is denied', async () => { await db.exec('RESET ROLE; SET ROLE anon'); await assert.rejects(db.query('SELECT * FROM curriculum_plans'),/permission denied/) })
await db.close()
