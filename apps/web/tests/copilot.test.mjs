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
  buildDraftInvoicesCard,
  buildSetupCurriculumCard,
  buildScheduleSessionCard,
  buildEnrollStudentCard,
  buildDraftFormTemplateCard,
  buildMissingFormsResponse,
  buildPayrollSummaryCard,
  buildQueryResponse,
  cleanConversationalText,
  buildConversationalResponse,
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

test('buildDraftInvoicesCard auto-applies sliding-scale discount from saved FamilyBillingProfile', () => {
  const serializedProfile = familyBillingProfile.serializeFamilyBillingProfile({
    tier: 'tier_3',
    discountPercent: 50,
    voucherProgram: 'none',
  })

  const contextWithProfile = {
    ...mockContext,
    families: [
      {
        id: 'fam-sliding',
        name: 'Sliding Scale Family',
        email: 'sliding@test.org',
        notes: serializedProfile,
      },
    ],
  }

  // Notice: no explicit discountType or discountPercent passed in prompt/params
  const card = buildDraftInvoicesCard(
    {
      familyId: 'fam-sliding',
      title: 'December 2026 Core Tuition',
      baseTuition: 1200,
    },
    contextWithProfile,
  )

  // 1200 - 50% discount = $600 parent balance
  assert.equal(card.payload.amount, 600)
  assert.match(card.summary, /\$600\.00/)
  const discountEntry = card.breakdown.find((b) => b.label.includes('Tier 3') || b.label.includes('Sliding-Scale'))
  assert.ok(discountEntry, 'Breakdown includes sliding scale discount line')
  assert.equal(discountEntry.value, '-$600.00')
})

test('buildDraftInvoicesCard auto-applies state voucher coverage from saved FamilyBillingProfile', () => {
  const serializedProfile = familyBillingProfile.serializeFamilyBillingProfile({
    tier: 'tier_1_full',
    voucherProgram: 'fl_step_up_pep',
    voucherCaseNumber: 'PEP-2026-99',
    monthlyVoucherAmount: 500,
  })

  const contextWithProfile = {
    ...mockContext,
    families: [
      {
        id: 'fam-voucher',
        name: 'Voucher Co-Pay Family',
        email: 'voucher@test.org',
        notes: serializedProfile,
      },
    ],
  }

  // Notice: no explicit voucherProgram or voucherAmount passed
  const card = buildDraftInvoicesCard(
    {
      familyId: 'fam-voucher',
      title: 'December 2026 Core Tuition',
      baseTuition: 1000,
    },
    contextWithProfile,
  )

  // 1000 - 500 voucher credit = $500 parent due
  assert.equal(card.payload.amount, 500)
  assert.equal(card.payload.voucherAmount, 500)
  assert.equal(card.payload.voucherProgram, 'fl_step_up_pep')
  assert.equal(card.payload.voucherReference, 'PEP-2026-99')
  const voucherEntry = card.breakdown.find((b) => b.label.includes('Florida Step Up') || b.label.includes('PEP'))
  assert.ok(voucherEntry, 'Breakdown includes Florida Step Up voucher deduction')
  assert.equal(voucherEntry.value, '-$500.00')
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
      classId: 'class-2',
      activityId: '33333333-3333-4333-8333-333333333333',
      title: 'Phonemic Awareness & Orton-Gillingham Decode',
      startsAt: '2026-11-18T14:00:00Z',
      durationMinutes: 60,
    },
    mockContext,
  )

  assert.equal(card.type, 'schedule_session')
  assert.equal(card.title, 'Schedule Learning Session')
  assert.match(card.summary, /Foundational Literacy Tutoring/)
  assert.equal(card.payload.classId, 'class-2')
  assert.equal(card.successHref, '/sessions')
})

