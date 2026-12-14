import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const read = (p) => fs.readFileSync(file(p), 'utf8')

const modules = loadTypescript(file('src/lib/modules.ts'))
const nav = loadTypescript(file('src/lib/navigation.ts'))
const roles = loadTypescript(file('src/lib/auth/roles.ts'))

// -----------------------------------------------------------------------------
// 1. Module Registration in src/lib/modules.ts
// -----------------------------------------------------------------------------
test('curriculum.assignments is registered in SUBMODULE_DEFINITIONS', () => {
  const def = modules.SUBMODULE_DEFINITIONS.find((s) => s.key === 'curriculum.assignments')
  assert.ok(def, 'curriculum.assignments definition must exist')
  assert.equal(def.module, 'curriculum_pedagogy')
  assert.equal(def.name, 'Assignments & Activities')
  assert.match(def.description, /Assignments/i)
})

test('curriculum.assignments is in LEGACY_MODULE_SUBMODULES under curriculum', () => {
  const subs = modules.LEGACY_MODULE_SUBMODULES.curriculum
  assert.ok(Array.isArray(subs))
  assert.ok(subs.includes('curriculum.assignments'))
})

// -----------------------------------------------------------------------------
// 2. Navigation Routing in src/lib/navigation.ts
// -----------------------------------------------------------------------------
test('navigationSection returns assignments for /assignments path', () => {
  assert.equal(nav.navigationSection('operator', '/assignments'), 'assignments')
  assert.equal(nav.navigationSection('teacher_guide', '/assignments'), 'assignments')
  assert.equal(nav.navigationSection('student', '/assignments'), 'assignments')
})

test('primaryNavigation includes /assignments for operator archetypes', () => {
  for (const archetype of ['microschool', 'hybrid_microschool', 'elementary', 'childcare', undefined]) {
    const groups = nav.primaryNavigation('operator', archetype)
    const learningGroup = groups.find((g) => g.groupTitle === 'Learning & Studios')
    assert.ok(learningGroup, `Learning & Studios group must exist for operator archetype ${archetype}`)
    const link = learningGroup.links.find((l) => l.href === '/assignments')
    assert.ok(link, `Assignments link must exist in operator navigation for ${archetype}`)
    assert.equal(link.label, 'Assignments')
    assert.equal(link.section, 'assignments')
    assert.equal(link.module, 'curriculum')
    assert.equal(link.submodule, 'curriculum.assignments')
  }
})

test('primaryNavigation includes /assignments for teacher_guide', () => {
  const groups = nav.primaryNavigation('teacher_guide')
  const links = groups.flatMap((g) => g.links)
  const link = links.find((l) => l.href === '/assignments')
  assert.ok(link, 'Assignments link must exist for teacher_guide')
  assert.equal(link.label, 'Assignments')
  assert.equal(link.section, 'assignments')
})

test('primaryNavigation streamlines student navigation to /student-work without redundant /assignments', () => {
  const groups = nav.primaryNavigation('student')
  const links = groups.flatMap((g) => g.links)
  const link = links.find((l) => l.href === '/assignments')
  assert.equal(link, undefined, 'Redundant /assignments link must not exist for student')
  const workLink = links.find((l) => l.href === '/student-work')
  assert.ok(workLink, 'Unified My Work link must exist for student')
})

test('filterNavigationByModules respects curriculum and curriculum.assignments visibility', () => {
  const groups = nav.primaryNavigation('operator', 'microschool')
  const hasLink = (vis) =>
    nav
      .filterNavigationByModules(groups, vis)
      .flatMap((g) => g.links)
      .some((l) => l.href === '/assignments')

  // When curriculum is active and assignments submodule is enabled
  assert.equal(hasLink({ curriculum: true, 'curriculum.assignments': true }), true)

  // When curriculum module is explicitly false
  assert.equal(hasLink({ curriculum: false }), false)

  // When curriculum is true but submodule is explicitly false
  assert.equal(hasLink({ curriculum: true, 'curriculum.assignments': false }), false)
})

