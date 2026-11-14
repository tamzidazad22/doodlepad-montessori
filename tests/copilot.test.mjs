import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const billing = loadTypescript(file('src/lib/billing.ts'))
const tools = loadTypescript(file('src/lib/copilot/tools.ts'), {
  '@/lib/billing': billing,
})

const {
  buildDraftInvoicesCard,
  buildSetupCurriculumCard,
  buildScheduleSessionCard,
  buildEnrollStudentCard,
  buildQueryResponse,
} = tools

const mockContext = {
  schoolId: 'school-123',
  schoolName: 'Sage Montessori School',
  currency: 'USD',
  families: [
    { id: 'fam-1', name: 'Stanford Family', email: 'ed@sage.org' },
    { id: 'fam-2', name: 'Stone Family', email: 'katelynn@everroot.com' },
  ],
  activeClasses: [
    { id: 'class-1', name: 'Primary Casa (Ages 3–6)' },
    { id: 'class-2', name: 'Foundational Literacy Tutoring (Grades 1–2 Skills)' },
  ],
  curriculumPlans: [
    { id: 'curr-1', name: 'Interdisciplinary Inquiry' },
  ],
  studentsCount: 9,
  invoicesCount: 12,
  unpaidInvoicesCount: 2,
  unpaidTotal: 300,
}

test('buildDraftInvoicesCard generates itemized preview for sliding-scale and voucher targets', () => {
  const card = buildDraftInvoicesCard(
    {
      familyId: 'fam-1',
      title: 'November 2026 Core Tuition',
      dueDate: '2026-11-20',
      baseTuition: 1000,
      discountType: 'sliding_scale',
      discountPercent: 20,
      discountLabel: 'Tier 2 Sliding-Scale (20%)',
      voucherAmount: 650,
      voucherProgram: 'ma_eec',
      voucherName: 'Massachusetts EEC Voucher',
      voucherReference: 'EEC-MASS-441',
    },
    mockContext,
  )

  assert.equal(card.type, 'draft_invoices')
  assert.equal(card.title, 'Draft Tuition Invoices')
  assert.match(card.summary, /November 2026 Core Tuition/)
  assert.match(card.summary, /\$150\.00/)
  assert.equal(card.confirmLabel, 'Confirm & Send Invoices')
  assert.equal(card.payload.amount, 150)
  assert.equal(card.payload.voucherAmount, 650)
  assert.equal(card.successHref, '/billing')
})

test('buildSetupCurriculumCard provisions inquiry starter structure for Everroot / Sage', () => {
  const card = buildSetupCurriculumCard(
    {
      subjectName: 'Interdisciplinary Inquiry',
      planTitle: 'Theme: How Energy Shapes Power',
      unitTitles: ['Inquiry Launch', 'Community Exploration', 'Synthesis Project'],
    },
    mockContext,
  )

  assert.equal(card.type, 'setup_curriculum')
  assert.equal(card.title, 'Set Up Starter Curriculum Plan')
  assert.match(card.summary, /Interdisciplinary Inquiry/)
  assert.equal(card.confirmLabel, 'Create Starter Curriculum')
  assert.equal(card.payload.subjectName, 'Interdisciplinary Inquiry')
  assert.equal(card.successHref, '/sessions')
})

test('buildScheduleSessionCard provisions cross-grade tutoring or homeroom sessions', () => {
  const card = buildScheduleSessionCard(
    {
      className: 'Foundational Literacy Tutoring',
      title: 'Phonemic Awareness & Orton-Gillingham Decode',
      startsAt: '2026-11-18T14:00:00Z',
      durationMinutes: 60,
    },
    mockContext,
  )

  assert.equal(card.type, 'schedule_session')
  assert.equal(card.title, 'Schedule Learning Session')
  assert.match(card.summary, /Phonemic Awareness/)
  assert.equal(card.payload.classId, 'class-2')
  assert.equal(card.successHref, '/sessions')
})

test('buildEnrollStudentCard configures sliding scale profile and family record', () => {
  const card = buildEnrollStudentCard(
    {
      familyName: 'Vekaria Family',
      parentEmail: 'raj@abcmontessori.com',
      firstName: 'Aria',
      lastName: 'Vekaria',
      gradeLevel: 'Grade 1',
      slidingScaleTier: 'Tier 1 (Full)',
    },
    mockContext,
  )

  assert.equal(card.type, 'quick_enroll')
  assert.equal(card.title, 'Quick Enroll Student')
  assert.match(card.summary, /Aria Vekaria/)
  assert.equal(card.confirmLabel, 'Confirm Enrollment')
  assert.equal(card.payload.firstName, 'Aria')
  assert.equal(card.payload.lastName, 'Vekaria')
  assert.equal(card.successHref, '/families')
})

test('buildQueryResponse provides structured operational status', () => {
  const res = buildQueryResponse(
    {
      intent: 'overview',
      notes: 'Testing overview',
    },
    mockContext,
  )

  assert.match(res.message, /Sage Montessori School Overview/)
  assert.match(res.message, /Active Cohorts & Classes/)
  assert.match(res.message, /Enrolled Families/)
})
