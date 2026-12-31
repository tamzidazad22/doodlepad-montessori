import assert from 'node:assert/strict'
import * as crypto from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { NextRequest, NextResponse } from 'next/server.js'
import ts from 'typescript'
import { loadTypescript } from './helpers/load-typescript.mjs'

const path = (file) => fileURLToPath(new URL(`../${file}`, import.meta.url))
const load = (file, deps = {}) => loadTypescript(path(file), deps)

// ---- shared in-memory DB factory ----
function makeDb(seed = {}) {
  const tables = {}
  for (const [t, rows] of Object.entries(seed)) tables[t] = rows.map((r) => ({ ...r }))

  function from(table) {
    if (!tables[table]) tables[table] = []
    const filters = []
    let isHead = false
    let isSingle = false
    let isOptional = false
    let inserted = null
    let upserted = null
    let isDelete = false

    const q = {
      select(_cols, opts) {
        if (opts?.head) isHead = true
        return q
      },
      eq(k, v) {
        filters.push((r) => r[k] === v)
        return q
      },
      in(k, vs) {
        filters.push((r) => vs.includes(r[k]))
        return q
      },
      gte(k, v) {
        filters.push((r) => r[k] >= v)
        return q
      },
      ilike(k, v) {
        const lit = v.replace(/\\([\\%_])/g, '$1').toLowerCase()
        filters.push((r) => r[k]?.toLowerCase() === lit)
        return q
      },
      order() { return q },
      limit() { return q },
      maybeSingle() { isSingle = true; isOptional = true; return q },
      single() { isSingle = true; return q },
      insert(row) { inserted = row; return q },
      upsert(row, opts) { upserted = { row, opts }; return q },
      delete() { isDelete = true; return q },
      then(resolve) {
        if (upserted) {
          const { row, opts } = upserted
          const keys = opts?.onConflict ? opts.onConflict.split(',').map((s) => s.trim()) : []
          const existing = tables[table].find((r) => keys.length && keys.every((k) => r[k] === row[k]))
          if (existing) Object.assign(existing, row)
          else tables[table].push({ id: crypto.randomUUID(), ...row })
          return Promise.resolve(resolve({ data: null, error: null }))
        }
        if (inserted) {
          const record = { id: crypto.randomUUID(), created_at: new Date().toISOString(), ...inserted }
          tables[table].push(record)
          return Promise.resolve(resolve({ data: isSingle ? record : null, error: null }))
        }
        if (isDelete) {
          tables[table] = tables[table].filter((r) => !filters.every((f) => f(r)))
          return Promise.resolve(resolve({ data: null, error: null }))
        }
        const match = tables[table].filter((r) => filters.every((f) => f(r)))
        if (isHead) return Promise.resolve(resolve({ data: null, error: null, count: match.length }))
        if (isSingle) {
          return Promise.resolve(resolve({
            data: match[0] ?? null,
            error: null,
          }))
        }
        return Promise.resolve(resolve({ data: [...match], error: null }))
      },
    }
    return q
  }

  return { admin: { from }, tables }
}

// ---- JSX helpers (copied from expression-of-interest-flow.test.mjs) ----
function jsxModule(file, dependencies = {}, globals = {}) {
  const filename = path(file)
  const localRequire = createRequire(filename)
  const module = { exports: {} }
  const jsx = (type, props) => ({ type, props })
  const require = (name) => {
    if (name === 'react/jsx-runtime') return { jsx, jsxs: jsx, Fragment: 'Fragment' }
    if (Object.hasOwn(dependencies, name)) return dependencies[name]
    if (name.startsWith('@/components/')) {
      return new Proxy({}, { get: (_, component) => component })
    }
    // Anything the test did not fake is a real library module; load it the way the shared loader does.
    if (name.startsWith('@/lib/') && !name.startsWith('@/lib/supabase/')) return loadTypescript(path(`src/lib/${name.slice(6)}.ts`))
    return localRequire(name)
  }
  const { outputText } = ts.transpileModule(readFileSync(filename, 'utf8'), {
    fileName: filename,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
    },
  })
  new Function('require', 'module', 'exports', ...Object.keys(globals), outputText)(
    require, module, module.exports, ...Object.values(globals),
  )
  return module.exports
}