// -----------------------------------------------------------------------------
// 3. Role Access in src/lib/auth/roles.ts
// -----------------------------------------------------------------------------
test('canAccessPath allows operator, teacher_guide, and student to access /assignments', () => {
  assert.equal(roles.canAccessPath('operator', '/assignments'), true)
  assert.equal(roles.canAccessPath('super_admin', '/assignments'), true)
  assert.equal(roles.canAccessPath('admin', '/assignments'), true)
  assert.equal(roles.canAccessPath('teacher_guide', '/assignments'), true)
  assert.equal(roles.canAccessPath('student', '/assignments'), true)
})

test('canAccessPath denies parent from accessing /assignments', () => {
  assert.equal(roles.canAccessPath('parent', '/assignments'), false)
})

// -----------------------------------------------------------------------------
// 4. Migration SQL schema in supabase/migrations/20261211_assignments_and_activities.sql
// -----------------------------------------------------------------------------
test('migration SQL file contains table definitions, upgrade columns, and check constraints', () => {
  const sql = read('../../supabase/migrations/20261211_assignments_and_activities.sql')
  // Table creation
  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.assignments/)
  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.assignment_submissions/)

  // Additive columns for schema upgrade
  assert.match(sql, /ALTER TABLE public\.assignments ADD COLUMN IF NOT EXISTS class_id/)
  assert.match(sql, /ALTER TABLE public\.assignments ADD COLUMN IF NOT EXISTS session_id/)
  assert.match(sql, /ALTER TABLE public\.assignments ADD COLUMN IF NOT EXISTS objectives/)
  assert.match(sql, /ALTER TABLE public\.assignments ADD COLUMN IF NOT EXISTS submission_types/)
  assert.match(sql, /ALTER TABLE public\.assignments ADD COLUMN IF NOT EXISTS grading_type/)
  assert.match(sql, /ALTER TABLE public\.assignments ADD COLUMN IF NOT EXISTS points/)
  assert.match(sql, /ALTER TABLE public\.assignments ADD COLUMN IF NOT EXISTS quiz_data/)

  assert.match(sql, /ALTER TABLE public\.assignment_submissions ADD COLUMN IF NOT EXISTS submission_type/)
  assert.match(sql, /ALTER TABLE public\.assignment_submissions ADD COLUMN IF NOT EXISTS attachments/)
  assert.match(sql, /ALTER TABLE public\.assignment_submissions ADD COLUMN IF NOT EXISTS quiz_answers/)
  assert.match(sql, /ALTER TABLE public\.assignment_submissions ADD COLUMN IF NOT EXISTS score/)
  assert.match(sql, /ALTER TABLE public\.assignment_submissions ADD COLUMN IF NOT EXISTS mastery_rating/)
  assert.match(sql, /ALTER TABLE public\.assignment_submissions ADD COLUMN IF NOT EXISTS revision_note/)

  // Security: RLS and service_role only
  assert.match(sql, /ENABLE ROW LEVEL SECURITY/)
  assert.match(sql, /REVOKE ALL ON public\.assignments FROM anon, authenticated/)
  assert.match(sql, /GRANT ALL ON public\.assignments TO service_role/)
  assert.match(sql, /REVOKE ALL ON public\.assignment_submissions FROM anon, authenticated/)
  assert.match(sql, /GRANT ALL ON public\.assignment_submissions TO service_role/)
})

// -----------------------------------------------------------------------------
// 5. Server Helpers in src/lib/assignments-server.ts
// -----------------------------------------------------------------------------
test('assignments-server.ts exports all required operations and types', () => {
  const serverSrc = read('src/lib/assignments-server.ts')
  assert.match(serverSrc, /import 'server-only'/)
  assert.match(serverSrc, /export async function fetchAssignments/)
  assert.match(serverSrc, /export async function fetchAssignment/)
  assert.match(serverSrc, /export async function createAssignment/)
  assert.match(serverSrc, /export async function updateAssignment/)
  assert.match(serverSrc, /export async function fetchSubmissions/)
  assert.match(serverSrc, /export async function fetchStudentSubmission/)
  assert.match(serverSrc, /export async function createSubmission/)
  assert.match(serverSrc, /export async function gradeSubmission/)
})

