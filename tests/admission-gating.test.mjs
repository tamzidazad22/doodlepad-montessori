import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'
const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))

// A small in-memory database. `failColumn` makes any select that names that column fail the way
// Postgres does before a migration has added it.
function memoryDb(tables, { failColumn, failInsert } = {}) {
  let counter = 0
  return {
    from(name) {
      tables[name] ||= []
      let filters = []
      let mode = 'select'
      let payload
      let columns = ''
      let single = false
      const q = {
        select(cols = '') {
          columns = cols
          return q
        },
        eq: (k, v) => (filters.push((r) => r[k] === v), q),
        in: (k, v) => (filters.push((r) => v.includes(r[k])), q),
        is: (k, v) => (filters.push((r) => (r[k] ?? null) === v), q),
        order: () => q,
        limit: () => q,
        insert(v) {
          mode = 'insert'
          payload = v
          return q
        },
        delete() {
          mode = 'delete'
          return q
        },
        maybeSingle() {
          single = true
          return q
        },
        single() {
          single = true
          return q
        },
        then(resolve) {
          if (failColumn && columns.includes(failColumn))
            return Promise.resolve(resolve({ data: null, error: { code: '42703' } }))
          if (mode === 'insert') {
            if (failInsert === name) return Promise.resolve(resolve({ data: null, error: { code: 'XX000' } }))
            const rows = (Array.isArray(payload) ? payload : [payload]).map((r) => ({ id: `${name}-${++counter}`, ...r }))
            tables[name].push(...rows)
            return Promise.resolve(resolve({ data: single ? rows[0] : rows, error: null }))
          }
          const rows = tables[name].filter((r) => filters.every((f) => f(r)))
          if (mode === 'delete') {
            tables[name] = tables[name].filter((r) => !rows.includes(r))
            return Promise.resolve(resolve({ data: rows, error: null }))
          }
          // Only the columns asked for come back, as in a real database.
          const wanted = columns.split(',').map((c) => c.trim()).filter(Boolean)
          const shaped = wanted.length && !wanted.includes('*')
            ? rows.map((r) => Object.fromEntries(wanted.filter((c) => c in r).map((c) => [c, r[c]])))
            : rows
          return Promise.resolve(resolve({ data: single ? (shaped[0] ?? null) : shaped, error: null }))
        },
      }
      return q
    },
  }
}

// ---------------------------------------------------------------- who gets in
const access = loadTypescript(file('src/lib/admission-access.ts'))
const announcements = loadTypescript(file('src/lib/announcements.ts'))
let currentDb
const portal = loadTypescript(file('src/lib/student-portal.ts'), {
  '@/lib/supabase/admin': { createAdminClient: () => currentDb },
  '@/lib/announcements': announcements,
  '@/lib/admission-access': access,
})
const families = loadTypescript(file('src/lib/families-server.ts'), {
  'server-only': {},
  '@/lib/families': loadTypescript(file('src/lib/families.ts')),
  '@/lib/admission-access': access,
})

test('rows from before the admission update, and admitted rows, count as admitted', () => {
  assert.equal(access.isAdmitted({}), true)
  assert.equal(access.isAdmitted({ admission_status: null }), true)
  assert.equal(access.isAdmitted({ admission_status: 'admitted' }), true)
  assert.equal(access.isAdmitted({ admission_status: 'pending_payment' }), false)
})

const studentWorld = () => ({
  student_accounts: [
    { user_id: 'u-paid', student_id: 'paid' },
    { user_id: 'u-wait', student_id: 'wait' },
  ],
  students: [
    { id: 'paid', school_id: 's', first_name: 'A', last_name: 'B', status: 'active', admission_status: 'admitted' },
    { id: 'wait', school_id: 's', first_name: 'C', last_name: 'D', status: 'active', admission_status: 'pending_payment' },
  ],
})

test('a child who has not completed admission cannot open the student portal', async () => {
  currentDb = memoryDb(studentWorld())
  assert.equal((await portal.getStudentProfile('u-paid'))?.id, 'paid')
  assert.equal(await portal.getStudentProfile('u-wait'), null)
})

test('the student portal still works before the admission update is applied', async () => {
  const tables = studentWorld()
  currentDb = memoryDb(tables, { failColumn: 'admission_status' })
  assert.equal((await portal.getStudentProfile('u-paid'))?.id, 'paid')
})

test('a parent sees only admitted children, so a waiting child reaches nothing', async () => {
  const tables = {
    families: [{ id: 'f', user_id: 'parent', status: 'active' }],
    students: [
      { id: 'in', family_id: 'f', status: 'active', admission_status: 'admitted' },
      { id: 'wait', family_id: 'f', status: 'active', admission_status: 'pending_payment' },
      { id: 'gone', family_id: 'f', status: 'inactive', admission_status: 'admitted' },
    ],
  }
  assert.deepEqual(await families.getParentChildIds(memoryDb(tables), 'parent'), ['in'])
  // Before the admission update every active child is visible, as it always was.
  assert.deepEqual(
    (await families.getParentChildIds(memoryDb(tables, { failColumn: 'admission_status' }), 'parent')).sort(),
    ['gone', 'in', 'wait'].filter((id) => id !== 'gone'),
  )
})