function renderWithState(file, name, dependencies, globals) {
  const state = []
  let cursor = 0
  const effects = []
  const component = jsxModule(file, {
    ...dependencies,
    react: {
      useState(initial) {
        const index = cursor++
        if (!(index in state)) state[index] = initial
        return [state[index], (value) => {
          state[index] = typeof value === 'function' ? value(state[index]) : value
        }]
      },
      useMemo: (calc) => calc(),
      useEffect: (effect) => effects.push(effect),
    },
  }, globals)[name]
  return (props) => {
    cursor = 0
    const tree = component(props)
    for (const effect of effects.splice(0)) effect()
    return tree
  }
}

function elements(tree) {
  if (Array.isArray(tree)) return tree.flatMap(elements)
  if (!tree || typeof tree !== 'object') return []
  return [tree, ...elements(tree.props?.children)]
}

function textContent(tree) {
  if (Array.isArray(tree)) return tree.map(textContent).join('')
  if (typeof tree === 'string' || typeof tree === 'number') return String(tree)
  return tree ? textContent(tree.props?.children) : ''
}

// ---- shared auth mocks ----
function makeAuthMocks(user) {
  const supabase = { auth: { getUser: async () => ({ data: { user } }) } }
  return {
    createClient: async () => supabase,
    getUserRole: (u) => {
      const rawRole = u?.app_metadata?.role
      if (rawRole === 'parent' || rawRole === 'student' || rawRole === 'teacher_guide') return rawRole
      if (rawRole === 'teacher') return 'teacher_guide'
      return 'operator'
    },
  }
}

// ============================================================
// Test 1: scoreQuizAttempt pure logic
// ============================================================
test('scoreQuizAttempt pure logic and helpers', () => {
  const parentCourses = load('src/lib/parent-courses.ts')
  const { scoreQuizAttempt, isMicroschool, validateVideoUrl } = parentCourses

  const makeQ = (correctIndex, materialId = 'mat') => ({
    id: crypto.randomUUID(), material_id: materialId, question: 'Q?',
    options: ['A', 'B', 'C'], correct_index: correctIndex, sort_order: 0,
  })

  // All correct
  const q5 = [0, 1, 2, 0, 1].map((ci) => makeQ(ci))
  const allCorrect = scoreQuizAttempt(q5, [0, 1, 2, 0, 1])
  assert.equal(allCorrect.score, 5)
  assert.equal(allCorrect.total, 5)
  assert.equal(allCorrect.passed, true)

  // 3/5 = 60% — passes exactly at threshold
  const sixtyPct = scoreQuizAttempt(q5, [0, 1, 2, 1, 0])
  assert.equal(sixtyPct.score, 3)
  assert.equal(sixtyPct.passed, true)

  // 2/5 = 40% — fails
  const twoOfFive = scoreQuizAttempt(q5, [1, 0, 2, 1, 0])
  assert.equal(twoOfFive.score, 1)
  assert.equal(twoOfFive.passed, false)

  // Empty
  const empty = scoreQuizAttempt([], [])
  assert.equal(empty.score, 0)
  assert.equal(empty.total, 0)
  assert.equal(empty.passed, false)

  // isMicroschool
  assert.equal(isMicroschool('microschool'), true)
  assert.equal(isMicroschool('childcare'), false)
  assert.equal(isMicroschool(undefined), false)

  // validateVideoUrl
  assert.equal(validateVideoUrl('https://youtube.com/watch?v=abc123'), true)
  assert.equal(validateVideoUrl('https://www.youtube.com/watch?v=abc'), true)
  assert.equal(validateVideoUrl('https://youtu.be/abc'), true)
  assert.equal(validateVideoUrl('https://vimeo.com/123456'), true)
  assert.equal(validateVideoUrl('https://loom.com/share/abc'), true)
  assert.equal(validateVideoUrl('https://cdn.example.com/video.mp4'), true)
  assert.equal(validateVideoUrl('https://notavideo.example.com/'), false)
  assert.equal(validateVideoUrl(''), false)
  assert.equal(validateVideoUrl('not-a-url'), false)
})

