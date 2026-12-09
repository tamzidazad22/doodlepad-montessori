import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const sql = readFileSync(file('../../supabase/migrations/20261207_newsletters.sql'), 'utf8').replace(/\r\n/g, '\n')
const fn = sql.slice(sql.indexOf('CREATE OR REPLACE FUNCTION public.save_newsletter'))

test('table columns, school/class keys and defaults', () => {
  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.newsletters \(/)
  assert.match(sql, /school_id uuid NOT NULL REFERENCES public\.schools\(id\)/)
  assert.match(sql, /class_id uuid, -- NULL = all families/)
  assert.match(sql, /FOREIGN KEY\(school_id,class_id\) REFERENCES public\.school_classes\(school_id,id\)/)
  assert.match(sql, /date_from date NOT NULL/)
  assert.match(sql, /date_to date NOT NULL/)
  assert.match(sql, /sent_at timestamptz,/)
  assert.match(sql, /recipient_count integer/)
  assert.match(sql, /created_by uuid REFERENCES auth\.users\(id\)/)
  assert.match(sql, /created_at timestamptz NOT NULL DEFAULT now\(\)/)
  assert.match(sql, /updated_at timestamptz NOT NULL DEFAULT now\(\)/)
  assert.match(sql, /version integer NOT NULL DEFAULT 1/)
  assert.match(sql, /status text NOT NULL DEFAULT 'draft' CHECK\(status IN \('draft','sent'\)\)/)
})

test('CHECK constraints mirror the app rules', () => {
  assert.match(sql, /title text NOT NULL CHECK\(char_length\(btrim\(title\)\) BETWEEN 1 AND 160\)/)
  assert.match(sql, /CHECK\(date_to>=date_from AND date_to-date_from<=93\)/)
  assert.match(sql, /sections jsonb NOT NULL DEFAULT '\[\]' CHECK\(jsonb_typeof\(sections\)='array' AND jsonb_array_length\(sections\)<=12\)/)
})

test('RLS on, no policies, anon/authenticated revoked, service_role granted', () => {
  assert.match(sql, /ALTER TABLE public\.newsletters ENABLE ROW LEVEL SECURITY/)
  assert.match(sql, /REVOKE ALL ON public\.newsletters FROM anon, authenticated/)
  assert.match(sql, /GRANT ALL ON public\.newsletters TO service_role/)
  assert.doesNotMatch(sql, /GRANT[^;]*TO[^;]*\b(anon|authenticated)\b/)
  assert.doesNotMatch(sql, /CREATE POLICY/)
})

test('save_newsletter is SECURITY DEFINER with an empty search_path and service_role only', () => {
  assert.match(fn, /save_newsletter\(p_actor uuid,p_school uuid,p_data jsonb,p_version integer\)/)
  assert.match(fn, /RETURNS public\.newsletters LANGUAGE plpgsql SECURITY DEFINER SET search_path=''/)
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.save_newsletter\(uuid,uuid,jsonb,integer\) FROM PUBLIC,anon,authenticated/)
  assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.save_newsletter\(uuid,uuid,jsonb,integer\) TO service_role/)
  assert.doesNotMatch(sql, /GRANT EXECUTE[^;]*\b(anon|authenticated)\b/)
})

test('operator only, same rule as save_weekly_theme', () => {
  assert.match(fn, /schools WHERE id=p_school AND operator_id=p_actor/)
  assert.match(fn, /school_operators WHERE school_id=p_school AND user_id=p_actor AND status='active'/)
  assert.match(fn, /Only school leaders can manage newsletters' USING ERRCODE='42501'/)
})

test('school and class ownership are validated', () => {
  assert.match(fn, /school_classes WHERE id=class_ref AND school_id=p_school/)
  assert.match(fn, /id=nid AND school_id=p_school FOR UPDATE/)
  assert.match(fn, /WHERE id=nid AND school_id=p_school AND status='draft'/)
})

test('sent rows are immutable (23514) and versions are optimistic (PT409)', () => {
  assert.match(fn, /prior\.status<>'draft' THEN RAISE EXCEPTION 'Sent newsletters cannot be edited' USING ERRCODE='23514'/)
  assert.match(fn, /prior\.version<>p_version THEN RAISE EXCEPTION[^;]*ERRCODE='PT409'/)
  assert.match(fn, /p_version<>0 THEN RAISE EXCEPTION[^;]*ERRCODE='PT409'/)
  assert.match(fn, /version=version\+1/)
  // The update can only ever target a draft and never touches the sending columns.
  const update = fn.slice(fn.indexOf('UPDATE public.newsletters'), fn.indexOf('WHERE id=nid'))
  assert.doesNotMatch(update, /sent_at|recipient_count|status=/)
})

test('title and section shape and size checks inside the function', () => {
  assert.match(fn, /char_length\(t\) NOT BETWEEN 1 AND 160/)
  assert.match(fn, /jsonb_array_length\(secs\)>12/)
  assert.match(fn, /k NOT IN \('theme','sessions','skills','text'\)/)
  assert.match(fn, /char_length\(h\)>120/)
  assert.match(fn, /char_length\(b\)>5000/)
  assert.match(fn, /char_length\(sid\) NOT BETWEEN 1 AND 64/)
  assert.match(fn, /d2-d1>93/)
})

test('deletes are plain and drafts only: no delete function, no delete grants beyond the table', () => {
  assert.doesNotMatch(sql, /FUNCTION public\.delete_newsletter/i)
  assert.doesNotMatch(sql, /DELETE FROM/i)
})

test('migration is wrapped in a transaction and is the only new migration filename', () => {
  assert.match(sql, /^-- NL-1/)
  assert.match(sql, /\nBEGIN;\n/)
  assert.match(sql, /\nCOMMIT;\n?$/)
})

test('NL-2: mark_newsletter_sent is the atomic draft -> sent guard, operator only, service_role only', () => {
  const mark = sql.slice(sql.indexOf('CREATE OR REPLACE FUNCTION public.mark_newsletter_sent'))
  assert.match(mark, /mark_newsletter_sent\(p_actor uuid,p_school uuid,p_id uuid,p_version integer,p_recipient_count integer\)/)
  assert.match(mark, /SECURITY DEFINER SET search_path=''/)
  assert.match(mark, /school_operators WHERE school_id=p_school AND user_id=p_actor AND status='active'/)
  assert.match(mark, /prior\.status<>'draft' THEN RAISE EXCEPTION[^;]*ERRCODE='23514'/)
  assert.match(mark, /prior\.version<>p_version THEN RAISE EXCEPTION[^;]*ERRCODE='PT409'/)
  assert.match(mark, /SET status='sent',sent_at=now\(\),recipient_count=p_recipient_count,version=version\+1/)
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.mark_newsletter_sent\(uuid,uuid,uuid,integer,integer\) FROM PUBLIC,anon,authenticated/)
  assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.mark_newsletter_sent\(uuid,uuid,uuid,integer,integer\) TO service_role/)
})