test('the family screens mark a waiting child', async () => {
  const tables = {
    families: [{ id: 'f', school_id: 's', name: 'K', email: 'k@x.test', phone: null, user_id: null, status: 'active' }],
    invitations: [],
    student_accounts: [],
    students: [
      { id: 'in', family_id: 'f', first_name: 'A', last_name: 'K', grade_level: '1st', status: 'active', admission_status: 'admitted' },
      { id: 'wait', family_id: 'f', first_name: 'B', last_name: 'K', grade_level: 'K', status: 'active', admission_status: 'pending_payment' },
    ],
  }
  const db = memoryDb(tables)
  db.from = ((from) => (name) => {
    const q = from(name)
    // The invitation query uses gt, which this small database does not need to model.
    q.gt = () => q
    return q
  })(db.from)
  const [family] = await families.loadFamilyViews(db, { familyIds: ['f'] })
  assert.deepEqual(
    family.children.map((c) => [c.first_name, c.admission]),
    [['A', 'admitted'], ['B', 'pending_payment']],
  )
})

// ------------------------------------------------------------ adding a child
const grades = loadTypescript(file('src/lib/grades.ts'))
const admission = loadTypescript(file('src/lib/admission.ts'), { './grades': grades })
const recurring = loadTypescript(file('src/lib/recurring-billing.ts'))
const settings = loadTypescript(file('src/lib/school-settings.ts'), {
  '@/lib/payments': { PAYMENT_CURRENCIES: ['USD', 'CAD'] },
  '@/lib/recurring-billing': recurring,
})
const emailed = []
const drafted = []
const addChild = loadTypescript(file('src/lib/add-child-server.ts'), {
  'server-only': {},
  '@/lib/admission': admission,
  '@/lib/grades-server': loadTypescript(file('src/lib/grades-server.ts'), { 'server-only': {}, '@/lib/grades': grades }),
  '@/lib/invoice-mail-server': { emailInvoices: async (...args) => emailed.push(args) },
  '@/lib/recurring-billing': recurring,
  '@/lib/recurring-billing-server': { draftFirstInvoice: async (...args) => drafted.push(args) },
  '@/lib/school-settings': settings,
})

const schoolWorld = (withGrades = true) => ({
  schools: [{ id: 's', currency: 'CAD', time_zone: 'America/Toronto' }],
  school_grades: withGrades
    ? [
        { id: 'g3', school_id: 's', name: 'Grade 3', sort_order: 1, admission_fee: 450, archived: false },
        { id: 'g4', school_id: 's', name: 'Grade 4', sort_order: 2, admission_fee: null, archived: false },
        { id: 'old', school_id: 's', name: 'Old', sort_order: 3, admission_fee: 100, archived: true },
      ]
    : [],
  students: [],
  invoices: [],
})
const family = { id: 'f', email: 'Parent@Example.com', user_id: 'parent' }
const child = { first_name: 'Mira', last_name: 'Khan', grade_level: null, date_of_birth: null }
const add = (db, gradeId) => addChild.addChildToFamily(db, { schoolId: 's', family, child, gradeId, origin: 'https://app.test' })

test('a child added into a grade with a fee waits for payment and gets an invoice', async () => {
  emailed.length = 0
  const tables = schoolWorld()
  const result = await add(memoryDb(tables), 'g3')
  assert.equal(result.ok, true)
  assert.equal(result.status, 'pending_payment')
  const [student] = tables.students
  assert.equal(student.admission_status, 'pending_payment')
  assert.equal(student.admitted_at, null)
  assert.equal(student.grade_id, 'g3')
  assert.equal(student.grade_level, 'Grade 3')
  const [invoice] = tables.invoices
  assert.equal(invoice.kind, 'admission')
  assert.equal(invoice.student_id, student.id)
  assert.equal(invoice.amount, 450)
  assert.equal(invoice.currency, 'CAD')
  assert.equal(invoice.parent_email, 'parent@example.com')
  assert.equal(invoice.status, 'sent')
  assert.equal(emailed.length, 1, 'a family with a login is emailed the invoice')
  assert.equal(result.invoiceId, invoice.id)
})

test('a child in a free grade is admitted at once and tuition starts', async () => {
  drafted.length = 0
  const tables = schoolWorld()
  const result = await add(memoryDb(tables), 'g4')
  assert.equal(result.status, 'admitted')
  assert.equal(tables.students[0].admission_status, 'admitted')
  assert.ok(tables.students[0].admitted_at)
  assert.equal(tables.invoices.length, 0)
  assert.equal(drafted.length, 1)
})

test('a school without grades admits straight away and keeps the typed grade', async () => {
  const tables = schoolWorld(false)
  const result = await addChild.addChildToFamily(memoryDb(tables), {
    schoolId: 's',
    family,
    child: { ...child, grade_level: '3rd' },
    gradeId: null,
    origin: 'x',
  })
  assert.equal(result.ok, true)
  assert.equal(result.status, 'admitted')
  assert.equal(tables.students[0].grade_level, '3rd')
  assert.equal('admission_status' in tables.students[0], false, 'nothing written before the update')
  assert.equal(tables.invoices.length, 0)
})

test('a school with grades will not add a child without one, or into a removed or unknown grade', async () => {
  for (const gradeId of [null, 'old', 'nope']) {
    const tables = schoolWorld()
    const result = await add(memoryDb(tables), gradeId)
    assert.equal(result.ok, false, String(gradeId))
    assert.equal(result.status, 400)
    assert.equal(tables.students.length, 0)
  }
})

test('a child is never left waiting on a fee that could not be invoiced', async () => {
  const tables = schoolWorld()
  const result = await add(memoryDb(tables, { failInsert: 'invoices' }), 'g3')
  assert.equal(result.ok, false)
  assert.equal(result.status, 500)
  assert.equal(tables.students.length, 0)
})