// ============================================================
// Test 2: public EOI form submission saves to form_responses
// ============================================================
test('public EOI form submission saves to form_responses', async () => {
  const origin = 'https://school.example.test'

  const { admin, tables } = makeDb({
    forms: [
      { id: 'form-one', school_id: 'school-one', title: 'Expression of Interest Form', status: 'published' },
    ],
    form_responses: [],
  })

  const submitRoute = load('src/app/api/forms/public/submit/route.ts', {
    'node:crypto': crypto,
    'next/server': { NextResponse },
    '@/lib/supabase/admin': { createAdminClient: () => admin },
  })

  const submit = (body) =>
    submitRoute.POST(
      new NextRequest(`${origin}/api/forms/public/submit`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      }),
    )

  // Valid submission
  const res = await submit({ formId: 'form-one', name: 'Test Parent', email: 'Test@Example.com', answers: { field1: 'value1' } })
  assert.equal(res.status, 200)
  assert.deepEqual(await res.json(), { ok: true })
  assert.equal(tables.form_responses.length, 1)
  const row = tables.form_responses[0]
  assert.equal(row.form_id, 'form-one')
  assert.equal(row.school_id, 'school-one')
  assert.equal(row.parent_email, 'test@example.com')
  assert.equal(row.answers._responder_name, 'Test Parent')
  assert.equal(row.answers.field1, 'value1')

  // Missing email
  assert.equal((await submit({ formId: 'form-one', name: 'Test', answers: {} })).status, 400)

  // Invalid email
  assert.equal((await submit({ formId: 'form-one', name: 'Test', email: 'notanemail' })).status, 400)

  // Missing name
  assert.equal((await submit({ formId: 'form-one', email: 'a@b.com', answers: {} })).status, 400)

  // Honeypot filled — returns 200 but no row inserted
  const countBefore = tables.form_responses.length
  const honeypotRes = await submit({ formId: 'form-one', name: 'Bot', email: 'bot@spam.com', website: 'http://spam.com', answers: {} })
  assert.equal(honeypotRes.status, 200)
  assert.equal(tables.form_responses.length, countBefore)

  // Unknown form
  assert.equal((await submit({ formId: 'unknown-form', name: 'X', email: 'x@x.com', answers: {} })).status, 404)

  // Draft form
  tables.forms.push({ id: 'form-draft', school_id: 'school-one', title: 'Draft EOI', status: 'draft' })
  assert.equal((await submit({ formId: 'form-draft', name: 'X', email: 'x@x.com', answers: {} })).status, 404)
})

// ============================================================
// Test 3: operator parent-course API creates, lists, deletes
// ============================================================
test('operator parent-course API creates and lists courses', async () => {
  const origin = 'https://school.example.test'
  const operatorUser = { id: 'op-1', app_metadata: { role: 'operator' } }
  const auth = makeAuthMocks(operatorUser)
  const { admin, tables } = makeDb({ parent_courses: [] })

  const route = load('src/app/api/parent-courses/route.ts', {
    'next/server': { NextResponse },
    '@/lib/supabase/server': { createClient: auth.createClient },
    '@/lib/supabase/admin': { createAdminClient: () => admin },
    '@/lib/auth/roles': { getUserRole: auth.getUserRole },
    '@/lib/school-context': { getPrimarySchoolIdForUser: async () => 'school-one' },
  })

  // POST — create course
  const createRes = await route.POST(
    new NextRequest(`${origin}/api/parent-courses`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        title: 'Montessori Basics',
        description: 'An intro',
        montessori_topics: ['Philosophy & Principles'],
        status: 'published',
      }),
    }),
  )
  assert.equal(createRes.status, 200)
  const { course } = await createRes.json()
  assert.equal(course.title, 'Montessori Basics')
  assert.equal(course.school_id, 'school-one')
  assert.equal(tables.parent_courses.length, 1)
  const courseId = course.id

  // GET — list courses
  const listRes = await route.GET()
  assert.equal(listRes.status, 200)
  const { courses } = await listRes.json()
  assert.ok(courses.some((c) => c.id === courseId))

  // POST without title — should fail
  const noTitleRes = await route.POST(
    new NextRequest(`${origin}/api/parent-courses`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ description: 'No title here' }),
    }),
  )
  assert.equal(noTitleRes.status, 400)

  // DELETE
  const deleteRes = await route.DELETE(
    new NextRequest(`${origin}/api/parent-courses?id=${courseId}`, { method: 'DELETE' }),
  )
  assert.equal(deleteRes.status, 200)
  assert.equal(tables.parent_courses.length, 0)
})

