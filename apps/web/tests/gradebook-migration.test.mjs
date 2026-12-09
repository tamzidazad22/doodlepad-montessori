import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const sql = readFileSync(file('../../supabase/migrations/20261203_gradebook_skills.sql'), 'utf8').replace(/\r\n/g, '\n')
const fn = sql.slice(sql.indexOf('CREATE OR REPLACE FUNCTION public.save_gradebook_score'))

test('both gradebook tables are created with school_id', () => {
  for (const t of ['gradebook_skills', 'gradebook_scores'])
    assert.match(sql, new RegExp(`CREATE TABLE IF NOT EXISTS public\\.${t} \\(`))
  assert.equal((sql.match(/school_id uuid NOT NULL REFERENCES public\.schools\(id\)/g) || []).length, 2)
})

test('RLS is enabled and anon/authenticated are revoked, service_role granted', () => {
  assert.match(sql, /ARRAY\['gradebook_skills','gradebook_scores'\]/)
  assert.match(sql, /ENABLE ROW LEVEL SECURITY/)
  assert.match(sql, /REVOKE ALL ON public\.%I FROM anon, authenticated/)
  assert.match(sql, /GRANT ALL ON public\.%I TO service_role/)
  assert.doesNotMatch(sql, /GRANT[^;]*TO[^;]*\b(anon|authenticated)\b/)
  assert.doesNotMatch(sql, /CREATE POLICY/)
})

test('score constraints: level 0..4, attempt >= 1, unique per student/skill/attempt', () => {
  assert.match(sql, /level smallint NOT NULL CHECK\(level BETWEEN 0 AND 4\)/)
  assert.match(sql, /attempt smallint NOT NULL CHECK\(attempt>=1\)/)
  assert.match(sql, /UNIQUE\(student_id,skill_id,attempt\)/)
  assert.match(sql, /char_length\(note\)<=2000/)
  assert.match(sql, /jsonb_typeof\(evidence\)='array'/)
  assert.match(sql, /version integer NOT NULL DEFAULT 1/)
})

test('skill names are unique per school and class among non-archived, case-insensitively', () => {
  assert.match(sql, /CREATE UNIQUE INDEX IF NOT EXISTS gradebook_skills_name_unique[\s\S]*lower\(btrim\(name\)\)[\s\S]*WHERE NOT archived/)
  assert.match(sql, /source IN \('goal','custom'\)/)
})

test('required indexes exist', () => {
  assert.match(sql, /gradebook_scores\(school_id,class_id\)/)
  assert.match(sql, /gradebook_scores\(student_id,skill_id\)/)
  assert.match(sql, /gradebook_scores\(skill_id\)/)
  assert.match(sql, /gradebook_skills\(school_id,class_id\)/)
})

test('save_gradebook_score is SECURITY DEFINER with a fixed search_path', () => {
  assert.match(fn, /SECURITY DEFINER SET search_path=''/)
  assert.match(fn, /save_gradebook_score\(p_actor uuid,p_school uuid,p_student uuid,p_skill uuid,p_data jsonb,p_version integer\)/)
  assert.match(fn, /can_facilitate_learning\(p_actor,cl\.id\)/)
  assert.match(fn, /p_student=ANY\(cl\.student_ids\)/)
  assert.match(fn, /Attempts must be recorded in order/)
  assert.match(fn, /pg_advisory_xact_lock/)
})

test('function is revoked from public roles and granted to service_role only', () => {
  const sig = 'public.save_gradebook_score(uuid,uuid,uuid,uuid,jsonb,integer)'
  assert.ok(sql.includes(`REVOKE ALL ON FUNCTION ${sig} FROM PUBLIC,anon,authenticated;`))
  assert.ok(sql.includes(`GRANT EXECUTE ON FUNCTION ${sig} TO service_role;`))
})

test('migration is additive and leaves existing tables and legacy grades alone', () => {
  assert.doesNotMatch(sql, /DROP\s+TABLE/i)
  assert.doesNotMatch(sql, /ALTER TABLE public\.(learning_records|assignments|grades)/i)
})

test('stale-version conflicts use PT409, not the gateway-hanging 40001', () => {
  assert.match(fn, /prior\.version<>p_version THEN RAISE EXCEPTION[^;]*ERRCODE='PT409'/)
  assert.match(fn, /p_version<>0 THEN RAISE EXCEPTION[^;]*ERRCODE='PT409'/)
  assert.doesNotMatch(sql, /ERRCODE\s*=\s*'40001'/)
})
