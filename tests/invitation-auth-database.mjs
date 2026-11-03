import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
const { PGlite } = await import(process.env.PGLITE_MODULE || '@electric-sql/pglite')
const db = new PGlite()
const [S, P, Q, R, C1, C2, C3] = [1, 2, 3, 4, 5, 6, 7].map((n) => `${String(n).repeat(8)}-${String(n).repeat(4)}-4${String(n).repeat(3)}-8${String(n).repeat(3)}-${String(n).repeat(12)}`)
await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS; CREATE SCHEMA auth;
CREATE TABLE auth.users(id uuid PRIMARY KEY, email text, email_confirmed_at timestamptz, created_at timestamptz DEFAULT now(), raw_app_meta_data jsonb, raw_user_meta_data jsonb);
CREATE TABLE public.schools(id uuid PRIMARY KEY);
CREATE TABLE public.staff_members(id uuid PRIMARY KEY);
CREATE TABLE public.students(id uuid PRIMARY KEY, school_id uuid, parent_email text, student_email text);
INSERT INTO schools VALUES ('${S}');
INSERT INTO students VALUES ('${C1}','${S}','Parent@Example.test','kid@example.test'),('${C2}','${S}','parent@example.test',NULL),('${C3}','${S}','unconfirmed@example.test',NULL);
INSERT INTO auth.users(id,email,email_confirmed_at,raw_user_meta_data) VALUES
 ('${P}','parent@example.test',now(),'{"role":"parent"}'),
 ('${Q}','kid@example.test',now(),'{"role":"student"}'),
 ('${R}','unconfirmed@example.test',NULL,'{"role":"parent"}');`)
const sql = await readFile(new URL('../supabase/migrations/20261103_invitation_auth.sql', import.meta.url), 'utf8')
await db.exec(sql)
await db.exec(sql)
await test('existing email-matched parents and students are linked once, unconfirmed accounts are not', async () => {
  const g = await db.query('SELECT student_id, user_id FROM student_guardians ORDER BY student_id')
  assert.deepEqual(g.rows.map((r) => [r.student_id, r.user_id]), [[C1, P], [C2, P]])
  const a = await db.query('SELECT student_id, user_id, username FROM student_accounts')
  assert.deepEqual(a.rows, [{ student_id: C1, user_id: Q, username: null }])
})
await test('usernames are unique and client roles cannot read or change access tables', async () => {
  await db.exec(`INSERT INTO student_accounts(student_id,user_id,school_id,username) VALUES ('${C2}','${R}','${S}','maya1')`)
  await assert.rejects(db.query(`INSERT INTO student_accounts(student_id,user_id,school_id,username) VALUES ('${C3}','${P}','${S}','maya1')`), /duplicate key/)
  for (const role of ['anon', 'authenticated']) {
    await db.exec(`SET ROLE ${role}`)
    for (const t of ['invitations', 'student_guardians', 'student_accounts'])
      await assert.rejects(db.query(`SELECT * FROM ${t}`), /permission denied|row-level/)
    await db.exec('RESET ROLE')
  }
})
await db.close()