// ============================================================
// Test 4: parent progress tracking marks modules complete
// ============================================================
test('parent progress tracking marks modules complete', async () => {
  const origin = 'https://school.example.test'
  const parentUser = { id: 'parent-1', email: 'parent@example.com', app_metadata: { role: 'parent' } }
  const auth = makeAuthMocks(parentUser)
  const { admin, tables } = makeDb({
    parent_modules: [
      { id: 'mod-1', school_id: 'school-one', course_id: 'course-1', title: 'Module 1', sort_order: 0, description: null, created_at: new Date().toISOString() },
    ],
    parent_progress: [],
  })

  const route = load('src/app/api/parent-courses/progress/route.ts', {
    'next/server': { NextResponse },
    '@/lib/supabase/server': { createClient: auth.createClient },
    '@/lib/supabase/admin': { createAdminClient: () => admin },
    '@/lib/auth/roles': { getUserRole: auth.getUserRole },
    '@/lib/school-context': { getSchoolIdsForUser: async () => ['school-one'] },
  })

  // POST — mark module complete
  const markRes = await route.POST(
    new NextRequest(`${origin}/api/parent-courses/progress`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ moduleId: 'mod-1' }),
    }),
  )
  assert.equal(markRes.status, 200)
  assert.deepEqual(await markRes.json(), { ok: true })
  assert.equal(tables.parent_progress.length, 1)
  assert.equal(tables.parent_progress[0].module_id, 'mod-1')
  assert.equal(tables.parent_progress[0].parent_email, 'parent@example.com')

  // GET — returns progress list
  const getRes = await route.GET()
  assert.equal(getRes.status, 200)
  const { progress } = await getRes.json()
  assert.ok(progress.some((p) => p.module_id === 'mod-1'))

  // POST with unknown moduleId — should 404
  const unknownRes = await route.POST(
    new NextRequest(`${origin}/api/parent-courses/progress`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ moduleId: 'mod-unknown' }),
    }),
  )
  assert.equal(unknownRes.status, 404)

  // Upsert idempotency — posting same module again should not duplicate
  await route.POST(
    new NextRequest(`${origin}/api/parent-courses/progress`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ moduleId: 'mod-1' }),
    }),
  )
  assert.equal(tables.parent_progress.length, 1)
})

