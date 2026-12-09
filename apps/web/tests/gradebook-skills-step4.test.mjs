import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const read = (p) => fs.readFileSync(file(p), 'utf8').replace(/\r\n/g, '\n')

test('GradebookClient: exports ManageSkillsPanel with subject filtering and badges', () => {
  const src = read('src/app/(dashboard)/gradebook/GradebookClient.tsx')
  assert.match(src, /export function ManageSkillsPanel/)
  assert.match(src, /Filter by subject/)
  assert.match(src, /All Subjects/)
  assert.match(src, /Weekly Theme \/ Goal/)
  assert.match(src, /Custom/)
})

test('GradebookClient: has Manage skills button and integrates ManageSkillsPanel', () => {
  const src = read('src/app/(dashboard)/gradebook/GradebookClient.tsx')
  assert.match(src, /Manage skills/)
  assert.match(src, /setManagingSkills\(true\)/)
  assert.match(src, /<ManageSkillsPanel/)
})

test('GradebookClient: rubric table headers render Subject and Source badges', () => {
  const src = read('src/app/(dashboard)/gradebook/GradebookClient.tsx')
  // Check subject badge on skill item
  assert.match(src, /skill\.subject\?\.trim\(\)\s*\|\|\s*'General'/)
  // Check source badge on skill item
  assert.match(src, /skill\.source === 'goal'\s*\?\s*'Weekly Theme \/ Goal'\s*:\s*'Custom'/)
})
