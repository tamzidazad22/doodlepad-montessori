import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const billing = loadTypescript(file('src/lib/billing.ts'))
const formTemplates = loadTypescript(file('src/lib/form-templates.ts'))
const familyBillingProfile = loadTypescript(file('src/lib/family-billing-profile.ts'), {
  '@/lib/billing': billing,
})
const tools = loadTypescript(file('src/lib/copilot/tools.ts'), {
  '@/lib/billing': billing,
  '@/lib/form-templates': formTemplates,
  '@/lib/family-billing-profile': familyBillingProfile,
})

const {
  isExplicitActionRequest,
  extractScheduleParameters,
  extractInvoiceParameters,
  extractEnrollParameters,
  buildScheduleSessionCard,
  buildDraftInvoicesCard,
  buildEnrollStudentCard,
  buildSetupCurriculumCard,
  buildDraftFormTemplateCard,
  buildConversationalResponse,
  cleanConversationalText,
} = tools

const mockSchoolContext = {
  schoolId: 'school-doodlepad-1',
  schoolName: 'Doodlepad Innovation Microschool',
  currency: 'USD',
  timeZone: 'America/New_York',
  families: [
    { id: 'fam-1', name: 'Maya Lin Family', email: 'parent.lin@example.com' },
    { id: 'fam-2', name: 'Marcus Rivera Family', email: 'rivera@example.com' },
  ],
  activeClasses: [
    { id: 'class-1', name: 'Primary Casa (Ages 3–6)', studentIds: ['s1'], guideIds: ['g1'] },
    { id: 'class-2', name: 'Elementary Studio (Grades 1–5)', studentIds: ['s2'], guideIds: ['g2'] },
  ],
  curriculumPlans: [
    { id: 'curr-1', title: 'Hands-on Science & Maker Studio', subjectId: 'sci', units: ['Kinetic Energy'] },
  ],
  studentsCount: 14,
  invoicesCount: 8,
  unpaidInvoicesCount: 2,
  unpaidTotal: 450,
}

// ---------------------------------------------------------------------------
// 1. Conversational inquiries: NO premature action cards
// ---------------------------------------------------------------------------

test('conversational inquiry "Can you help me plan a science session?" returns warm ideas with no premature action card', () => {
  const query = 'Can you help me plan a science session?'
  const check = isExplicitActionRequest(query)
  assert.equal(check.isAction, false, 'Should be recognized as a conversational inquiry')

  const reply = buildConversationalResponse(query, mockSchoolContext)
  assert.match(reply, /inquiry studio session/i)
  assert.match(reply, /Kinetic Energy/i)
  assert.match(reply, /Which cohort should we run this/i)
  // Ensure no action card is needed or prematurely attached
})

test('conversational inquiry "How are we doing on tuition?" returns financial summary with no action card', () => {
  const query = 'How are we doing on tuition?'
  const check = isExplicitActionRequest(query)
  assert.equal(check.isAction, false)

  const reply = buildConversationalResponse(query, mockSchoolContext)
  assert.match(reply, /financial and tuition summary/i)
  assert.match(reply, /2 unpaid invoice\(s\) totaling \$450\.00/i)
  assert.match(reply, /state voucher remittance/i)
})

test('conversational inquiry "What are our cohorts?" returns active class list conversationally', () => {
  const query = 'What are our cohorts?'
  const check = isExplicitActionRequest(query)
  assert.equal(check.isAction, false)

  const reply = buildConversationalResponse(query, mockSchoolContext)
  assert.match(reply, /Primary Casa \(Ages 3–6\)/i)
  assert.match(reply, /Elementary Studio/i)
})

test('conversational inquiry "Draft an update for families" drafts a thoughtful warm parent letter', () => {
  const query = 'Draft an update for families'
  const check = isExplicitActionRequest(query)
  assert.equal(check.isAction, false)

  const reply = buildConversationalResponse(query, mockSchoolContext)
  assert.match(reply, /Dear Families/i)
  assert.match(reply, /inspiring week in our learning studios/i)
  assert.match(reply, /The Lead Guide Team/i)
})

test('conversational inquiry "Review licensing readiness" checks checklist without forcing a card', () => {
  const query = 'Review licensing readiness'
  const check = isExplicitActionRequest(query)
  assert.equal(check.isAction, false)

  const reply = buildConversationalResponse(query, mockSchoolContext)
  assert.match(reply, /readiness and licensing assessment/i)
  assert.match(reply, /active class cohort\(s\) configured/i)
})

test('conversational inquiry "How do I test student login?" explains QA steps clearly', () => {
  const query = 'How do I test student login?'
  const check = isExplicitActionRequest(query)
  assert.equal(check.isAction, false)

  const reply = buildConversationalResponse(query, mockSchoolContext)
  assert.match(reply, /test student login in QA/i)
  assert.match(reply, /maya101/i)
  assert.match(reply, /\/login/i)
})

// ---------------------------------------------------------------------------
// 2. Explicit action requests: Card proposed with extracted custom parameters
// ---------------------------------------------------------------------------

