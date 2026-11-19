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
const families = loadTypescript(file('src/lib/families.ts'))
const enrollment = loadTypescript(file('src/lib/copilot/enrollment.ts'), { '@/lib/families': families })
const tools = loadTypescript(file('src/lib/copilot/tools.ts'), {
  '@/lib/invoice-coverage': loadTypescript(file('src/lib/invoice-coverage.ts')),
  '@/lib/recurring-billing': loadTypescript(file('src/lib/recurring-billing.ts')),
  '@/lib/billing': billing,
  './enrollment': enrollment,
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
  prepareCopilotEnrollment,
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

test('conversational inquiry "How do I test student login?" explains student access without sample credentials', () => {
  const query = 'How do I test student login?'
  const check = isExplicitActionRequest(query)
  assert.equal(check.isAction, false)

  const reply = buildConversationalResponse(query, mockSchoolContext)
  assert.match(reply, /Student Login/i)
  assert.doesNotMatch(reply, /maya101|TestStudent123/i)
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

  assert.equal(buildScheduleSessionCard(params, mockSchoolContext), undefined)
  const card = buildScheduleSessionCard({ ...params, activityId: '33333333-3333-4333-8333-333333333333' }, mockSchoolContext)
  assert.equal(card.type, 'schedule_session')
  assert.equal(card.title, 'Schedule Learning Session')
  assert.match(card.summary, /Primary Casa/)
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

  assert.equal(buildDraftInvoicesCard(params, mockSchoolContext), undefined)
  const explicit = extractInvoiceParameters(`${command} for parent.lin@example.com`, mockSchoolContext)
  const card = buildDraftInvoicesCard(explicit, mockSchoolContext)
  assert.equal(card.payload.familyId, 'fam-1')
  assert.equal(card.type, 'draft_invoices')
  assert.equal(card.payload.voucherAmount, 650)
  // 1000 - 200 (20%) - 650 = 150
  assert.equal(card.payload.amount, 150)
})

test('enrollment never guesses missing name, parent email, grade, or scholarship amount', () => {
  const command = 'Quick enroll student Maya Lin with Step Up scholarship'
  assert.equal(isExplicitActionRequest(command).actionType, 'quick_enroll')
  assert.equal(extractEnrollParameters(command).parentEmail, '')
  assert.equal(extractEnrollParameters(command).gradeLevel, undefined)
  const result = prepareCopilotEnrollment(command, {
    firstName: 'Maya', lastName: 'Lin', parentEmail: 'invented@doodlepad.ai', gradeLevel: 'Grade 4',
  })
  assert.equal(result.actionCard, undefined)
  assert.match(result.reply, /valid parent or guardian email/)
  assert.match(result.reply, /separately in Billing/)
  assert.equal(prepareCopilotEnrollment('Quick enroll a student with email family@doodlepad.ai', {
    firstName: 'Maya', lastName: 'Lin',
  }).actionCard, undefined)
})

test('enrollment uses user-provided name, email and grade without invented billing parameters', () => {
  const command = 'Enroll student Maya Lin in Grade 4 with parent email Family+admission@doodlepad.ai and Step Up scholarship'
  const result = prepareCopilotEnrollment(command, {
    firstName: 'Another', lastName: 'Student', parentEmail: 'wrong@doodlepad.ai', voucherAmount: 750,
  })
  assert.equal(result.actionCard.type, 'quick_enroll')
  assert.deepEqual(result.actionCard.payload, {
    firstName: 'Maya',
    lastName: 'Lin',
    parentEmail: 'family+admission@doodlepad.ai',
    familyName: 'Lin Family',
    gradeLevel: 'Grade 4',
  })
  assert.match(result.reply, /separately in Billing/)
})

test('enrollment confirmation rejects missing names and reserved example addresses before database access', async () => {
  const execute = loadTypescript(file('src/app/api/ai/copilot/execute/route.ts'), {
    '@/lib/invoice-coverage': loadTypescript(file('src/lib/invoice-coverage.ts')),
    'next/server': { NextResponse: { json: (body, { status = 200 } = {}) => ({ status, body }) } },
    '@/lib/supabase/server': { createClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: 'operator' } } }) } }) },
    '@/lib/supabase/admin': { createAdminClient: () => ({ from: () => assert.fail('Invalid enrollment reached the database') }) },
    '@/lib/auth/roles': { getUserRole: () => 'operator' },
    '@/lib/school-context': { getPrimarySchoolContextForUser: async () => ({ schoolId: 'school' }) },
    '@/lib/school-week': {},
    '@/lib/learning-workflow': {},
    '@/lib/curriculum': {},
    '@/lib/portal-server': {},
    '@/lib/staff': {},
    '@/lib/copilot/enrollment': enrollment,
  })
  for (const payload of [
    { firstName: 'Maya', lastName: 'Lin', parentEmail: 'family@example.com' },
    { firstName: 'Maya', lastName: 'Lin', parentEmail: 'maya.lin@family.example.com' },
    { firstName: 'Maya', parentEmail: 'family@doodlepad.ai' },
    { firstName: 'New', lastName: 'Student', parentEmail: 'family@doodlepad.ai' },
    { firstName: 'Maya', lastName: 'Lin', parentEmail: 'not-an-address' },
  ]) {
    const response = await execute.POST({ json: async () => ({ actionId: 'quick_enroll', payload }) })
    assert.equal(response.status, 400)
  }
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

