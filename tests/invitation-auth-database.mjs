import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
const { PGlite } = await import(process.env.PGLITE_MODULE || '@electric-sql/pglite')
const db = new PGlite()
const [S, P, C1, C2] = [1, 2, 3, 4].map(
  (n) => `${String(n).repeat(8)}-${String(n).repeat(4)}-4${String(n).repeat(3)}-8${String(n).repeat(3)}-${String(n).repeat(12)}`,
)
await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
CREATE TABLE public.schools(id uuid PRIMARY KEY);
CREATE TABLE public.staff_members(id uuid PRIMARY KEY);
CREATE TABLE public.students(id uuid PRIMARY KEY, school_id uuid);
INSERT INTO schools VALUES ('${S}');
INSERT INTO students VALUES ('${C1}','${S}'),('${C2}','${S}');`)
const sql = await readFile(new URL('../supabase/migrations/20261103_invitations_and_student_accounts.sql', import.meta.url), 'utf8')
await db.exec(sql)
await db.exec(sql)
await test('migration is repeatable and starts empty', async () => {
  for (const t of ['invitations', 'student_guardians', 'student_accounts'])
    assert.equal((await db.query(`SELECT * FROM ${t}`)).rows.length, 0)
})
await test('a parent links to several children once, usernames are unique and required', async () => {
  await db.exec(`INSERT INTO student_guardians VALUES ('${C1}','${P}','${S}'),('${C2}','${P}','${S}')`)
  await assert.rejects(db.query(`INSERT INTO student_guardians VALUES ('${C1}','${P}','${S}')`), /duplicate key/)
  await db.exec(`INSERT INTO student_accounts(student_id,user_id,school_id,username) VALUES ('${C1}','${P}','${S}','maya1')`)
  await assert.rejects(db.query(`INSERT INTO student_accounts(student_id,user_id,school_id,username) VALUES ('${C2}','${S}','${S}','maya1')`), /duplicate key/)
  await assert.rejects(db.query(`INSERT INTO student_accounts(student_id,user_id,school_id) VALUES ('${C2}','${S}','${S}')`), /null value/)
})
await test('client roles cannot read or change access tables', async () => {
  for (const role of ['anon', 'authenticated']) {
    await db.exec(`SET ROLE ${role}`)
    for (const t of ['invitations', 'student_guardians', 'student_accounts'])
      await assert.rejects(db.query(`SELECT * FROM ${t}`), /permission denied|row-level/)
    await db.exec('RESET ROLE')
  }
})
await db.close()