test('explicit command "Schedule a Science Workshop for Primary Casa on Tuesday at 10 AM" extracts custom parameters', () => {
  const command = 'Schedule a Science Workshop for Primary Casa on Tuesday at 10 AM'
  const check = isExplicitActionRequest(command)
  assert.equal(check.isAction, true)
  assert.equal(check.actionType, 'schedule_session')

  const params = extractScheduleParameters(command, mockSchoolContext)
  assert.equal(params.title, 'Science Workshop')
  assert.equal(params.classId, 'class-1')
  assert.equal(params.className, 'Primary Casa (Ages 3–6)')

  const scheduledDate = new Date(params.startsAt)
  // Tuesday is day index 2
  assert.equal(scheduledDate.getDay(), 2, 'Scheduled date should be Tuesday')
  assert.equal(scheduledDate.getHours(), 10, 'Scheduled hour should be 10 AM')

  const card = buildScheduleSessionCard(params, mockSchoolContext)
  assert.equal(card.type, 'schedule_session')
  assert.equal(card.title, 'Schedule Learning Session')
  assert.match(card.summary, /Science Workshop/)
  assert.equal(card.payload.classId, 'class-1')
  assert.equal(card.payload.title, 'Science Workshop')
})

test('explicit command "Draft monthly tuition with 20% sliding scale and EEC voucher" extracts custom parameters', () => {
  const command = 'Draft monthly tuition with 20% sliding scale and EEC voucher'
  const check = isExplicitActionRequest(command)
  assert.equal(check.isAction, true)
  assert.equal(check.actionType, 'draft_invoices')

  const params = extractInvoiceParameters(command, mockSchoolContext)
  assert.equal(params.discountType, 'sliding_scale')
  assert.equal(params.discountPercent, 20)
  assert.equal(params.voucherProgram, 'ma_eec')
  assert.equal(params.voucherAmount, 650)

  const card = buildDraftInvoicesCard(params, mockSchoolContext)
  assert.equal(card.type, 'draft_invoices')
  assert.equal(card.payload.voucherAmount, 650)
  // 1000 - 200 (20%) - 650 = 150
  assert.equal(card.payload.amount, 150)
})

test('explicit command "Enroll student Maya Lin in Grade 4 with Florida Step Up scholarship" extracts custom parameters', () => {
  const command = 'Enroll student Maya Lin in Grade 4 with Florida Step Up scholarship'
  const check = isExplicitActionRequest(command)
  assert.equal(check.isAction, true)
  assert.equal(check.actionType, 'quick_enroll')

  const params = extractEnrollParameters(command, mockSchoolContext)
  assert.equal(params.firstName, 'Maya')
  assert.equal(params.lastName, 'Lin')
  assert.equal(params.parentEmail, 'parent.lin@example.com')
  assert.equal(params.gradeLevel, 'Grade 4')
  assert.equal(params.voucherProgram, 'Florida Step Up / PEP Scholarship')
  assert.equal(params.voucherAmount, 750)

  const card = buildEnrollStudentCard(params, mockSchoolContext)
  assert.equal(card.type, 'quick_enroll')
  assert.equal(card.payload.firstName, 'Maya')
  assert.equal(card.payload.lastName, 'Lin')
  assert.equal(card.payload.gradeLevel, 'Grade 4')
  assert.equal(card.payload.voucherAmount, 750)
})

test('explicit command "Set up starter curriculum" triggers setup_curriculum action', () => {
  const command = 'Set up starter curriculum'
  const check = isExplicitActionRequest(command)
  assert.equal(check.isAction, true)
  assert.equal(check.actionType, 'setup_curriculum')

  const card = buildSetupCurriculumCard({}, mockSchoolContext)
  assert.equal(card.type, 'setup_curriculum')
})

test('explicit command "Draft form template for field trip waiver" triggers draft_form_template action', () => {
  const command = 'Draft form template for field trip waiver'
  const check = isExplicitActionRequest(command)
  assert.equal(check.isAction, true)
  assert.equal(check.actionType, 'draft_form_template')

  const card = buildDraftFormTemplateCard({ templateId: 'field-trip-waiver' }, mockSchoolContext)
  assert.equal(card.type, 'draft_form_template')
  assert.match(card.summary, /Field Trip/i)
})

test('explicit command "Summarize this week’s staff hours for payroll" triggers summarize_payroll_hours', () => {
  const command = 'Summarize this week’s staff hours for payroll'
  const check = isExplicitActionRequest(command)
  assert.equal(check.isAction, true)
  assert.equal(check.actionType, 'summarize_payroll_hours')
})

// ---------------------------------------------------------------------------
// 3. Multi-turn explanation and clean text formatting
// ---------------------------------------------------------------------------

test('cleanConversationalText removes markdown headers, bolding, and any rogue characters', () => {
  const raw = '### Proposed Strategy\nHere is **our plan** for the *Primary Casa* studio.'
  const cleaned = cleanConversationalText(raw)
  assert.equal(cleaned, 'Proposed Strategy\nHere is our plan for the Primary Casa studio.')
})

test('buildConversationalResponse explains active action card on follow-up question', () => {
  const activeCard = {
    id: 'schedule_session',
    type: 'schedule_session',
    title: 'Schedule Learning Session',
    summary: 'Science Workshop · Tuesday 10:00 AM',
    confirmLabel: 'Confirm & Schedule Session',
  }

  const reply = buildConversationalResponse('What does this do?', mockSchoolContext, activeCard)
  assert.match(reply, /learning session scheduling card/i)
  assert.match(reply, /Confirm & Schedule Session/i)
})
