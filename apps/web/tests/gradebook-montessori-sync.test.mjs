import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript, fakeDatabase } from './helpers/load-typescript.mjs'

const SCHOOL = 'sch-1111-1111-1111'
const OTHER_SCHOOL = 'sch-2222-2222-2222'
const CLASS = 'cls-1111-1111-1111'
const OTHER_CLASS = 'cls-2222-2222-2222'
const ACTOR = 'usr-1111-1111-1111'

const serverPath = fileURLToPath(new URL('../src/lib/gradebook-server.ts', import.meta.url))
const emptyStatePath = fileURLToPath(new URL('../src/lib/gradebook-empty-state.ts', import.meta.url))
const montessoriPath = fileURLToPath(new URL('../src/lib/montessori.ts', import.meta.url))

function makeServer(tables) {
  const db = fakeDatabase(tables)
  const from = db.from.bind(db)
  db.from = (table) => {
    const query = from(table)
    query.or = () => query
    return query
  }
  return loadTypescript(serverPath, {
    '@/lib/supabase/admin': { createAdminClient: () => db },
  })
}

test('syncSkillsFromMontessoriAlbums populates catalog and custom recorded works', async () => {
  const { MONTESSORI_ALBUM_CATALOG } = loadTypescript(montessoriPath)
  const tables = {
    montessori_lesson_records: [
      {
        school_id: SCHOOL,
        area: 'cultural',
        sub_area: 'Creative Arts',
        activity_name: 'Custom Handwork Study',
      },
      {
        school_id: SCHOOL,
        area: 'practical_life',
        sub_area: 'Care of Self',
        activity_name: 'dressing frames: buttoning',
      },
      {
        school_id: OTHER_SCHOOL,
        area: 'language',
        sub_area: 'Reading',
        activity_name: 'Other School Work',
      },
    ],
    gradebook_skills: [
      {
        school_id: SCHOOL,
        class_id: CLASS,
        name: 'Dressing Frames: Buttoning',
        archived: false,
      },
      {
        school_id: SCHOOL,
        class_id: CLASS,
        name: 'Dressing Frames: Snapping',
        archived: true,
      },
      {
        school_id: SCHOOL,
        class_id: OTHER_CLASS,
        name: 'Dressing Frames: Zipping',
        archived: false,
      },
    ],
  }
  const initialSkillCount = tables.gradebook_skills.length
  const server = makeServer(tables)

  const result = await server.syncSkillsFromMontessoriAlbums(SCHOOL, CLASS, ACTOR)
  const uniqueCatalogWorks = new Set(MONTESSORI_ALBUM_CATALOG.map((work) => work.activity_name.toLowerCase())).size

  assert.deepEqual(result, {
    goalsFound: uniqueCatalogWorks + 1,
    archivedSkipped: 1,
    hasPlans: true,
    created: uniqueCatalogWorks - 1,
    alreadyPresent: 1,
    source: 'montessori_albums',
  })
  const inserted = tables.gradebook_skills.slice(initialSkillCount)
  assert.equal(inserted.length, result.created)
  assert.ok(inserted.some((skill) => skill.name === 'Dressing Frames: Zipping'), 'a skill from another class does not block insertion')
  assert.ok(!inserted.some((skill) => skill.name === 'Dressing Frames: Buttoning'), 'an active class skill is not duplicated')
  assert.ok(!inserted.some((skill) => skill.name === 'Dressing Frames: Snapping'), 'an archived class skill is not recreated')

  const custom = inserted.find((skill) => skill.name === 'Custom Handwork Study')
  assert.deepEqual(custom, {
    school_id: SCHOOL,
    class_id: CLASS,
    subject: 'Cultural',
    name: 'Custom Handwork Study',
    description: 'Creative Arts',
    source: 'custom',
    source_goal: 'Montessori Album: Cultural',
    sort_order: initialSkillCount + result.created - 1,
    created_by: ACTOR,
  })
  assert.ok(!inserted.some((skill) => skill.name === 'Other School Work'), 'recorded works stay school scoped')
})

test('syncResultMessage uses Montessori album wording', () => {
  const { syncResultMessage } = loadTypescript(emptyStatePath)

  assert.deepEqual(
    syncResultMessage({ created: 2, goalsFound: 2, source: 'montessori_albums' }),
    { tone: 'success', text: 'Added 2 skills from Montessori albums.' },
  )
  assert.deepEqual(
    syncResultMessage({ created: 0, alreadyPresent: 2, goalsFound: 2, source: 'montessori_albums' }),
    { tone: 'info', text: 'Montessori albums already up to date. All 2 album works are already skills.' },
  )
  assert.deepEqual(
    syncResultMessage({ created: 0, alreadyPresent: 0, goalsFound: 0, source: 'montessori_albums' }),
    { tone: 'info', text: 'Montessori albums already up to date. All 0 album works are already skills.' },
  )
})
