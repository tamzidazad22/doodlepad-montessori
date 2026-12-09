import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
const { PGlite } = await import(process.env.PGLITE_MODULE || '@electric-sql/pglite')
const db = new PGlite()
await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS; CREATE SCHEMA auth;
CREATE TABLE auth.users(id uuid PRIMARY KEY);
CREATE TABLE public.schools(id uuid PRIMARY KEY);
CREATE TABLE public.invoices(id uuid PRIMARY KEY, status text);
GRANT ALL ON public.invoices TO anon, authenticated, service_role;
INSERT INTO auth.users VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
INSERT INTO schools VALUES ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
INSERT INTO invoices VALUES ('cccccccc-cccc-4ccc-8ccc-cccccccccccc','sent');`)
const sql = await readFile(new URL('../../../supabase/migrations/20261008_school_payments.sql', import.meta.url), 'utf8')
await db.exec(sql)
await db.exec(sql)
await test('new payment migration is repeatable and client roles cannot read or mutate linkage, nonce or checkout', async () => {
  for (const role of ['anon', 'authenticated']) {
    await db.exec(`SET ROLE ${role}`)
    for (const table of ['school_payment_accounts','stripe_connect_states','invoice_checkouts']) {
      await assert.rejects(db.query(`SELECT * FROM ${table}`), /permission denied/)
      await assert.rejects(db.query(`DELETE FROM ${table}`), /permission denied/)
      await assert.rejects(db.query(`TRUNCATE ${table}`), /permission denied/)
    }
    await assert.rejects(db.query("UPDATE invoices SET status='paid'"), /permission denied/)
    await assert.rejects(db.query('DELETE FROM invoices'), /permission denied/)
    await db.exec('RESET ROLE')
  }
})
await test('backend can store payment linkage and one account cannot be assigned to two schools', async () => {
  await db.exec("SET ROLE service_role; INSERT INTO school_payment_accounts(school_id,stripe_account_id,livemode) VALUES ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','acct_school',false)")
  assert.equal((await db.query('SELECT * FROM school_payment_accounts')).rows.length,1)
  await db.exec('RESET ROLE')
  await db.exec("INSERT INTO schools VALUES ('dddddddd-dddd-4ddd-8ddd-dddddddddddd')")
  await assert.rejects(db.query("INSERT INTO school_payment_accounts(school_id,stripe_account_id,livemode) VALUES ('dddddddd-dddd-4ddd-8ddd-dddddddddddd','acct_school',false)"), /duplicate key/)
})
await db.close()
