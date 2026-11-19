import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import ts from 'typescript'

const asModule = (source) =>
  'data:text/javascript;base64,' +
  Buffer.from(
    ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.ESNext,
        target: ts.ScriptTarget.ES2022,
      },
    }).outputText,
  ).toString('base64')

const curriculum = asModule(
  readFileSync(new URL('../src/lib/curriculum.ts', import.meta.url), 'utf8'),
)

const { validateClass } = await import(
  asModule(
    readFileSync(new URL('../src/lib/classes.ts', import.meta.url), 'utf8').replace(
      "'./curriculum'",
      JSON.stringify(curriculum),
    ),
  ),
)

const { validateSession } = await import(
  asModule(
    readFileSync(new URL('../src/lib/learning-workflow.ts', import.meta.url), 'utf8').replace(
      "'./curriculum'",
      JSON.stringify(curriculum),
    ),
  ),
)

const student = '77777777-7777-4777-8777-777777777777'
const teacher = '99999999-9999-4999-8999-999999999999'
const classId = '11111111-1111-4111-8111-111111111111'
const planId = '55555555-5555-4555-8555-555555555555'

test('Canvas Decoupling: can create a class with zero curriculum assignments', () => {
  const decoupledClass = validateClass({
    name: 'Art & Robotics Pod',
    grouping: 'mixed_age',
    grade_notes: 'Multi-Age Studio',
    archived: false,
    student_ids: [student],
    guide_ids: [teacher],
    assignments: [], // Completely decoupled from Doodlepad curriculum
    custom_subjects: [
      { id: 'subj-1', name: 'Ceramics & Sculpture', color: '#f59e0b' },
      { id: 'subj-2', name: 'Drone Programming' },
    ],
    materials: [],
  })

  assert.equal(decoupledClass.name, 'Art & Robotics Pod')
  assert.equal(decoupledClass.assignments.length, 0)
  assert.equal(decoupledClass.custom_subjects?.length, 2)
  assert.equal(decoupledClass.custom_subjects[0].name, 'Ceramics & Sculpture')
})

test('Canvas Decoupling: validates all Canvas LMS material types', () => {
  const classWithMaterials = validateClass({
    name: 'Literature & Philosophy',
    grouping: 'same_age',
    grade_notes: 'High School',
    archived: false,
    student_ids: [student],
    guide_ids: [teacher],
    assignments: [],
    materials: [
      {
        id: 'mat-doc-1',
        type: 'document',
        title: 'Syllabus & Course Expectations.pdf',
        fileName: 'syllabus.pdf',
        fileSize: 1048576,
        mimeType: 'application/pdf',
        url: 'https://storage.example.com/syllabus.pdf',
      },
      {
        id: 'mat-text-1',
        type: 'text',
        title: 'Week 1 Reading Prompts',
        content: 'Please read chapters 1 through 3 before Monday discussion.',
      },
      {
        id: 'mat-media-1',
        type: 'media',
        title: 'Documentary Video on The Odyssey',
        url: 'https://youtube.com/watch?v=123456',
      },
      {
        id: 'mat-topic-1',
        type: 'curriculum_topic',
        title: 'Socratic Dialogue Fundamentals',
        planId: planId,
        unitTitle: 'Unit 1: The Apology and Euthyphro',
      },
    ],
  })

  assert.equal(classWithMaterials.materials?.length, 4)
  assert.equal(classWithMaterials.materials[0].type, 'document')
  assert.equal(classWithMaterials.materials[1].type, 'text')
  assert.equal(classWithMaterials.materials[2].type, 'media')
  assert.equal(classWithMaterials.materials[3].type, 'curriculum_topic')
})

test('Canvas Decoupling: rejects invalid material type', () => {
  assert.throws(
    () =>
      validateClass({
        name: 'Invalid Class',
        grouping: 'same_age',
        grade_notes: 'Grade 5',
        archived: false,
        student_ids: [student],
        guide_ids: [teacher],
        assignments: [],
        materials: [
          {
            id: 'mat-invalid',
            type: 'spreadsheet', // Not allowed
            title: 'Grades',
          },
        ],
      }),
    /Material type must be document, text, media, or curriculum_topic/,
  )
})

test('Canvas Decoupling: validates session with standalone custom topic when class has no curriculum', () => {
  const session = validateSession({
    class_id: classId,
    activity_id: null,
    title: 'Outdoor Botany Field Observation',
    custom_topic: 'Outdoor Botany Field Observation',
    materials: 'Bring sketchbooks, magnifying glasses, and field journals.',
    starts_at: '2026-11-20T10:00:00.000Z',
    ends_at: '2026-11-20T11:00:00.000Z',
    timezone: 'America/New_York',
    status: 'planned',
    student_ids: [student],
    guide_ids: [teacher],
  })

  assert.equal(session.class_id, classId)
  assert.equal(session.activity_id, null)
  assert.equal(session.title, 'Outdoor Botany Field Observation')
})

