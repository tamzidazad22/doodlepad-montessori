// Starter parent-form templates for microschools (Epic 6.1) and the 1-click
// post-admission onboarding plan (Epic 6.3). Everything here is pure and
// framework-free so it can be unit-tested and reused on the server or client.

import { EOI_CORE_FIELDS } from '@/lib/enrolment'

export type StarterFormCategory = 'health' | 'liability' | 'consent' | 'billing' | 'inquiry'

export type StarterFormTemplate = {
  /** Stable identifier used in URLs and lookups. */
  id: string
  /** Operator-facing form title (also what parents see). */
  title: string
  /** Short explanation of why the school collects this form. */
  description: string
  category: StarterFormCategory
  /** One field per entry — mirrors the newline-delimited fields the create-form API expects. */
  fields: string[]
}

/**
 * Expression of interest / inquiry template for prospective families before application.
 */
export const EXPRESSION_OF_INTEREST_TEMPLATE: StarterFormTemplate = {
  id: 'expression-of-interest',
  title: 'Expression of Interest / Inquiry Form',
  description:
    'Lightweight intake form for prospective families to share child details and ask questions before applying.',
  category: 'inquiry',
  fields: [
    'Child first name',
    'Child last name',
    'Child date of birth',
    'Parent / guardian full name',
    'Email address',
    'Phone number',
    'Target start date',
    'Notes, questions, or learning goals',
  ],
}

/**
 * Dynamic audit template for collecting only the student and family details
 * that are missing from the school's records.
 */
export const MISSING_INFO_TEMPLATE: StarterFormTemplate = {
  id: 'missing-information',
  title: 'Missing Student / Family Information Request',
  description:
    'Dynamic audit form that detects missing profile, medical, contact, or guardian records for a student/family and adapts to ask only for what is missing. Submissions directly update student and family records.',
  category: 'health',
  fields: [
    'Student date of birth',
    'Known allergies (food, environmental, medication)',
    'Dietary restrictions or considerations',
    'Pediatrician name & phone number',
    'Emergency contact 1 — name, relationship & phone',
    'Emergency contact 2 — name, relationship & phone',
    'Home address',
    'Secondary parent / guardian name & phone',
    'I consent to emergency medical treatment if a parent cannot be reached (type "I consent")',
  ],
}

/**
 * The starter paperwork essentials every microschool (e.g. ABC Montessori,
 * Sage Montessori) needs on file before a child starts. Operators can 1-click
 * pre-fill the create-form modal from any of these.
 */
export const STARTER_FORM_TEMPLATES: StarterFormTemplate[] = [
  {
    id: 'medical-emergency',
    title: 'Medical, Allergy & Emergency Contact Form',
    description:
      'Allergies, medications, pediatrician, and two emergency contacts the school must have on file before a child attends.',
    category: 'health',
    fields: [
      'Student full name',
      'Student date of birth',
      'Known allergies (food, environmental, medication)',
      'EpiPen / rescue medication carried? If yes, where is it kept?',
      'Daily medications & dosage administered during school hours',
      'Pediatrician name & phone number',
      'Preferred hospital / urgent care',
      'Emergency contact 1 — name, relationship & phone',
      'Emergency contact 2 — name, relationship & phone',
      'I consent to emergency medical treatment if a parent cannot be reached (type "I consent")',
      'Parent / guardian signature & date',
    ],
  },
  {
    id: 'field-trip-waiver',
    title: 'Walking & Community Field Trip Liability Waiver',
    description:
      'Blanket authorization for supervised walking excursions and local community field trips throughout the year.',
    category: 'liability',
    fields: [
      'Student full name',
      'Parent / guardian name',
      'I authorize my child to participate in supervised walking & community field trips (type "I authorize")',
      'Acknowledgement that children travel on foot or by arranged transport',
      'Emergency contact & phone reachable during trips',
      'Known mobility, medical, or behavioral considerations for outings',
      'Parent / guardian signature & date',
    ],
  },
  {
    id: 'media-release',
    title: 'Photo, Portfolio & Media Release Consent',
    description:
      'Granular consent for how a child’s photos and learning portfolio may be used by the school.',
    category: 'consent',
    fields: [
      'Student full name',
      'Parent / guardian name',
      'Consent for classroom & learning portfolio photos (Yes / No)',
      'Consent for use on the school website & social media (Yes / No)',
      'Consent for newsletters & marketing materials (Yes / No)',
      'Any restrictions or notes on media use',
      'Parent / guardian signature & date',
    ],
  },
  {
    id: 'state-voucher-consent',
    title: 'State Childcare Voucher / ESA Split-Pay Authorization',
    description:
      'Authorizes the school to bill a state program (MA EEC / FL Step Up PEP) directly while the family pays only the remaining copay.',
    category: 'billing',
    fields: [
      'Student full name',
      'Parent / guardian name',
      'Voucher / ESA program (MA EEC, FL Step Up PEP, FL FES-UA, or Other)',
      'Case or authorization reference number',
      'Authorized monthly voucher / ESA amount',
      'I authorize the school to submit split-pay remittance claims on my behalf (type "I authorize")',
      'Parent / guardian signature & date',
    ],
  },
  MISSING_INFO_TEMPLATE,
]

/**
 * All form templates available in the library, including pre-application inquiries and
 * post-admission onboarding essentials.
 */
export const ALL_FORM_TEMPLATES: StarterFormTemplate[] = [
  EXPRESSION_OF_INTEREST_TEMPLATE,
  ...STARTER_FORM_TEMPLATES,
]

/** Looks up a template by its stable id. */
export function getStarterTemplateById(id: string): StarterFormTemplate | undefined {
  return ALL_FORM_TEMPLATES.find((template) => template.id === id)
}

