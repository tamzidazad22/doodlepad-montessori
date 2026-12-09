import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
const { PGlite } = await import(process.env.PGLITE_MODULE || '@electric-sql/pglite')
const db = new PGlite()
const id = (n) => `${String(n).repeat(8)}-${String(n).repeat(4)}-4${String(n).repeat(3)}-8${String(n).repeat(3)}-${String(n).repeat(12)}`
const [S, S2, P, C1, C2, C3, C4] = [1, 2, 3, 4, 5, 6, 7].map(id)
await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
CREATE TABLE public.schools(id uuid PRIMARY KEY);
CREATE TABLE public.staff_members(id uuid PRIMARY KEY);
CREATE TABLE public.students(id uuid PRIMARY KEY, school_id uuid REFERENCES schools(id) ON DELETE CASCADE, parent_name text, parent_email text, parent_phone text, created_at timestamptz DEFAULT now());
INSERT INTO schools VALUES ('${S}'),('${S2}');
INSERT INTO students(id,school_id,parent_name,parent_email,parent_phone) VALUES
 ('${C1}','${S}','Sara Hossain','Sara@Example.test ','555-1000'),
 ('${C2}','${S}',NULL,'sara@example.test',NULL),
 ('${C3}','${S}',NULL,NULL,NULL),
 ('${C4}','${S2}','Sara Hossain','sara@example.test',NULL);`)
const first = await readFile(new URL('../../../supabase/migrations/20261103_invitations_and_student_accounts.sql', import.meta.url), 'utf8')
const second = await readFile(new URL('../../../supabase/migrations/20261104_families.sql', import.meta.url), 'utf8')
await db.exec(first)
await db.exec(second)
await db.exec(second)

await test('migrations are repeatable and drop the old per-child parent link', async () => {
  await assert.rejects(db.query('SELECT * FROM student_guardians'), /does not exist/)
})
await test('parent details on existing students become one family per school and email', async () => {
  const f = await db.query('SELECT school_id, name, email, phone FROM families ORDER BY school_id')
  assert.equal(f.rows.length, 2)
  const own = f.rows.find((r) => r.school_id === S)
  assert.deepEqual([own.name, own.email, own.phone], ['Sara Hossain', 'sara@example.test', '555-1000'])
  const s = await db.query('SELECT id, family_id FROM students ORDER BY id')
  const byId = Object.fromEntries(s.rows.map((r) => [r.id, r.family_id]))
  assert.equal(byId[C1], byId[C2])
  assert.equal(byId[C3], null)
  assert.notEqual(byId[C4], byId[C1])
})
await test('one family per email in a school, but the same email may be a family at another school', async () => {
  await assert.rejects(db.query(`INSERT INTO families(school_id,name,email) VALUES ('${S}','Dup','SARA@example.test')`), /duplicate key/)
  await db.exec(`INSERT INTO families(school_id,name,email) VALUES ('${S2}','Other','new@example.test')`)
})
await test('usernames are unique and required, and deleting a family removes its children', async () => {
  await db.exec(`INSERT INTO student_accounts(student_id,user_id,school_id,username) VALUES ('${C1}','${P}','${S}','maya1')`)
  await assert.rejects(db.query(`INSERT INTO student_accounts(student_id,user_id,school_id,username) VALUES ('${C2}','${S}','${S}','maya1')`), /duplicate key/)
  await assert.rejects(db.query(`INSERT INTO student_accounts(student_id,user_id,school_id) VALUES ('${C2}','${S}','${S}')`), /null value/)
  const fam = (await db.query(`SELECT family_id FROM students WHERE id='${C1}'`)).rows[0].family_id
  await db.exec(`DELETE FROM families WHERE id='${fam}'`)
  assert.equal((await db.query(`SELECT * FROM students WHERE id IN ('${C1}','${C2}')`)).rows.length, 0)
  assert.equal((await db.query('SELECT * FROM student_accounts')).rows.length, 0)
})
await test('client roles cannot read or change access tables', async () => {
  for (const role of ['anon', 'authenticated']) {
    await db.exec(`SET ROLE ${role}`)
    for (const t of ['invitations', 'families', 'student_accounts'])
      await assert.rejects(db.query(`SELECT * FROM ${t}`), /permission denied|row-level/)
    await db.exec('RESET ROLE')
  }
})
await db.close()
