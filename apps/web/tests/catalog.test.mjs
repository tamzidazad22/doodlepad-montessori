import { test } from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { loadTypescript } from './helpers/load-typescript.mjs'
const root = process.cwd()
const curriculum = loadTypescript(path.join(root, 'src/lib/curriculum.ts'))
const catalog = loadTypescript(path.join(root, 'src/lib/curriculum-catalog.ts'), {
  './curriculum': curriculum,
})
const row = {
  id: 123,
  grade: '4',
  name: 'Science',
  jurisdiction_code: 'CA-ON',
  jurisdiction_name: 'Ontario',
  learning_blocks: [
    { title: 'Seeds', description: 'Describe germination.' },
    { title: 'Habitats', description: 'Explore local habitats.' },
  ],
  standards_url: 'https://example.org/science',
}
await test('catalogue counts are blocks, not prepared lessons; all topics remain available', () => {
  const b = catalog.makeCatalogBundle(row, [{ id: 9, intro_body: 'Seeds need water.' }, undefined])
  assert.equal(b.plan.units.length, 2)
  assert.equal(b.activities.length, 2)
  assert.match(b.activities[0].instructions, /Seeds need water/)
  assert.match(b.activities[1].instructions, /Add your teaching instructions/)
  assert.deepEqual(b.provenance.lesson_ids, [9, null])
})
await test('reused lesson text excludes answer keys, prompts and private media', () => {
  const s = catalog.lessonText(
    {
      intro_body: 'Read this',
      sections: [
        { kind: 'prose', label: 'Learn', body: 'Lesson body' },
        {
          kind: 'questions',
          label: 'Practice',
          items: [
            {
              prompt: 'What grows?',
              options: ['Seed', 'Rock'],
              answer: 'SECRET ANSWER',
              explanation: 'PRIVATE EXPLANATION',
            },
          ],
        },
        {
          kind: 'figure',
          image_prompt: 'IMAGE PROMPT',
          gcs_uri: 'gs://PRIVATE',
        },
      ],
    },
    row.learning_blocks[0],
  )
  assert.match(s, /What grows/)
  assert.match(s, /• Seed/)
  assert.doesNotMatch(s, /SECRET|PRIVATE|IMAGE PROMPT|gs:\/\//)
})
await test('country lesson sharing keeps all UK jurisdictions separate', () => {
  assert.equal(catalog.shareKey('CA-ON'), 'CA')
  assert.equal(catalog.shareKey('US-CA'), 'US')
  assert.equal(catalog.shareKey('GB-SCT'), 'GB-SCT')
  assert.notEqual(catalog.shareKey('GB-SCT'), catalog.shareKey('GB-ENG'))
})
await test('invalid source selections and unsafe reference links rejected or omitted', () => {
  assert.throws(() => catalog.catalogSelection({ jurisdiction: 'CA-ON', grade: '13' }))
  assert.throws(() => catalog.catalogSelection({ jurisdiction: "CA-ON' OR true", grade: '4' }))
  const b = catalog.makeCatalogBundle({ ...row, standards_url: 'javascript:alert(1)' }, [])
  assert.equal(b.plan.source_url, '')
})
await test('custom subjects allow bulk topics and enforce safe editable draft bounds', () => {
  const draft = {
    name: 'Local ecology',
    title: 'Local ecology',
    overview: '',
    goals: [],
    units: Array.from({ length: 30 }, (_, i) => ({
      title: `Topic ${i}`,
      goals: [],
      instructions: 'Explore the local ecosystem.',
    })),
  }
  assert.equal(catalog.customBundle(draft, 'custom:x').activities.length, 30)
  assert.throws(() =>
    catalog.customBundle(
      {
        ...draft,
        units: [{ title: 'Missing content', goals: [], instructions: '' }],
      },
      'custom:x',
    ),
  )
  assert.throws(() => catalog.customBundle({ ...draft, name: 'x'.repeat(101) }, 'custom:x'))
})
await test('long prepared content is preserved without silent truncation', () => {
  const body = 'a'.repeat(50000)
  assert.equal(catalog.lessonText({ intro_body: body }, row.learning_blocks[0]), body)
  assert.throws(
    () => catalog.lessonText({ intro_body: 'a'.repeat(100001) }, row.learning_blocks[0]),
    /content review/,
  )
})
await test('saving curriculum assigns its plans to the chosen class by subject', () => {
  const existing = [
    {
      plan_id: 'old-science',
      approach: 'individual',
      overrides: [{ student_id: 'learner' }],
      snapshot: { subject_id: 'science' },
    },
    {
      plan_id: 'math',
      approach: 'combination',
      overrides: [],
      snapshot: { subject_id: 'math' },
    },
  ]
  const merged = catalog.mergeClassAssignments(existing, [
    { id: 'new-science', subject_id: 'science' },
    { id: 'art', subject_id: 'art' },
  ])
  assert.deepEqual(merged, [
    { plan_id: 'math', approach: 'combination', overrides: [] },
    { plan_id: 'new-science', approach: 'together', overrides: [] },
    { plan_id: 'art', approach: 'together', overrides: [] },
  ])
})
