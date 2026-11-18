import { test } from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { loadTypescript, fakeDatabase } from './helpers/load-typescript.mjs'

const load = (file, deps = {}) => loadTypescript(path.join(process.cwd(), file), deps)
const familyImport = load('src/lib/family-import.ts', {
  '@/lib/families': { cleanEmail: (e) => (typeof e === 'string' ? e.trim().toLowerCase() : '') },
})

test('parseCsvRows handles unquoted, quoted and escaped comma strings', () => {
  const csv = `Name,Email,Notes\n"Smith, John",john@example.com,"Peanut, tree nut"\n"Jane ""Doc"" Doe",jane@example.com,None`
  const rows = familyImport.parseCsvRows(csv)
  assert.equal(rows.length, 3)
  assert.deepEqual(rows[0], ['Name', 'Email', 'Notes'])
  assert.deepEqual(rows[1], ['Smith, John', 'john@example.com', 'Peanut, tree nut'])
  assert.deepEqual(rows[2], ['Jane "Doc" Doe', 'jane@example.com', 'None'])
})

test('parseFamilyRosterCsv auto-merges siblings sharing the same parent email', () => {
  const csv = `Parent Name,Parent Email,Student First Name,Student Last Name,Grade Level,Date of Birth
Sarah Connor,sarah@example.com,John,Connor,Grade 5,2014-02-10
Sarah Connor,sarah@example.com,Maya,Connor,Grade 2,2017-05-15
Marcus Wright,marcus@example.com,Kyle,Wright,Grade 1,2018-09-01`

  const result = familyImport.parseFamilyRosterCsv(csv)
  assert.equal(result.errors.length, 0)
  assert.equal(result.totalRows, 3)
  assert.equal(result.families.length, 2)

  // First family has 2 siblings
  const sarah = result.families.find((f) => f.parent_email === 'sarah@example.com')
  assert.ok(sarah)
  assert.equal(sarah.children.length, 2)
  assert.equal(sarah.children[0].first_name, 'John')
  assert.equal(sarah.children[1].first_name, 'Maya')

  // Second family has 1 child
  const marcus = result.families.find((f) => f.parent_email === 'marcus@example.com')
  assert.ok(marcus)
  assert.equal(marcus.children.length, 1)
  assert.equal(marcus.children[0].first_name, 'Kyle')
})

test('parseFamilyRosterCsv flags missing email and missing child names', () => {
  const csv = `Parent Name,Parent Email,Student First Name
John Smith,not-an-email,Leo
Jane Doe,jane@example.com,`

  const result = familyImport.parseFamilyRosterCsv(csv)
  assert.equal(result.errors.length, 2)
  assert.equal(result.families.length, 0)
  assert.equal(result.previewRows[0].status, 'invalid')
  assert.equal(result.previewRows[1].status, 'invalid')
})

test('generateSampleFamilyRosterCsv produces valid parsable sample CSV', () => {
  const sample = familyImport.generateSampleFamilyRosterCsv()
  assert.ok(sample.includes('Parent Email'))
  assert.ok(sample.includes('Student First Name'))
  const parsed = familyImport.parseFamilyRosterCsv(sample)
  assert.equal(parsed.errors.length, 0)
  assert.ok(parsed.families.length >= 2)
})

test('blank roster template contains headers without sample student records', () => {
  const template = familyImport.generateSampleFamilyRosterCsv(false)
  const rows = familyImport.parseCsvRows(template)
  assert.equal(rows.length, 1)
  assert.ok(rows[0].includes('Parent Email'))
  assert.ok(rows[0].includes('Student First Name'))
  const parsed = familyImport.parseFamilyRosterCsv(template)
  assert.equal(parsed.families.length, 0)
  assert.equal(parsed.previewRows.length, 0)
})