test('assignments-server functions query correct tables and scopes', async () => {
  // Test mock db harness
  const calls = []
  const fakeDb = {
    from: (table) => {
      const q = {
        table,
        filters: [],
        select: (cols) => {
          q.cols = cols
          return q
        },
        eq: (col, val) => {
          q.filters.push({ op: 'eq', col, val })
          return q
        },
        order: (col, opts) => {
          q.orderCol = col
          q.orderOpts = opts
          calls.push({ ...q })
          return Promise.resolve({ data: [{ id: 'mock-1', title: 'Test' }], error: null })
        },
        insert: (payload) => {
          q.insertPayload = payload
          return {
            select: () => ({
              single: () => {
                calls.push({ action: 'insert', table, payload })
                return Promise.resolve({ data: { id: 'created-1', ...payload }, error: null })
              },
            }),
          }
        },
        update: (patch) => {
          q.updatePatch = patch
          return {
            eq: (col1, val1) => ({
              eq: (col2, val2) => ({
                select: () => ({
                  single: () => {
                    calls.push({ action: 'update', table, patch, filters: [{ col1, val1 }, { col2, val2 }] })
                    return Promise.resolve({ data: { id: val2, ...patch }, error: null })
                  },
                }),
              }),
            }),
          }
        },
        upsert: (payload, opts) => {
          q.upsertPayload = payload
          q.upsertOpts = opts
          return {
            select: () => ({
              single: () => {
                calls.push({ action: 'upsert', table, payload, opts })
                return Promise.resolve({ data: { id: 'sub-1', ...payload }, error: null })
              },
            }),
          }
        },
      }
      return q
    },
  }

  const server = loadTypescript(file('src/lib/assignments-server.ts'), {
    'server-only': {},
  })

  // Test fetchAssignments
  const schoolId = '00000000-0000-4000-8000-000000000001'
  const classId = '00000000-0000-4000-8000-000000000002'
  const list = await server.fetchAssignments(fakeDb, schoolId, { classId })
  assert.equal(list.length, 1)
  assert.equal(calls[0].table, 'assignments')
  assert.ok(calls[0].filters.some((f) => f.col === 'school_id' && f.val === schoolId))
  assert.ok(calls[0].filters.some((f) => f.col === 'class_id' && f.val === classId))

  // Test createAssignment
  const created = await server.createAssignment(fakeDb, {
    school_id: schoolId,
    title: 'Kinetic Energy Run',
    grading_type: 'mastery',
    submission_types: ['recorded_video', 'photo_evidence'],
  })
  assert.equal(created.title, 'Kinetic Energy Run')
  assert.equal(calls[1].action, 'insert')
  assert.equal(calls[1].table, 'assignments')

  // Test createSubmission
  const sub = await server.createSubmission(fakeDb, {
    assignment_id: 'ass-1',
    student_id: 'stu-1',
    school_id: schoolId,
    submission_type: 'recorded_video',
    response: 'http://video.url',
  })
  assert.equal(sub.student_id, 'stu-1')
  assert.equal(calls[2].action, 'upsert')
  assert.equal(calls[2].opts.onConflict, 'assignment_id,student_id')

  // Test gradeSubmission
  const graded = await server.gradeSubmission(fakeDb, schoolId, 'sub-1', {
    status: 'reviewed',
    mastery_rating: 4,
    feedback: 'Exemplary work!',
    reviewed_by: 'teacher-1',
  })
  assert.equal(graded.mastery_rating, 4)
  assert.equal(calls[3].action, 'update')
  assert.equal(calls[3].table, 'assignment_submissions')
})