test('Canvas Decoupling: verifies database migration file exists with class_materials schema', () => {
  const migrationPath = new URL('../supabase/migrations/20261128_class_materials.sql', import.meta.url)
  assert.ok(existsSync(migrationPath), 'Migration 20261128_class_materials.sql must exist')

  const migrationSql = readFileSync(migrationPath, 'utf8')
  assert.ok(migrationSql.includes('CREATE TABLE IF NOT EXISTS public.class_materials'), 'Must create class_materials table')
  assert.ok(migrationSql.includes('document'), 'Must include document type')
  assert.ok(migrationSql.includes('text'), 'Must include text type')
  assert.ok(migrationSql.includes('media'), 'Must include media type')
  assert.ok(migrationSql.includes('curriculum_topic'), 'Must include curriculum_topic type')
  assert.ok(migrationSql.includes('save_learning_session'), 'Must update save_learning_session function')
})

test('Canvas Decoupling: verifies class materials API route handlers exist', () => {
  const routePath = new URL('../src/app/api/classes/[id]/materials/route.ts', import.meta.url)
  const aliasRoutePath = new URL('../src/app/api/classes/materials/route.ts', import.meta.url)

  assert.ok(existsSync(routePath), 'Route /api/classes/[id]/materials/route.ts must exist')
  assert.ok(existsSync(aliasRoutePath), 'Route /api/classes/materials/route.ts must exist')

  const routeContent = readFileSync(routePath, 'utf8')
  assert.ok(routeContent.includes('export async function GET'), 'Must export GET handler')
  assert.ok(routeContent.includes('export async function POST'), 'Must export POST handler')
  assert.ok(routeContent.includes('export async function DELETE'), 'Must export DELETE handler')
})

test('Code Standards: zero AI sparkles or wands in class workspace and decoupled dialogs', () => {
  const workspaceContent = readFileSync(
    new URL('../src/app/(dashboard)/classes/ClassWorkspace.tsx', import.meta.url),
    'utf8',
  )
  const dialogContent = readFileSync(
    new URL('../src/app/(dashboard)/classes/ManageSubjectsDialog.tsx', import.meta.url),
    'utf8',
  )
  const learningWorkspaceContent = readFileSync(
    new URL('../src/components/LearningWorkspace.tsx', import.meta.url),
    'utf8',
  )

  // Anti-slop checks
  assert.ok(!workspaceContent.includes('✨'), 'No sparkle emoji in ClassWorkspace')
  assert.ok(!workspaceContent.includes('Sparkles'), 'No Sparkles icon in ClassWorkspace')
  assert.ok(!workspaceContent.includes('Wand'), 'No Wand icon in ClassWorkspace')

  assert.ok(!dialogContent.includes('✨'), 'No sparkle emoji in ManageSubjectsDialog')
  assert.ok(!dialogContent.includes('Sparkles'), 'No Sparkles icon in ManageSubjectsDialog')
  assert.ok(!dialogContent.includes('Wand'), 'No Wand icon in ManageSubjectsDialog')

  assert.ok(!learningWorkspaceContent.includes('✨'), 'No sparkle emoji in LearningWorkspace')
})

test('Copilot Image Generation: checkImageIntent detects requests and extracts prompts', async () => {
  const { loadTypescript } = await import('./helpers/load-typescript.mjs')
  const { fileURLToPath } = await import('node:url')
  const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
  const { checkImageIntent, isImageRefusal } = loadTypescript(file('src/app/api/ai/copilot/route.ts'), {
    'next/server': { NextResponse: {} },
    '@google/generative-ai': {},
    '@/lib/supabase/server': {},
    '@/lib/supabase/admin': {},
    '@/lib/auth/roles': {},
    '@/lib/school-context': {},
    '@/lib/portal-server': {},
    '@/lib/copilot/tools': {},
    '@/lib/form-templates': {},
  })

  // Test intent detection
  const r1 = checkImageIntent('Create an image of a mango')
  assert.equal(r1.isImage, true)
  assert.equal(r1.prompt, 'a mango')

  const r2 = checkImageIntent('Draw a dinosaur')
  assert.equal(r2.isImage, true)
  assert.equal(r2.prompt, 'a dinosaur')

  const r3 = checkImageIntent('Generate a photo of the solar system')
  assert.equal(r3.isImage, true)
  assert.equal(r3.prompt, 'the solar system')

  const r4 = checkImageIntent('What classes are running today?')
  assert.equal(r4.isImage, false)

  // Test refusal detection
  assert.equal(isImageRefusal('I am not able to generate images directly'), true)
  assert.equal(isImageRefusal('I cannot create images as an AI text model'), true)
  assert.equal(isImageRefusal('As an AI, I cannot draw pictures'), true)
  assert.equal(isImageRefusal('Here is a great lesson plan on geometry'), false)
})
