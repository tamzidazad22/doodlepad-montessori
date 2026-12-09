import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const sql = readFileSync(file('../../supabase/migrations/20261206_weekly_themes.sql'), 'utf8').replace(/\r\n/g, '\n')
const fn = sql.slice(sql.indexOf('CREATE OR REPLACE FUNCTION public.save_weekly_theme'))

test('table has the expected columns and school/class keys', () => {
  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.weekly_themes \(/)
  assert.match(sql, /school_id uuid NOT NULL REFERENCES public\.schools\(id\)/)
  assert.match(sql, /class_id uuid, -- NULL = school-wide/)
  assert.match(sql, /FOREIGN KEY\(school_id,class_id\) REFERENCES public\.school_classes\(school_id,id\)/)
  assert.match(sql, /week_start date NOT NULL CHECK\(extract\(isodow FROM week_start\)=1\)/)
  assert.match(sql, /created_by uuid REFERENCES auth\.users\(id\)/)
  assert.match(sql, /created_at timestamptz NOT NULL DEFAULT now\(\)/)
  assert.match(sql, /updated_at timestamptz NOT NULL DEFAULT now\(\)/)
  assert.match(sql, /version integer NOT NULL DEFAULT 1/)
})

test('CHECK constraints mirror the app rules', () => {
  assert.match(sql, /question text NOT NULL CHECK\(char_length\(btrim\(question\)\) BETWEEN 1 AND 200\)/)
  assert.match(sql, /summary text NOT NULL DEFAULT '' CHECK\(char_length\(summary\)<=1500\)/)
  assert.match(sql, /subject_focus jsonb NOT NULL DEFAULT '\[\]' CHECK\(jsonb_typeof\(subject_focus\)='array'/)
  assert.match(sql, /jsonb_array_length\(subject_focus\)<=8/)
})

test('one theme per school, class-or-school-wide and week; school/week index', () => {
  assert.match(sql, /CREATE UNIQUE INDEX IF NOT EXISTS weekly_themes_one_per_week[\s\S]*school_id,coalesce\(class_id,'00000000-0000-0000-0000-000000000000'::uuid\),week_start/)
  assert.match(sql, /CREATE INDEX IF NOT EXISTS weekly_themes_school_week ON public\.weekly_themes\(school_id,week_start\)/)
})

test('RLS on, no policies, anon/authenticated revoked, service_role granted', () => {
  assert.match(sql, /ALTER TABLE public\.weekly_themes ENABLE ROW LEVEL SECURITY/)
  assert.match(sql, /REVOKE ALL ON public\.weekly_themes FROM anon, authenticated/)
  assert.match(sql, /GRANT ALL ON public\.weekly_themes TO service_role/)
  assert.doesNotMatch(sql, /GRANT[^;]*TO[^;]*\b(anon|authenticated)\b/)
  assert.doesNotMatch(sql, /CREATE POLICY/)
})

test('save_weekly_theme is SECURITY DEFINER with a fixed search_path and service_role only', () => {
  assert.match(fn, /save_weekly_theme\(p_actor uuid,p_school uuid,p_data jsonb,p_version integer\)/)
  assert.match(fn, /SECURITY DEFINER SET search_path=''/)
  assert.match(fn, /REVOKE ALL ON FUNCTION public\.save_weekly_theme\(uuid,uuid,jsonb,integer\) FROM PUBLIC,anon,authenticated/)
  assert.match(fn, /GRANT EXECUTE ON FUNCTION public\.save_weekly_theme\(uuid,uuid,jsonb,integer\) TO service_role/)
  assert.doesNotMatch(fn, /GRANT[^;]*TO[^;]*\b(anon|authenticated)\b/)
})

test('function checks ownership, archive state and who may write', () => {
  assert.match(fn, /school_id=p_school/)
  assert.match(fn, /cl\.archived/)
  assert.match(fn, /can_facilitate_learning\(p_actor,cl\.id\)/)
  assert.match(fn, /operator_id=p_actor/)
  assert.match(fn, /school_operators WHERE school_id=p_school AND user_id=p_actor AND status='active'/)
  assert.match(fn, /Only school leaders can set the school-wide theme' USING ERRCODE='42501'/)
})

test('function does an advisory-locked upsert with the optimistic version check', () => {
  assert.match(fn, /pg_advisory_xact_lock/)
  assert.match(fn, /class_id IS NOT DISTINCT FROM class_ref FOR UPDATE/)
  assert.match(fn, /prior\.version<>p_version[\s\S]*ERRCODE='PT409'/)
  assert.match(fn, /p_version<>0 THEN RAISE EXCEPTION[^;]*ERRCODE='PT409'/)
  assert.match(fn, /version=version\+1/)
})

test('function validates lengths and subject focus shape', () => {
  assert.match(fn, /char_length\(q\) NOT BETWEEN 1 AND 200/)
  assert.match(fn, /char_length\(summ\)>1500/)
  assert.match(fn, /jsonb_array_length\(focus\)>8/)
  assert.match(fn, /char_length\(subj\) NOT BETWEEN 1 AND 60/)
  assert.match(fn, /char_length\(foc\)>300/)
  assert.match(fn, /lower\(subj\)=ANY\(seen\)/)
  assert.match(fn, /isodow FROM wk\)<>1/)
  assert.match(fn, /ERRCODE='23514'/)
})

test('migration is one transaction and additive', () => {
  assert.match(sql, /^-- WT-1/)
  assert.match(sql, /\nBEGIN;\n/)
  assert.match(sql, /COMMIT;\n$/)
  assert.doesNotMatch(sql, /DROP TABLE|ALTER TABLE public\.(?!weekly_themes)/i)
})

// ---- WT-3 simple weekly theme migration (not applied by the commit) ----------------------------
const sql3 = readFileSync(file('../../supabase/migrations/20261216_weekly_theme_simple.sql'), 'utf8').replace(/\r\n/g, '\n')
const fn3 = sql3.slice(sql3.indexOf('CREATE OR REPLACE FUNCTION public.save_weekly_theme'))

test('simple theme migration adds the new columns with safe defaults', () => {
  assert.match(sql3, /ADD COLUMN IF NOT EXISTS description_html text NOT NULL DEFAULT '' CHECK\(char_length\(description_html\)<=20000\)/)
  assert.match(sql3, /ADD COLUMN IF NOT EXISTS thumbnail_path text;/)
  assert.match(sql3, /ADD COLUMN IF NOT EXISTS attachments jsonb NOT NULL DEFAULT '\[\]' CHECK\(jsonb_typeof\(attachments\)='array' AND jsonb_array_length\(attachments\)<=10\)/)
  assert.match(sql3, /\nBEGIN;\n/)
  assert.match(sql3, /COMMIT;\n$/)
  assert.doesNotMatch(sql3, /DROP TABLE|DROP COLUMN/i)
})

test('simple theme RPC keeps security, grants and PT409 and saves the new fields', () => {
  assert.match(fn3, /SECURITY DEFINER SET search_path=''/)
  assert.match(fn3, /REVOKE ALL ON FUNCTION public\.save_weekly_theme\(uuid,uuid,jsonb,integer\) FROM PUBLIC,anon,authenticated/)
  assert.match(fn3, /GRANT EXECUTE ON FUNCTION public\.save_weekly_theme\(uuid,uuid,jsonb,integer\) TO service_role/)
  assert.match(fn3, /prior\.version<>p_version THEN RAISE EXCEPTION[^;]*ERRCODE='PT409'/)
  assert.match(fn3, /p_version<>0 THEN RAISE EXCEPTION[^;]*ERRCODE='PT409'/)
  assert.doesNotMatch(sql3, /ERRCODE='40001'/)
  assert.match(fn3, /description_html=descr,thumbnail_path=thumb,attachments=files/)
  assert.match(fn3, /thumb NOT LIKE 'weekly-themes\/'\|\|p_school::text\|\|'\/%'/) // files must live in this school's folder
  assert.match(fn3, /class_id IS NOT DISTINCT FROM class_ref FOR UPDATE/)
})

test('simple theme RPC makes only the question required and allows empty subject focus', () => {
  assert.match(fn3, /char_length\(q\) NOT BETWEEN 1 AND 200/)
  assert.match(fn3, /foc := btrim\(coalesce\(item->>'focus',''\)\)/)
  assert.doesNotMatch(fn3, /jsonb_typeof\(item->'focus'\)<>'string'/)
  assert.match(fn3, /char_length\(descr\)>20000/)
  assert.match(fn3, /jsonb_array_length\(files\)>10/)
})