// -----------------------------------------------------------------------------
// 6. API Routes Structure & Validation
// -----------------------------------------------------------------------------
test('API route files exist and enforce access control and parameters', () => {
  const routeIndex = read('src/app/api/assignments/route.ts')
  const routeDetail = read('src/app/api/assignments/[id]/route.ts')
  const routeSubmissions = read('src/app/api/assignments/[id]/submissions/route.ts')

  // GET & POST in route.ts
  assert.match(routeIndex, /export async function GET/)
  assert.match(routeIndex, /export async function POST/)
  assert.match(routeIndex, /requireTeacherOrOperatorSchool/)

  // GET, PATCH & DELETE in [id]/route.ts
  assert.match(routeDetail, /export async function GET/)
  assert.match(routeDetail, /export async function PATCH/)
  assert.match(routeDetail, /export async function DELETE/)
  assert.match(routeDetail, /status: 'archived'/)

  // GET, POST, PATCH in [id]/submissions/route.ts
  assert.match(routeSubmissions, /export async function GET/)
  assert.match(routeSubmissions, /export async function POST/)
  assert.match(routeSubmissions, /export async function PATCH/)
  assert.match(routeSubmissions, /status must be "reviewed" or "revision_requested"/)
})

// -----------------------------------------------------------------------------
// 7. Page & Client Component Structure
// -----------------------------------------------------------------------------
test('Assignments page component authenticates and renders client component', () => {
  const pageSrc = read('src/app/(dashboard)/assignments/page.tsx')
  assert.match(pageSrc, /getRequestUser/)
  assert.match(pageSrc, /getUserRole/)
  assert.match(pageSrc, /getPrimarySchoolContextForUser/)
  assert.match(pageSrc, /AssignmentsClient/)
  assert.match(pageSrc, /role === 'student'/)
})

// -----------------------------------------------------------------------------
// 8. Teacher/Operator Auth Helper
// -----------------------------------------------------------------------------
test('requireTeacherOrOperatorSchool is exported from src/lib/auth/operator.ts', () => {
  const operatorSrc = read('src/lib/auth/operator.ts')
  assert.match(operatorSrc, /export async function requireTeacherOrOperatorSchool/)
})

test('requireTeacherOrOperatorSchool handles teacher_guide role path', () => {
  const operatorSrc = read('src/lib/auth/operator.ts')
  assert.match(operatorSrc, /role === 'teacher_guide'/)
  assert.match(operatorSrc, /getTeacherWorkspace/)
  assert.match(operatorSrc, /isTeacher: true/)
})

test('requireTeacherOrOperatorSchool handles operator role path', () => {
  const operatorSrc = read('src/lib/auth/operator.ts')
  assert.match(operatorSrc, /isOperatorRole\(role\)/)
  assert.match(operatorSrc, /isOperator: true/)
})

test('requireTeacherOrOperatorSchool rejects non-teacher non-operator roles', () => {
  const operatorSrc = read('src/lib/auth/operator.ts')
  assert.match(operatorSrc, /Only teachers and school operators can do this/)
})

test('assignment routes use requireTeacherOrOperatorSchool for teacher access', () => {
  const routeIndex = read('src/app/api/assignments/route.ts')
  const routeDetail = read('src/app/api/assignments/[id]/route.ts')
  const routeSubmissions = read('src/app/api/assignments/[id]/submissions/route.ts')

  assert.match(routeIndex, /requireTeacherOrOperatorSchool/)
  assert.doesNotMatch(routeIndex, /requireOperatorSchool[^)]/)
  assert.match(routeDetail, /requireTeacherOrOperatorSchool/)
  assert.doesNotMatch(routeDetail, /requireOperatorSchool[^)]/)
  assert.match(routeSubmissions, /requireTeacherOrOperatorSchool/)
  // Submissions PATCH (grade) also allows teachers
  assert.match(routeSubmissions, /requireTeacherOrOperatorSchool/)
})

test('POST /api/assignments sanitizes missing subject to General', () => {
  const routeIndex = read('src/app/api/assignments/route.ts')
  assert.match(routeIndex, /subject\.trim\(\) \? subject\.trim\(\) : 'General'/)
})