test('buildEnrollStudentCard previews student and family details', () => {
  const card = buildEnrollStudentCard(
    {
      familyName: 'Vekaria Family',
      parentEmail: 'raj@abcmontessori.com',
      firstName: 'Aria',
      lastName: 'Vekaria',
      gradeLevel: 'Grade 1',
    },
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
  assert.equal(buildQueryResponse('invoices', mockContext).actionCard, undefined)
})

test('buildDraftFormTemplateCard pre-fills a starter parent form template', () => {
  const card = buildDraftFormTemplateCard({ templateId: 'state-voucher-consent' }, mockContext)

  assert.equal(card.type, 'draft_form_template')
  assert.equal(card.title, 'Draft Parent Form')
  assert.match(card.summary, /State Childcare Voucher/)
  assert.equal(card.confirmLabel, 'Create & Publish Form')
  assert.equal(card.payload.templateId, 'state-voucher-consent')
  assert.ok(Array.isArray(card.payload.fields) && card.payload.fields.length >= 5)
  assert.equal(card.payload.status, 'published')
  assert.equal(card.successHref, '/forms')
})

test('buildDraftFormTemplateCard falls back to the first template for unknown ids', () => {
  const card = buildDraftFormTemplateCard({ templateId: 'nope' }, mockContext)
  assert.equal(card.payload.templateId, 'medical-emergency')
})

test('buildMissingFormsResponse summarizes outstanding forms and offers a draft card', () => {
  const context = {
    ...mockContext,
    students: [
      { id: 's1', name: 'Aria Vekaria' },
      { id: 's2', name: 'Maya Lin' },
    ],
    formSubmissions: [
      { studentId: 's1', templateKey: 'medical-emergency' },
    ],
  }

  const res = buildMissingFormsResponse(context)
  assert.match(res.message, /Missing Parent Forms/)
  assert.match(res.message, /Students tracked\*\*: 2/)
  assert.match(res.message, /Aria Vekaria/)
  // A draft action card is offered because forms are outstanding.
  assert.ok(res.actionCard)
  assert.equal(res.actionCard.type, 'draft_form_template')
})

test('buildMissingFormsResponse handles an empty roster gracefully', () => {
  const res = buildMissingFormsResponse(mockContext)
  assert.match(res.message, /No enrolled students yet/)
  assert.ok(res.actionCard)
})

test('buildPayrollSummaryCard totals weekly staff hours and estimated gross pay', () => {
  const card = buildPayrollSummaryCard(
    {
      weekLabel: 'the week of 2026-11-09',
      staff: [
        { name: 'Ms. Rivera', role: 'Lead Guide', hours: 30, hourlyRate: 40 },
        { name: 'Mr. Chen', role: 'Guide', hours: 20 }, // uses default $35
      ],
    },
    mockContext,
  )

  assert.equal(card.type, 'summarize_payroll_hours')
  assert.equal(card.title, 'Weekly Staff Hours & Payroll')
  // 30*40 + 20*35 = 1200 + 700 = 1900; 50 total hours.
  assert.equal(card.payload.totalHours, 50)
  assert.equal(card.payload.totalGross, 1900)
  assert.match(card.summary, /50\.00 teaching hours/)
  assert.ok(card.breakdown.some((b) => b.label === 'Estimated gross pay' && b.value.includes('1900.00')))
  assert.equal(card.successHref, '/staff')
})

test('buildPayrollSummaryCard handles a week with no recorded hours', () => {
  const card = buildPayrollSummaryCard({ staff: [] }, mockContext)
  assert.equal(card.payload.totalHours, 0)
  assert.match(card.summary, /No staff teaching hours recorded/)
})

test('cleanConversationalText strips markdown headers, asterisks, and sparkle tokens', () => {
  const raw = '### 🏫 Welcome to **School**! ✨ Click *here* for `help`.'
  const cleaned = cleanConversationalText(raw)
  assert.equal(cleaned, 'Welcome to School!  Click here for help.')
  assert.doesNotMatch(cleaned, /###|\*\*|\*|`|✨/)
})

test('buildConversationalResponse answers greetings conversationally', () => {
  const reply = buildConversationalResponse('hi copilot', mockContext)
  assert.match(reply, /Hello! I am your Operator Copilot/)
  assert.doesNotMatch(reply, /###|\*\*|✨/)
})

test('buildConversationalResponse explains active action card on "what is that?" follow-up', () => {
  const card = buildDraftInvoicesCard(
    { familyId: 'fam-1', title: 'Monthly Tuition', baseTuition: 1000 },
    mockContext,
  )
  const reply = buildConversationalResponse('what is that?', mockContext, card)
  assert.match(reply, /That is a draft to issue tuition invoices for your families/)
  assert.match(reply, /Confirm & Send Invoices/)
  assert.doesNotMatch(reply, /###|\*\*|✨/)
})

test('buildConversationalResponse handles "what is that?" with no card gracefully', () => {
  const reply = buildConversationalResponse('what is that?', mockContext, undefined)
  assert.match(reply, /I do not see an active action card right now/)
})

test('buildConversationalResponse answers unpaid invoices query in natural conversational sentence', () => {
  const reply = buildConversationalResponse('how many unpaid invoices?', mockContext)
  assert.match(reply, /2 unpaid invoice\(s\) totaling \$300\.00/)
  assert.doesNotMatch(reply, /###|\*\*|✨/)
})

test('buildConversationalResponse answers parameter change inquiries politely', () => {
  const reply = buildConversationalResponse('change the time please', mockContext)
  assert.match(reply, /To change the time or details/)
})