export type MissingFormsStudent = { id: string; name?: string | null }

/** A record that some template has been submitted for some student. */
export type MissingFormsSubmission = { studentId: string; templateKey: string }

export type StudentFormStatus = {
  studentId: string
  studentName: string
  submitted: string[]
  missing: string[]
  complete: boolean
}

export type MissingFormsSummary = {
  totalStudents: number
  requiredKeys: string[]
  /** students × required templates. */
  totalRequired: number
  totalSubmitted: number
  totalMissing: number
  /** 0–100, rounded. 100 when nothing is required. */
  completionPercent: number
  /** Students who still owe at least one required form. */
  outstandingStudents: StudentFormStatus[]
  byStudent: StudentFormStatus[]
  /** Required template key → how many students are still missing it. */
  missingByTemplate: Record<string, number>
}

/**
 * Summarizes which required starter forms are still outstanding across the
 * roster. Pure and order-stable so it can back both the Copilot tool and the
 * operator UI.
 */
export function computeMissingFormsSummary(
  students: MissingFormsStudent[],
  submissions: MissingFormsSubmission[],
  requiredTemplateKeys: string[],
): MissingFormsSummary {
  const requiredKeys = [...new Set(requiredTemplateKeys)]
  const submittedByStudent = new Map<string, Set<string>>()
  for (const sub of submissions) {
    const set = submittedByStudent.get(sub.studentId) ?? new Set<string>()
    set.add(sub.templateKey)
    submittedByStudent.set(sub.studentId, set)
  }

  const missingByTemplate: Record<string, number> = Object.fromEntries(
    requiredKeys.map((key) => [key, 0]),
  )

  const byStudent: StudentFormStatus[] = students.map((student) => {
    const has = submittedByStudent.get(student.id) ?? new Set<string>()
    const submitted = requiredKeys.filter((key) => has.has(key))
    const missing = requiredKeys.filter((key) => !has.has(key))
    for (const key of missing) missingByTemplate[key] += 1
    return {
      studentId: student.id,
      studentName: (student.name || '').trim() || 'Unnamed student',
      submitted,
      missing,
      complete: missing.length === 0,
    }
  })

  const totalRequired = students.length * requiredKeys.length
  const totalMissing = byStudent.reduce((sum, s) => sum + s.missing.length, 0)
  const totalSubmitted = totalRequired - totalMissing

  return {
    totalStudents: students.length,
    requiredKeys,
    totalRequired,
    totalSubmitted,
    totalMissing,
    completionPercent: totalRequired === 0 ? 100 : Math.round((totalSubmitted / totalRequired) * 100),
    outstandingStudents: byStudent.filter((s) => !s.complete),
    byStudent,
    missingByTemplate,
  }
}

export type OnboardingActionTarget = 'forms' | 'billing' | 'families' | 'copilot'

export type OnboardingChecklistItem = {
  id: string
  title: string
  description: string
  actionLabel: string
  href: string
  target: OnboardingActionTarget
}

export type PostAdmissionOnboardingPlan = {
  applicantName: string
  parentEmail: string
  gradeLabel: string
  startDate: string
  headline: string
  items: OnboardingChecklistItem[]
}

/**
 * Builds the 1-click post-admission checklist shown when an operator admits an
 * applicant: assign the starter forms, create the student & family
 * profile, and draft the first (prorated or monthly) tuition invoice.
 */
export function buildPostAdmissionOnboardingPlan(params: {
  applicantName: string
  parentEmail: string
  gradeLabel?: string
  startDate?: string
}): PostAdmissionOnboardingPlan {
  const applicantName = params.applicantName.trim() || 'New student'
  const parentEmail = params.parentEmail.trim().toLowerCase()
  const gradeLabel = (params.gradeLabel || '').trim() || 'Multi-age studio'
  const startDate = (params.startDate || '').trim()

  const startsMidMonth = isMidMonthStart(startDate)
  const invoiceDescription = startsMidMonth
    ? `Draft a prorated first-month invoice from the ${formatStartDate(startDate)} start date, then monthly tuition going forward.`
    : 'Draft the first monthly tuition invoice (with any sliding-scale or voucher split-pay).'

  return {
    applicantName,
    parentEmail,
    gradeLabel,
    startDate,
    headline: `Onboard ${applicantName} into ${gradeLabel}`,
    items: [
      {
        id: 'assign-forms',
        title: `Assign ${STARTER_FORM_TEMPLATES.length} starter parent forms`,
        description:
          'Send the medical/emergency, field-trip waiver, media release, and voucher split-pay forms to the family.',
        actionLabel: 'Open Forms',
        href: '/forms',
        target: 'forms',
      },
      {
        id: 'create-profile',
        title: 'Create student & family profile',
        description: `Add ${applicantName}${parentEmail ? ` (parent ${parentEmail})` : ''} and provision parent-portal access.`,
        actionLabel: 'Open Families',
        href: '/families',
        target: 'families',
      },
      {
        id: 'draft-invoice',
        title: startsMidMonth ? 'Draft prorated / monthly tuition invoice' : 'Draft monthly tuition invoice',
        description: invoiceDescription,
        actionLabel: 'Open Billing',
        href: '/billing',
        target: 'billing',
      },
    ],
  }
}

function isMidMonthStart(startDate: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate)) return false
  return Number(startDate.slice(8, 10)) > 1
}

function formatStartDate(startDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate)) return startDate
  const date = new Date(`${startDate}T00:00:00Z`)
  if (Number.isNaN(date.getTime())) return startDate
  return date.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
}