test('AssignmentsClient handles builder, speedgrader, and student station', () => {
  const clientSrc = read('src/app/(dashboard)/assignments/AssignmentsClient.tsx')
  // Design system tokens
  assert.match(clientSrc, /rounded-\[13px\]/)
  assert.match(clientSrc, /rounded-\[11px\]/)

  // 8 Submission methods
  assert.match(clientSrc, /recorded_video/)
  assert.match(clientSrc, /photo_evidence/)
  assert.match(clientSrc, /document_pdf/)
  assert.match(clientSrc, /whiteboard_drawing/)
  assert.match(clientSrc, /live_quiz/)
  assert.match(clientSrc, /voice_memo/)
  assert.match(clientSrc, /project_link/)
  assert.match(clientSrc, /text_journal/)

  // SpeedGrader review & evaluation
  assert.match(clientSrc, /Needs Review/)
  assert.match(clientSrc, /1-Click Approve/)
  assert.match(clientSrc, /Request Revision/)
  assert.match(clientSrc, /0-4 Mastery/)

  // Hotkey navigation
  assert.match(clientSrc, /addEventListener\('keydown'/)

  // Student submission station
  assert.match(clientSrc, /Submit Assignment/)

  // Voice memo review audio player & controls
  assert.match(clientSrc, /activeReviewItem\.submission\.submission_type === 'voice_memo'/)
  assert.match(clientSrc, /<audio[\s\S]*controls[\s\S]*src=\{audioUrl\}/)
  assert.match(clientSrc, /voice-memo\.webm/)
  assert.match(clientSrc, /No audio recording file was attached to this submission\./)
})

// -----------------------------------------------------------------------------
// 7. Resilient Database Error Handling & Fallback for template_materials
// -----------------------------------------------------------------------------
test('createAssignment retries without template_materials when column is missing (code 42703)', async () => {
  const server = loadTypescript(file('src/lib/assignments-server.ts'), {
    'server-only': {},
  })

  let attempt = 0
  const payloads = []
  const fakeDb = {
    from: () => ({
      insert: (payload) => {
        attempt++
        payloads.push(payload)
        return {
          select: () => ({
            single: () => {
              if (attempt === 1) {
                return Promise.resolve({
                  data: null,
                  error: {
                    code: '42703',
                    message: 'column "template_materials" of relation "assignments" does not exist',
                  },
                })
              }
              return Promise.resolve({
                data: { id: 'fallback-id', ...payload },
                error: null,
              })
            },
          }),
        }
      },
    }),
  }

  const result = await server.createAssignment(fakeDb, {
    school_id: 'sch-1',
    title: 'Test Assignment',
    template_materials: [{ id: '1', title: 'Worksheet', url: 'https://example.com/doc.pdf', type: 'pdf' }],
  })

  assert.equal(attempt, 2, 'Should retry after 42703 template_materials error')
  assert.equal('template_materials' in payloads[0], true, 'First attempt includes template_materials')
  assert.equal('template_materials' in payloads[1], false, 'Retry payload omits template_materials')
  assert.equal(result.id, 'fallback-id')
  assert.deepEqual(result.template_materials, [])
})

test('createAssignment propagates actual database error message on failure', async () => {
  const server = loadTypescript(file('src/lib/assignments-server.ts'), {
    'server-only': {},
  })

  const fakeDb = {
    from: () => ({
      insert: () => ({
        select: () => ({
          single: () =>
            Promise.resolve({
              data: null,
              error: { code: '23505', message: 'duplicate key value violates unique constraint' },
            }),
        }),
      }),
    }),
  }

  await assert.rejects(
    () => server.createAssignment(fakeDb, { school_id: 'sch-1', title: 'Dup' }),
    /duplicate key value violates unique constraint/,
  )
})

test('updateAssignment retries without template_materials when column is missing (code 42703)', async () => {
  const server = loadTypescript(file('src/lib/assignments-server.ts'), {
    'server-only': {},
  })

  let attempt = 0
  const payloads = []
  const fakeDb = {
    from: () => ({
      update: (patch) => {
        attempt++
        payloads.push(patch)
        return {
          eq: () => ({
            eq: () => ({
              select: () => ({
                single: () => {
                  if (attempt === 1) {
                    return Promise.resolve({
                      data: null,
                      error: {
                        code: '42703',
                        message: 'column "template_materials" of relation "assignments" does not exist',
                      },
                    })
                  }
                  return Promise.resolve({
                    data: { id: 'update-id', school_id: 'sch-1', ...patch },
                    error: null,
                  })
                },
              }),
            }),
          }),
        }
      },
    }),
  }

  const result = await server.updateAssignment(fakeDb, 'sch-1', 'update-id', {
    title: 'Updated Assignment',
    template_materials: [{ id: '1', title: 'Doc', url: 'https://example.com/test', type: 'generic' }],
  })

  assert.equal(attempt, 2, 'Should retry after 42703 template_materials error on update')
  assert.equal('template_materials' in payloads[0], true)
  assert.equal('template_materials' in payloads[1], false)
  assert.equal(result.id, 'update-id')
  assert.deepEqual(result.template_materials, [])
})

test('updateAssignment propagates actual database error message on failure', async () => {
  const server = loadTypescript(file('src/lib/assignments-server.ts'), {
    'server-only': {},
  })

  const fakeDb = {
    from: () => ({
      update: () => ({
        eq: () => ({
          eq: () => ({
            select: () => ({
              single: () =>
                Promise.resolve({
                  data: null,
                  error: { code: '23503', message: 'foreign key constraint violation' },
                }),
            }),
          }),
        }),
      }),
    }),
  }

  await assert.rejects(
    () => server.updateAssignment(fakeDb, 'sch-1', 'ass-1', { title: 'Bad update' }),
    /foreign key constraint violation/,
  )
})

test('POST & PATCH assignment routes propagate error.message to client response', () => {
  const postSrc = read('src/app/api/assignments/route.ts')
  assert.match(postSrc, /return fail\(err instanceof Error \? err\.message : 'Assignment could not be saved\.', 500\)/)

  const patchSrc = read('src/app/api/assignments/[id]/route.ts')
  assert.match(patchSrc, /return fail\(err instanceof Error \? err\.message : 'Assignment could not be updated\.', 500\)/)
})

// -----------------------------------------------------------------------------
// 12. Template Materials Mapping & Learning Files Access
// -----------------------------------------------------------------------------
test('assignments page redirects student to /student-work and maps template_materials for operator/teacher roles', () => {
  const pageSrc = read('src/app/(dashboard)/assignments/page.tsx')

  // Student role redirects cleanly to unified My Work
  assert.match(pageSrc, /if\s*\(role\s*===\s*'student'\)\s*\{\s*redirect\('\/student-work'\)/)

  // Operator/teacher mapping preserves template_materials
  assert.match(pageSrc, /template_materials:\s*\(a\.template_materials as AssignmentData\['template_materials'\]\)\s*\?\?\s*\[\]/)
})

test('parent assignments page maps template_materials in children data', () => {
  const parentPageSrc = read('src/app/(dashboard)/parents/assignments/page.tsx')
  assert.match(parentPageSrc, /template_materials:\s*a\.template_materials\s*\?\?\s*\[\]/)
})

test('AssignmentsClient renders template materials in student modal and assignment list cards', () => {
  const clientSrc = read('src/app/(dashboard)/assignments/AssignmentsClient.tsx')

  // Robust extraction handling both template_materials and templateMaterials fallback
  assert.match(clientSrc, /studentActiveAssignment\.template_materials && studentActiveAssignment\.template_materials\.length > 0/)
  assert.match(clientSrc, /\(studentActiveAssignment as any\)\.templateMaterials/)

  // Modal open/download file button allows pdf, image, generic, link, or allow_copy
  assert.match(clientSrc, /mat\.type === 'pdf' \|\| mat\.type === 'image' \|\| mat\.type === 'generic' \|\| \(mat\.type as string\) === 'link'/)
  assert.match(clientSrc, /mat\.doctored_url \|\| mat\.url/)

  // List cards display template materials pill row
  assert.match(clientSrc, /assignment\.template_materials && assignment\.template_materials\.length > 0/)
})

test('learning-files API route grants access when file is attached in assignment template_materials', () => {
  const fileRouteSrc = read('src/app/api/learning-files/[id]/route.ts')

  // Checks school_id match and queries assignments template_materials
  assert.match(fileRouteSrc, /a\.schoolIds\.includes\(file\.school_id as string\)/)
  assert.match(fileRouteSrc, /\.from\('assignments'\)/)
  assert.match(fileRouteSrc, /select\('template_materials'\)/)
  assert.match(fileRouteSrc, /m\.id === id/)
  assert.match(fileRouteSrc, /m\.url\.includes\(id\)/)
  assert.match(fileRouteSrc, /m\.doctored_url\.includes\(id\)/)
})

// -----------------------------------------------------------------------------
// 13. Whiteboard Aspect Ratio Preservation & Student Slate Fit
// -----------------------------------------------------------------------------
test('computeFitDimensions preserves aspect ratio for portrait US Letter (612x792)', () => {
  const { computeFitDimensions } = loadTypescript(file('src/components/whiteboard/WhiteboardCanvas.tsx'))
  const fit = computeFitDimensions(612, 792)
  assert.equal(fit.drawH, 900)
  assert.equal(fit.drawW, 695)
  assert.equal(fit.offsetX, 453)
  assert.equal(fit.offsetY, 0)
})

test('computeFitDimensions preserves aspect ratio for portrait A4 (595x842)', () => {
  const { computeFitDimensions } = loadTypescript(file('src/components/whiteboard/WhiteboardCanvas.tsx'))
  const fit = computeFitDimensions(595, 842)
  assert.equal(fit.drawH, 900)
  assert.equal(fit.drawW, 636)
  assert.equal(fit.offsetX, 482)
  assert.equal(fit.offsetY, 0)
})

test('computeFitDimensions preserves aspect ratio for 16:9 landscape (1920x1080)', () => {
  const { computeFitDimensions } = loadTypescript(file('src/components/whiteboard/WhiteboardCanvas.tsx'))
  const fit = computeFitDimensions(1920, 1080)
  assert.equal(fit.drawW, 1600)
  assert.equal(fit.drawH, 900)
  assert.equal(fit.offsetX, 0)
  assert.equal(fit.offsetY, 0)
})

test('computeFitDimensions preserves aspect ratio for 4:3 (1024x768)', () => {
  const { computeFitDimensions } = loadTypescript(file('src/components/whiteboard/WhiteboardCanvas.tsx'))
  const fit = computeFitDimensions(1024, 768)
  assert.equal(fit.drawH, 900)
  assert.equal(fit.drawW, 1200)
  assert.equal(fit.offsetX, 200)
  assert.equal(fit.offsetY, 0)
})

test('paintBoard in WhiteboardCanvas.tsx uses computeFitDimensions when drawing backgroundUrl', () => {
  const canvasSrc = read('src/components/whiteboard/WhiteboardCanvas.tsx')
  assert.match(canvasSrc, /export function computeFitDimensions\(/)
  assert.match(canvasSrc, /fit = computeFitDimensions\(imgW,\s*imgH/)
  assert.match(canvasSrc, /ctx\.drawImage\(bg,\s*fit\.offsetX,\s*fit\.offsetY,\s*fit\.drawW,\s*fit\.drawH\)/)
  assert.match(canvasSrc, /ctx\.drawImage\(bg,\s*0,\s*0,\s*BOARD_WIDTH,\s*BOARD_HEIGHT\)/)
})

test('StudentAssignmentSlate applies max-h-full h-full shadow-lg border-slate-300 to BoardCanvas', () => {
  const slateSrc = read('src/components/student/StudentAssignmentSlate.tsx')
  assert.match(slateSrc, /<BoardCanvas[\s\S]*className="max-h-full h-full shadow-lg border-slate-300"/)
})

// -----------------------------------------------------------------------------
// 14. Whiteboard Canvas JSON Leak Prevention in Student Notes
// -----------------------------------------------------------------------------
test('StudentAssignmentSlate passes content: empty string for whiteboard_drawing submission', () => {
  const slateSrc = read('src/components/student/StudentAssignmentSlate.tsx')
  assert.match(slateSrc, /submission_type:\s*['"]whiteboard_drawing['"],\s*content:\s*['"]['"]/)
})

test('AssignmentsClient guards setStudentTextResponse against raw JSON objects', () => {
  const clientSrc = read('src/app/(dashboard)/assignments/AssignmentsClient.tsx')
  assert.match(clientSrc, /const responseText = existing\.response \|\| ''/)
  assert.match(clientSrc, /if \(responseText\.trim\(\)\.startsWith\('\{'\)\)/)
  assert.match(clientSrc, /setStudentTextResponse\(textToSet\)/)

  const sanitizeResponse = (responseText) => {
    let textToSet = responseText
    if (responseText.trim().startsWith('{')) {
      try {
        const v = JSON.parse(responseText)
        if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
          textToSet = ''
        }
      } catch {
        // keep as-is if not valid JSON
      }
    }
    return textToSet
  }
  assert.equal(sanitizeResponse('{"type":"doc","objects":[]}'), '')
  assert.equal(sanitizeResponse('Regular student note text'), 'Regular student note text')
  assert.equal(sanitizeResponse('{not valid json'), '{not valid json')
  assert.equal(sanitizeResponse('[1, 2, 3]'), '[1, 2, 3]')
})

test('Submit route sanitizes whiteboard board JSON from responseValue', () => {
  const routeSrc = read('src/app/api/assignments/[id]/submit/route.ts')
  assert.match(routeSrc, /if\s*\(subType === 'whiteboard_drawing' && responseValue\.trim\(\)\.startsWith\('\{'\)\)/)
  assert.match(routeSrc, /responseValue = ''/)

  const sanitize = (subType, content) => {
    let responseValue = typeof content === 'string' ? content : ''
    if (subType === 'whiteboard_drawing' && responseValue.trim().startsWith('{')) {
      try {
        const v = JSON.parse(responseValue)
        if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
          responseValue = ''
        }
      } catch {
        // not valid JSON
      }
    }
    return responseValue
  }
  assert.equal(sanitize('whiteboard_drawing', '{"objects":[{"type":"path"}]}'), '')
  assert.equal(sanitize('whiteboard_drawing', 'Great whiteboard work!'), 'Great whiteboard work!')
  assert.equal(sanitize('text', '{"not":"sanitized"}'), '{"not":"sanitized"}')
})

// -----------------------------------------------------------------------------
// Media Download: blob-based download instead of cross-origin anchor
// -----------------------------------------------------------------------------
test('downloadMediaBlob helper is defined in AssignmentsClient', () => {
  const src = read('src/app/(dashboard)/assignments/AssignmentsClient.tsx')
  assert.match(src, /async function downloadMediaBlob\(/, 'downloadMediaBlob helper must be defined')
  assert.match(src, /URL\.createObjectURL/, 'downloadMediaBlob must use blob URLs')
  assert.match(src, /URL\.revokeObjectURL/, 'downloadMediaBlob must revoke blob URLs')
})

test('voice memo download uses button with downloadMediaBlob, not an anchor', () => {
  const src = read('src/app/(dashboard)/assignments/AssignmentsClient.tsx')
  assert.doesNotMatch(
    src,
    /href=\{audioUrl\}\s*\n\s*download=\{/,
    'voice memo download must not use <a href download> (browsers ignore download on cross-origin URLs)',
  )
  assert.match(
    src,
    /downloadMediaBlob\(audioUrl,\s*attachment\?\.name \|\| 'voice-memo\.webm'\)/,
    'voice memo download must call downloadMediaBlob with audioUrl',
  )
})

test('annotated worksheet downloads use button with downloadMediaBlob, not anchors', () => {
  const src = read('src/app/(dashboard)/assignments/AssignmentsClient.tsx')
  assert.doesNotMatch(
    src,
    /href=\{snapshotUrl\}\s*\n\s*download="annotated_worksheet\.png"/,
    'snapshot download must not use <a href download>',
  )
  assert.doesNotMatch(
    src,
    /href=\{enlargedImageUrl\}\s*\n\s*download="annotated_worksheet\.png"/,
    'enlarged image download must not use <a href download>',
  )
  const blobCalls = src.match(/downloadMediaBlob\([^)]*'annotated_worksheet\.png'\)/g)
  assert.ok(blobCalls && blobCalls.length >= 2, 'both annotated worksheet download sites must call downloadMediaBlob')
})