// ============================================================
// Test 5: quiz scoring and submission
// ============================================================
test('quiz scoring and submission', async () => {
  const origin = 'https://school.example.test'
  const parentUser = { id: 'parent-1', email: 'parent@example.com', app_metadata: { role: 'parent' } }
  const auth = makeAuthMocks(parentUser)

  const correctIndices = [0, 1, 2, 0, 1]
  const questions = correctIndices.map((ci, i) => ({
    id: `q${i}`, material_id: 'mat-1', question: `Q${i}?`,
    options: ['A', 'B', 'C'], correct_index: ci, sort_order: i,
  }))

  const { admin, tables } = makeDb({
    parent_materials: [
      { id: 'mat-1', school_id: 'school-one', module_id: 'mod-1', type: 'quiz', title: 'Quiz 1', content: null, video_url: null, sort_order: 0 },
    ],
    parent_quiz_questions: questions,
    quiz_attempts: [],
  })

  const parentCourses = load('src/lib/parent-courses.ts')

  const route = load('src/app/api/parent-courses/quiz/route.ts', {
    'next/server': { NextResponse },
    '@/lib/supabase/server': { createClient: auth.createClient },
    '@/lib/supabase/admin': { createAdminClient: () => admin },
    '@/lib/auth/roles': { getUserRole: auth.getUserRole },
    '@/lib/school-context': { getSchoolIdsForUser: async () => ['school-one'] },
    '@/lib/parent-courses': parentCourses,
  })

  const submitQuiz = (answers) =>
    route.POST(
      new NextRequest(`${origin}/api/parent-courses/quiz`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ materialId: 'mat-1', answers }),
      }),
    )

  // Perfect score
  const perfectRes = await submitQuiz([0, 1, 2, 0, 1])
  assert.equal(perfectRes.status, 200)
  const perfect = await perfectRes.json()
  assert.equal(perfect.score, 5)
  assert.equal(perfect.total, 5)
  assert.equal(perfect.passed, true)
  assert.deepEqual(perfect.correct_indices, correctIndices)

  // 1/5 score — fails
  const failRes = await submitQuiz([1, 0, 2, 1, 0])
  assert.equal(failRes.status, 200)
  const fail = await failRes.json()
  assert.equal(fail.score, 1)
  assert.equal(fail.total, 5)
  assert.equal(fail.passed, false)
  assert.deepEqual(fail.correct_indices, correctIndices)

  // Attempts were recorded
  assert.equal(tables.quiz_attempts.length, 2)

  // Non-quiz material type returns 400
  tables.parent_materials.push({
    id: 'mat-article', school_id: 'school-one', module_id: 'mod-1',
    type: 'article', title: 'Article', content: 'text', video_url: null, sort_order: 1,
  })
  const wrongTypeRes = await route.POST(
    new NextRequest(`${origin}/api/parent-courses/quiz`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ materialId: 'mat-article', answers: [0] }),
    }),
  )
  assert.equal(wrongTypeRes.status, 400)
})

// ============================================================
// Test 6: FormsClient shows Copy form link button for inquiry forms
// ============================================================
test('FormsClient shows Copy form link button for inquiry forms', async () => {
  const links = []
  const origin = 'https://school.example.test'

  const families = load('src/lib/families.ts')
  const enrolment = load('src/lib/enrolment.ts', { '@/lib/families': families })
  const formsLib = load('src/lib/forms.ts')
  const formTemplates = load('src/lib/form-templates.ts')

  const render = renderWithState(
    'src/app/(dashboard)/forms/FormsClient.tsx',
    'default',
    {
      '@/lib/forms': formsLib,
      '@/lib/form-templates': formTemplates,
      '@/lib/missing-information': load('src/lib/missing-information.ts'),
      '@/lib/enrolment': enrolment,
      './SendFormDialog': { SendFormDialog: () => null },
    },
    {
      window: { location: { origin } },
      navigator: { clipboard: { writeText: async (link) => links.push(link) } },
      setTimeout: () => {},
    },
  )

  const inquiryForm = {
    id: 'form-123',
    title: 'Expression of Interest Form',
    status: 'published',
    description: null,
    fields: [],
    form_responses: [],
    pending_families: [],
  }
  const props = { viewerRole: 'operator', initialForms: [inquiryForm], eoiToken: 'some-token' }

  // First render: fires useEffect that sets origin in state
  render(props)
  // Second render: sees updated origin state
  const tree = render(props)

  const allElements = elements(tree)

  // Verify "Copy form link" button exists
  const copyFormLinkBtn = allElements.find(
    (el) => el.type === 'Button' && textContent(el).includes('Copy form link'),
  )
  assert.ok(copyFormLinkBtn, 'Expected a "Copy form link" button for inquiry forms')

  // Clicking it writes the per-form public link to clipboard
  await copyFormLinkBtn.props.onClick()
  assert.ok(
    links.some((l) => l.includes('/eoi/form-123')),
    `Expected clipboard to contain /eoi/form-123, got: ${JSON.stringify(links)}`,
  )
})