// ---------------------------------------------------------------------------
// 4. Role-aware identity, capabilities, gratitude, and fallback responses
// ---------------------------------------------------------------------------

test('buildConversationalResponse handles "Who are you?" with punctuation for operator role', () => {
  const queries = ['Who are you?', 'who are you', 'What are you?', 'Who r u?', 'What is your name?', 'Tell me about yourself', 'Introduce yourself']
  for (const q of queries) {
    const reply = buildConversationalResponse(q, mockSchoolContext, undefined, undefined, 'operator')
    assert.match(reply, /I am your Operator Copilot, an AI school co-director for Doodlepad Innovation Microschool/i)
    assert.match(reply, /tuition and voucher balances/i)
    assert.doesNotMatch(reply, /0 active class cohort/i)
    assert.doesNotMatch(reply, /Here is a quick overview/i)
  }
})

test('buildConversationalResponse handles "Who are you?" with punctuation for teacher_guide role', () => {
  const queries = ['Who are you?', 'Who are you?!', 'Introduce yourself']
  for (const q of queries) {
    const reply = buildConversationalResponse(q, mockSchoolContext, undefined, undefined, 'teacher_guide')
    assert.match(reply, /I am your Teacher Copilot, an AI classroom co-guide for Doodlepad Innovation Microschool/i)
    assert.match(reply, /brainstorm studio sessions, plan differentiated inquiry quests/i)
    assert.match(reply, /What would you like to explore today\?/i)
    assert.doesNotMatch(reply, /Here is a quick overview/i)
  }
})

test('buildConversationalResponse handles capabilities questions based on role', () => {
  const opReply = buildConversationalResponse('What can you do?', mockSchoolContext, undefined, undefined, 'operator')
  assert.match(opReply, /I can help you check tuition and voucher balances/i)

  const teacherReply = buildConversationalResponse('How can you help?', mockSchoolContext, undefined, undefined, 'teacher_guide')
  assert.match(teacherReply, /I can help you brainstorm studio sessions/i)
  assert.match(teacherReply, /What would you like to explore today\?/i)

  const helpReply = buildConversationalResponse('help me', mockSchoolContext)
  assert.match(helpReply, /I can help you check tuition/i)
})

test('buildConversationalResponse handles pleasantries and gratitude', () => {
  const thanksReplies = ['Thanks!', 'Thank you', 'awesome', 'great', 'cool', 'perfect', 'sounds good']
  for (const t of thanksReplies) {
    const reply = buildConversationalResponse(t, mockSchoolContext)
    assert.match(reply, /You're very welcome! Let me know if there's anything else you'd like to work on for Doodlepad Innovation Microschool\./i)
  }
})

test('buildConversationalResponse handles "How are you?"', () => {
  const queries = ['How are you?', "How's it going?", 'How are things?']
  for (const q of queries) {
    const reply = buildConversationalResponse(q, mockSchoolContext)
    assert.equal(reply, "I'm doing well, ready to help you with Doodlepad Innovation Microschool! What's on your agenda today?")
  }
})

test('buildConversationalResponse catch-all fallback is collaborative and role-aware, without metric dump', () => {
  const query = 'I am reflecting on our philosophy and community vibes'
  
  const opReply = buildConversationalResponse(query, mockSchoolContext, undefined, undefined, 'operator')
  assert.equal(opReply, "I'm here to partner with you on running Doodlepad Innovation Microschool. We can check tuition and vouchers, review licensing readiness, or plan upcoming sessions. What would you like to tackle?")
  assert.doesNotMatch(opReply, /Here is a quick overview/i)
  assert.doesNotMatch(opReply, /unpaid invoice/i)

  const teacherReply = buildConversationalResponse(query, mockSchoolContext, undefined, undefined, 'teacher_guide')
  assert.equal(teacherReply, "I'm here to support your teaching studio at Doodlepad Innovation Microschool. We can brainstorm hands-on project ideas, draft family updates, or organize upcoming sessions. What's on your mind?")
  assert.doesNotMatch(teacherReply, /Here is a quick overview/i)
  assert.doesNotMatch(teacherReply, /unpaid invoice/i)
})
