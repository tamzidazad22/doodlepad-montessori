#!/usr/bin/env node
// Everroot Academy seed script.
// Creates a fully-populated school for operator tamzidazad2@gmail.com.
//
// Usage:
//   node scripts/seed-everroot.mjs             dry run (default): prints plan, no network
//   node scripts/seed-everroot.mjs --apply     create everything
//   node scripts/seed-everroot.mjs --remove    delete the Everroot school and all its data

import { readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'
import pg from 'pg'

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------

const OPERATOR_ID = '988bdd67-b35a-43d3-b01e-deeda9232ace'
const OPERATOR_EMAIL = 'tamzidazad2@gmail.com'
const SCHOOL_NAME = 'Everroot Academy'

// ---------------------------------------------------------------------------
// Env
// ---------------------------------------------------------------------------

function loadEnv(path) {
  const out = {}
  let text
  try { text = readFileSync(path, 'utf8') } catch { return out }
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/.exec(line)
    if (!m || line.trim().startsWith('#')) continue
    out[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2')
  }
  return out
}

// ---------------------------------------------------------------------------
// Deterministic IDs (sha1 v5-style)
// ---------------------------------------------------------------------------

import { createHash } from 'node:crypto'

function stableId(key) {
  const h = createHash('sha1').update(`everroot-seed/v1/${key}`).digest()
  h[6] = (h[6] & 0x0f) | 0x50
  h[8] = (h[8] & 0x3f) | 0x80
  const x = h.subarray(0, 16).toString('hex')
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20, 32)}`
}

// ---------------------------------------------------------------------------
// IDs
// ---------------------------------------------------------------------------

const IDS = {
  school: stableId('school'),
  // Staff
  katelynn: stableId('staff:katelynn'),
  tamzid: stableId('staff:tamzid'),
  // Families (12)
  vance: stableId('family:vance'),
  lin: stableId('family:lin'),
  cruz: stableId('family:cruz'),
  hayes: stableId('family:hayes'),
  reed: stableId('family:reed'),
  bennett: stableId('family:bennett'),
  morales: stableId('family:morales'),
  patel: stableId('family:patel'),
  taylor: stableId('family:taylor'),
  jackson: stableId('family:jackson'),
  washington: stableId('family:washington'),
  chen: stableId('family:chen'),
  // Students (12)
  leo: stableId('student:leo'),
  maya: stableId('student:maya'),
  samira: stableId('student:samira'),
  ethan: stableId('student:ethan'),
  jordan: stableId('student:jordan'),
  chloe: stableId('student:chloe'),
  lucas: stableId('student:lucas'),
  noah: stableId('student:noah'),
  olivia: stableId('student:olivia'),
  liam: stableId('student:liam'),
  aaliyah: stableId('student:aaliyah'),
  kai: stableId('student:kai'),
  // Grades
  g3: stableId('grade:g3'),
  g4: stableId('grade:g4'),
  g5: stableId('grade:g5'),
  g6: stableId('grade:g6'),
  g7: stableId('grade:g7'),
  g8: stableId('grade:g8'),
  // Classes
  studio35: stableId('class:studio35'),
  studio68: stableId('class:studio68'),
  tutorLit: stableId('class:tutor_literacy'),
  tutorMath: stableId('class:tutor_math'),
  friday: stableId('class:friday'),
  // Gradebook skills
  skOgDecode: stableId('skill:og_decode'),
  skInqReason: stableId('skill:inq_reason'),
  skCommAudit: stableId('skill:comm_audit'),
  skMathModel: stableId('skill:math_model'),
  skDigCit: stableId('skill:dig_cit'),
  // Newsletters
  newsletter1: stableId('newsletter:energy'),
  // Whiteboard
  wb1: stableId('wb:accessibility_audit'),
  wb2: stableId('wb:energy_systems'),
}

// ---------------------------------------------------------------------------
// Module visibility (all 12 legacy modules + key submodules + onboarding)
// ---------------------------------------------------------------------------

const MODULE_VISIBILITY = {
  portfolios: true,
  curriculum: true,
  gradebook: true,
  daily_care: false,
  health_safety: true,
  attendance: true,
  scheduling: true,
  billing: true,
  vouchers_esa: true,
  feed: true,
  communication: true,
  forms: true,
  school_model: 'hybrid_microschool',
  onboarding_completed_at: new Date().toISOString(),
  // Submodules
  'curriculum.weekly_themes': true,
  'curriculum.whiteboard_studio': true,
  'gradebook.academic_grading': true,
  'newsletters.block_editor': true,
  'newsletters.distribution': true,
  'feed.classroom_moments': true,
  'communication.direct_messaging': true,
  'communication.broadcast_alerts': true,
  'billing.tuition_invoicing': true,
  'billing.online_payments': true,
  'billing.receipts_ledger': true,
  'attendance.student_roster': true,
  'staff.timeclock_timesheets': true,
  'payroll.wages_compensation': true,
}

// ---------------------------------------------------------------------------
// Data definitions
// ---------------------------------------------------------------------------

const NOW = new Date()
const TODAY = NOW.toISOString().slice(0, 10)

// Monday of current week
function mondayOf(dateStr) {
  const d = new Date(`${dateStr}T00:00:00Z`)
  const dow = d.getUTCDay()
  const diff = (dow + 6) % 7
  const mon = new Date(d.getTime() - diff * 86400000)
  return mon.toISOString().slice(0, 10)
}
function addDays(dateStr, n) {
  const d = new Date(`${dateStr}T00:00:00Z`)
  return new Date(d.getTime() + n * 86400000).toISOString().slice(0, 10)
}

const THIS_MONDAY = mondayOf(TODAY)
const NEXT_MONDAY = addDays(THIS_MONDAY, 7)
const PREV_MONTH_1 = (() => {
  const [y, m] = TODAY.split('-').map(Number)
  return m === 1 ? `${y - 1}-12-01` : `${y}-${String(m - 1).padStart(2, '0')}-01`
})()
const TWO_MONTHS_AGO_1 = (() => {
  const [y, m] = TODAY.split('-').map(Number)
  const pm = m <= 2 ? m + 10 : m - 2
  const py = m <= 2 ? y - 1 : y
  return `${py}-${String(pm).padStart(2, '0')}-01`
})()
const CURRENT_MONTH_1 = `${TODAY.slice(0, 7)}-01`
const NEXT_MONTH_15 = (() => {
  const [y, m] = TODAY.split('-').map(Number)
  const nm = m === 12 ? 1 : m + 1
  const ny = m === 12 ? y + 1 : y
  return `${ny}-${String(nm).padStart(2, '0')}-15`
})()

const SCHOOL_ROW = {
  id: IDS.school,
  name: SCHOOL_NAME,
  philosophy: 'Empowerment, inquiry, and community. Hybrid multi-age microschool for neurodivergent learners.',
  operator_id: OPERATOR_ID,
  time_zone: 'America/New_York',
  currency: 'USD',
  monthly_fee: 950,
  recurring_enabled: true,
  invoice_reminders: false,
  invoice_generation_day: 1,
  contact_email: 'katelynn@everrootacademy.org',
  website: 'https://everrootacademy.org',
  module_visibility: MODULE_VISIBILITY,
  setup_class_count: 5,
}

const GRADES = [
  { id: IDS.g3, name: 'Grade 3', sort_order: 1 },
  { id: IDS.g4, name: 'Grade 4', sort_order: 2 },
  { id: IDS.g5, name: 'Grade 5', sort_order: 3 },
  { id: IDS.g6, name: 'Grade 6', sort_order: 4 },
  { id: IDS.g7, name: 'Grade 7', sort_order: 5 },
  { id: IDS.g8, name: 'Grade 8', sort_order: 6 },
]

const STAFF = [
  {
    id: IDS.katelynn,
    school_id: IDS.school,
    user_id: null,
    name: 'Katelynn Stone',
    email: 'katelynn.stone@everrootacademy.org',
    role: 'teacher_guide',
    status: 'active',
  },
  {
    id: IDS.tamzid,
    school_id: IDS.school,
    user_id: OPERATOR_ID,
    name: 'Tamzid Azad',
    email: OPERATOR_EMAIL,
    role: 'teacher_guide',
    status: 'active',
  },
]

const FAMILIES = [
  // Enrolled
  { id: IDS.vance, name: 'Vance Family', email: 'vance.family@example.com', status: 'active' },
  { id: IDS.lin, name: 'Lin Family', email: 'lin.family@example.com', status: 'active' },
  { id: IDS.cruz, name: 'Cruz Family', email: 'cruz.family@example.com', status: 'active' },
  { id: IDS.hayes, name: 'Hayes Family', email: 'hayes.family@example.com', status: 'active' },
  { id: IDS.reed, name: 'Reed Family', email: 'reed.family@example.com', status: 'active' },
  { id: IDS.bennett, name: 'Bennett Family', email: 'bennett.family@example.com', status: 'active' },
  { id: IDS.morales, name: 'Morales Family', email: 'morales.family@example.com', status: 'active' },
  { id: IDS.patel, name: 'Patel Family', email: 'patel.family@example.com', status: 'active' },
  { id: IDS.taylor, name: 'Taylor Family', email: 'taylor.family@example.com', status: 'active' },
  // Prospective / inquiry
  { id: IDS.jackson, name: 'Jackson Family', email: 'jackson.family@example.com', status: 'active' },
  { id: IDS.washington, name: 'Washington Family', email: 'washington.family@example.com', status: 'active' },
  { id: IDS.chen, name: 'Chen Family', email: 'chen.family@example.com', status: 'active' },
]

const STUDENTS = [
  // Grade 3–5 enrolled
  {
    id: IDS.leo, school_id: IDS.school, family_id: IDS.vance,
    first_name: 'Leo', last_name: 'Vance', grade_level: 'Grade 3', grade_id: IDS.g3,
    parent_email: 'vance.family@example.com', status: 'active',
    admission_status: 'admitted', admitted_at: new Date(NOW.getTime() - 60 * 86400000).toISOString(),
  },
  {
    id: IDS.maya, school_id: IDS.school, family_id: IDS.lin,
    first_name: 'Maya', last_name: 'Lin', grade_level: 'Grade 4', grade_id: IDS.g4,
    parent_email: 'lin.family@example.com', status: 'active',
    admission_status: 'admitted', admitted_at: new Date(NOW.getTime() - 60 * 86400000).toISOString(),
  },
  {
    id: IDS.samira, school_id: IDS.school, family_id: IDS.cruz,
    first_name: 'Samira', last_name: 'Cruz', grade_level: 'Grade 4', grade_id: IDS.g4,
    parent_email: 'cruz.family@example.com', status: 'active',
    admission_status: 'admitted', admitted_at: new Date(NOW.getTime() - 60 * 86400000).toISOString(),
  },
  {
    id: IDS.ethan, school_id: IDS.school, family_id: IDS.hayes,
    first_name: 'Ethan', last_name: 'Hayes', grade_level: 'Grade 5', grade_id: IDS.g5,
    parent_email: 'hayes.family@example.com', status: 'active',
    admission_status: 'admitted', admitted_at: new Date(NOW.getTime() - 60 * 86400000).toISOString(),
  },
  // Grade 6–8 enrolled
  {
    id: IDS.jordan, school_id: IDS.school, family_id: IDS.reed,
    first_name: 'Jordan', last_name: 'Reed', grade_level: 'Grade 6', grade_id: IDS.g6,
    parent_email: 'reed.family@example.com', status: 'active',
    admission_status: 'admitted', admitted_at: new Date(NOW.getTime() - 60 * 86400000).toISOString(),
  },
  {
    id: IDS.chloe, school_id: IDS.school, family_id: IDS.bennett,
    first_name: 'Chloe', last_name: 'Bennett', grade_level: 'Grade 6', grade_id: IDS.g6,
    parent_email: 'bennett.family@example.com', status: 'active',
    admission_status: 'admitted', admitted_at: new Date(NOW.getTime() - 60 * 86400000).toISOString(),
  },
  {
    id: IDS.lucas, school_id: IDS.school, family_id: IDS.morales,
    first_name: 'Lucas', last_name: 'Morales', grade_level: 'Grade 7', grade_id: IDS.g7,
    parent_email: 'morales.family@example.com', status: 'active',
    admission_status: 'admitted', admitted_at: new Date(NOW.getTime() - 60 * 86400000).toISOString(),
  },
  {
    id: IDS.noah, school_id: IDS.school, family_id: IDS.patel,
    first_name: 'Noah', last_name: 'Patel', grade_level: 'Grade 7', grade_id: IDS.g7,
    parent_email: 'patel.family@example.com', status: 'active',
    admission_status: 'admitted', admitted_at: new Date(NOW.getTime() - 60 * 86400000).toISOString(),
  },
  {
    id: IDS.olivia, school_id: IDS.school, family_id: IDS.taylor,
    first_name: 'Olivia', last_name: 'Taylor', grade_level: 'Grade 8', grade_id: IDS.g8,
    parent_email: 'taylor.family@example.com', status: 'active',
    admission_status: 'admitted', admitted_at: new Date(NOW.getTime() - 60 * 86400000).toISOString(),
  },
  // Prospective
  {
    id: IDS.liam, school_id: IDS.school, family_id: IDS.jackson,
    first_name: 'Liam', last_name: 'Jackson', grade_level: 'Grade 3', grade_id: IDS.g3,
    parent_email: 'jackson.family@example.com', status: 'active',
    admission_status: 'pending_payment', admitted_at: null,
  },
  {
    id: IDS.aaliyah, school_id: IDS.school, family_id: IDS.washington,
    first_name: 'Aaliyah', last_name: 'Washington', grade_level: 'Grade 5', grade_id: IDS.g5,
    parent_email: 'washington.family@example.com', status: 'active',
    admission_status: 'pending_payment', admitted_at: null,
  },
  {
    id: IDS.kai, school_id: IDS.school, family_id: IDS.chen,
    first_name: 'Kai', last_name: 'Chen', grade_level: 'Grade 6', grade_id: IDS.g6,
    parent_email: 'chen.family@example.com', status: 'active',
    admission_status: 'pending_payment', admitted_at: null,
  },
]

// Classes: defined here; inserted via direct pg connection with JWT impersonation
const CLASSES = [
  {
    id: IDS.studio35,
    school_id: IDS.school,
    name: 'Studio 3–5 (Elementary Multi-Age)',
    grouping: 'mixed_age',
    grade_notes: 'Grades 3–5 multi-age inquiry studio',
    archived: false,
    student_ids: [IDS.leo, IDS.maya, IDS.samira, IDS.ethan],
    guide_ids: [IDS.katelynn, IDS.tamzid],
    assignments: [],
  },
  {
    id: IDS.studio68,
    school_id: IDS.school,
    name: 'Studio 6–8 (Middle School Multi-Age)',
    grouping: 'mixed_age',
    grade_notes: 'Grades 6–8 multi-age inquiry studio',
    archived: false,
    student_ids: [IDS.jordan, IDS.chloe, IDS.lucas, IDS.noah, IDS.olivia],
    guide_ids: [IDS.katelynn, IDS.tamzid],
    assignments: [],
  },
  {
    id: IDS.tutorLit,
    school_id: IDS.school,
    name: 'Tutoring: Foundational Literacy & Phonics (Levels 1–2 Skills)',
    grouping: 'unspecified',
    grade_notes: 'Orton-Gillingham approach; decoupled from age – Gr 5, 6, 7 together',
    archived: false,
    student_ids: [IDS.ethan, IDS.jordan, IDS.lucas],
    guide_ids: [IDS.katelynn, IDS.tamzid],
    assignments: [],
  },
  {
    id: IDS.tutorMath,
    school_id: IDS.school,
    name: 'Tutoring: Intermediate Skills & Applied Math (Levels 3–5 Skills)',
    grouping: 'unspecified',
    grade_notes: 'Mixed-age applied math and intermediate literacy; Gr 3, 4, 6',
    archived: false,
    student_ids: [IDS.leo, IDS.maya, IDS.chloe],
    guide_ids: [IDS.katelynn, IDS.tamzid],
    assignments: [],
  },
  {
    id: IDS.friday,
    school_id: IDS.school,
    name: 'Friday Community Action & Accessibility Lab',
    grouping: 'mixed_age',
    grade_notes: 'All 9 students; investigating public space accessibility + 15 community partners',
    archived: false,
    student_ids: [IDS.leo, IDS.maya, IDS.samira, IDS.ethan, IDS.jordan, IDS.chloe, IDS.lucas, IDS.noah, IDS.olivia],
    guide_ids: [IDS.katelynn, IDS.tamzid],
    assignments: [],
  },
]

// Gradebook skills
const SKILLS = [
  { id: IDS.skOgDecode, school_id: IDS.school, class_id: IDS.tutorLit, subject: 'Language Arts', name: 'OG-DECODE: Orton-Gillingham Multisyllabic Decoding', description: 'Orton-Gillingham structured phonics: blend and decode multisyllabic words accurately across consonant clusters, vowel teams, and morpheme boundaries.', source: 'custom', archived: false, sort_order: 1, created_by: OPERATOR_ID },
  { id: IDS.skInqReason, school_id: IDS.school, class_id: null, subject: 'Social Studies', name: 'INQ-REASON: Evidence-Based Inquiry & Argumentation', description: 'Build a claim using at least two sources; anticipate counter-arguments; revise position based on new evidence.', source: 'custom', archived: false, sort_order: 2, created_by: OPERATOR_ID },
  { id: IDS.skCommAudit, school_id: IDS.school, class_id: IDS.friday, subject: 'Community Action', name: 'COMM-AUDIT: Public Space Accessibility Auditing', description: 'Apply an ADA/WCAG accessibility rubric to evaluate real public spaces for physical, sensory, and digital inclusion.', source: 'custom', archived: false, sort_order: 3, created_by: OPERATOR_ID },
  { id: IDS.skMathModel, school_id: IDS.school, class_id: null, subject: 'Mathematics', name: 'MATH-MODEL: Real-World Data & Mathematical Modeling', description: 'Collect, organize, and represent real data with appropriate models; interpret results for a non-expert audience.', source: 'custom', archived: false, sort_order: 4, created_by: OPERATOR_ID },
  { id: IDS.skDigCit, school_id: IDS.school, class_id: null, subject: 'Digital Citizenship', name: 'DIG-CIT: Safe & Empathetic Digital Collaboration', description: 'Demonstrate respect, privacy awareness, and constructive communication in shared digital spaces.', source: 'custom', archived: false, sort_order: 5, created_by: OPERATOR_ID },
]

// Gradebook scores: (student, skill, attempt, level, note)
// Jordan Reed and Lucas Morales: 3 on INQ-REASON (topical mastery), 1→2 progress on OG-DECODE
const SCORE_SPECS = [
  // OG-DECODE in tutorLit class (Ethan, Jordan, Lucas)
  { student: IDS.ethan, skill: IDS.skOgDecode, class: IDS.tutorLit, attempt: 1, level: 1, assessed_on: addDays(TODAY, -28), note: "Ethan is building initial phoneme awareness with multisyllabic patterns. CVC and CVCE words solid; working on vowel teams. Tactile letter boards are helping engagement." },
  { student: IDS.ethan, skill: IDS.skOgDecode, class: IDS.tutorLit, attempt: 2, level: 2, assessed_on: addDays(TODAY, -7), note: "Great progress this month! Ethan decoded 4-syllable words with the Elkonin box strategy. Ready to move on to prefixes and suffixes." },
  { student: IDS.jordan, skill: IDS.skOgDecode, class: IDS.tutorLit, attempt: 1, level: 1, assessed_on: addDays(TODAY, -28), note: "Jordan's topical reading comprehension is excellent (Grade 8+), but foundational decoding of multisyllabic words at Levels 1–2 needs structured practice. Orton-Gillingham is a great fit." },
  { student: IDS.jordan, skill: IDS.skOgDecode, class: IDS.tutorLit, attempt: 2, level: 2, assessed_on: addDays(TODAY, -7), note: "Jordan decoded 85% of Level-2 word lists accurately. Blending has improved significantly. Next goal: morpheme boundaries in longer academic vocabulary." },
  { student: IDS.lucas, skill: IDS.skOgDecode, class: IDS.tutorLit, attempt: 1, level: 1, assessed_on: addDays(TODAY, -28), note: "Lucas joins the tutoring group while shining in Studio 6–8 inquiry. OG Level-1 phoneme segmentation is developing; benefiting from tactile tiles and movement breaks." },
  { student: IDS.lucas, skill: IDS.skOgDecode, class: IDS.tutorLit, attempt: 2, level: 2, assessed_on: addDays(TODAY, -7), note: "Lucas decoded new vowel team patterns independently. Progress from Level 1 → 2 in four weeks of daily short-burst OG sessions. Keep going!" },
  // INQ-REASON (school-wide skill, scored in studio68 for 6–8 students)
  { student: IDS.jordan, skill: IDS.skInqReason, class: IDS.studio68, attempt: 1, level: 3, assessed_on: addDays(TODAY, -14), note: "Jordan constructed a strong multi-source argument on the equity implications of infrastructure funding. Anticipated two counter-arguments and revised their position fluidly. Advanced critical thinker." },
  { student: IDS.lucas, skill: IDS.skInqReason, class: IDS.studio68, attempt: 1, level: 3, assessed_on: addDays(TODAY, -14), note: "Lucas's written inquiry on community energy access was compelling. Used primary sources and local data with independence. Proficient / Independent." },
  { student: IDS.chloe, skill: IDS.skInqReason, class: IDS.studio68, attempt: 1, level: 2, assessed_on: addDays(TODAY, -14), note: "Chloe is developing evidence-based writing. Her argument structure is improving; working on weaving multiple sources together more fluidly." },
  { student: IDS.noah, skill: IDS.skInqReason, class: IDS.studio68, attempt: 1, level: 4, assessed_on: addDays(TODAY, -14), note: "Noah's inquiry into energy systems and urban infrastructure was exceptional. Cross-disciplinary systems thinking at an advanced level—generalizing across domains." },
  { student: IDS.olivia, skill: IDS.skInqReason, class: IDS.studio68, attempt: 1, level: 3, assessed_on: addDays(TODAY, -14), note: "Olivia wrote a well-structured analytical argument with evidence from two primary sources. Executive functioning scaffolding (outline → draft) supported her strong analytical thinking." },
  // INQ-REASON for studio35 students
  { student: IDS.maya, skill: IDS.skInqReason, class: IDS.studio35, attempt: 1, level: 2, assessed_on: addDays(TODAY, -14), note: "Maya is developing evidence-based storytelling. She uses creative narrative to frame arguments—a strength to build on." },
  { student: IDS.samira, skill: IDS.skInqReason, class: IDS.studio35, attempt: 1, level: 2, assessed_on: addDays(TODAY, -14), note: "Samira creates strong visual mind-maps to organize her inquiry. Converting these spatial notes into structured arguments is the next step." },
  // COMM-AUDIT in Friday class
  { student: IDS.jordan, skill: IDS.skCommAudit, class: IDS.friday, attempt: 1, level: 3, assessed_on: addDays(TODAY, -10), note: "Jordan completed a thorough ADA audit of the public library entrance and seating area. Identified 4 accessibility gaps with supporting measurements." },
  { student: IDS.noah, skill: IDS.skCommAudit, class: IDS.friday, attempt: 1, level: 4, assessed_on: addDays(TODAY, -10), note: "Noah mapped the full library floor plan and cross-referenced sensory inclusion criteria. Recommended three systemic improvements; shared with the librarian." },
  { student: IDS.olivia, skill: IDS.skCommAudit, class: IDS.friday, attempt: 1, level: 3, assessed_on: addDays(TODAY, -10), note: "Olivia audited the museum gift shop and café for wheelchair accessibility. Clear written report; used executive functioning scaffold effectively." },
  // MATH-MODEL
  { student: IDS.ethan, skill: IDS.skMathModel, class: IDS.studio35, attempt: 1, level: 1, assessed_on: addDays(TODAY, -21), note: "Ethan collected soil-test data from the community garden and created a simple bar chart. Needs support identifying the right model for different data types." },
  { student: IDS.chloe, skill: IDS.skMathModel, class: IDS.tutorMath, attempt: 1, level: 2, assessed_on: addDays(TODAY, -21), note: "Chloe worked through a real-world budget spreadsheet with manipulatives and step-by-step annotation. Math anxiety is decreasing with visual scaffolding. Bar graphs and pictographs solid." },
  { student: IDS.leo, skill: IDS.skMathModel, class: IDS.tutorMath, attempt: 1, level: 2, assessed_on: addDays(TODAY, -21), note: "Leo built a tactile data-collection tool (pipe-cleaner tallies) for the soil test; accurately transferred to a pictograph. Ready for the next level." },
  // DIG-CIT
  { student: IDS.noah, skill: IDS.skDigCit, class: IDS.studio68, attempt: 1, level: 4, assessed_on: addDays(TODAY, -7), note: "Noah helped set community norms for the shared research document and moderated a disagreement between peers with empathy and precision." },
  { student: IDS.samira, skill: IDS.skDigCit, class: IDS.studio35, attempt: 1, level: 3, assessed_on: addDays(TODAY, -7), note: "Samira demonstrated consistent, respectful communication in the class's shared digital whiteboard during the energy inquiry week." },
]

// Invoices
function invoiceId(key) { return stableId(`invoice:${key}`) }

function tuitionInvoice({ key, familyId, studentId, parentEmail, studentName, month, billingPeriod, periodStart, periodEnd, amount, listAmount, discountAmount = 0, discountNote, status, paidAt, dueDate, description }) {
  const title = `Tuition – ${studentName} – ${new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${billingPeriod}T00:00:00Z`))}`
  const descFull = description ?? (discountAmount > 0
    ? `Annual Tuition: $${(listAmount * 12).toFixed(2)} ($${listAmount.toFixed(2)}/mo) | ${discountNote} (-$${discountAmount.toFixed(2)}/mo) | Net Monthly Tuition Due: $${amount.toFixed(2)}`
    : `Annual Tuition: $${(listAmount * 12).toFixed(2)} ($${listAmount.toFixed(2)}/mo) | Net Monthly Tuition Due: $${amount.toFixed(2)}`)
  return {
    id: invoiceId(key),
    school_id: IDS.school,
    family_id: familyId,
    student_id: studentId,
    parent_email: parentEmail,
    kind: 'tuition',
    title,
    description: descFull,
    amount,
    list_amount: listAmount,
    discount_amount: discountAmount,
    currency: 'USD',
    billing_period: billingPeriod,
    period_start: periodStart,
    period_end: periodEnd,
    status,
    due_date: dueDate,
    sent_at: new Date(NOW.getTime() - 2 * 86400000).toISOString(),
    paid_at: paidAt ?? null,
    emailed_at: new Date(NOW.getTime() - 2 * 86400000).toISOString(),
  }
}

const INVOICES = [
  // ---- 7 PAID invoices from previous months ----
  tuitionInvoice({
    key: 'leo-pm', familyId: IDS.vance, studentId: IDS.leo, parentEmail: 'vance.family@example.com', studentName: 'Leo Vance',
    billingPeriod: PREV_MONTH_1, periodStart: PREV_MONTH_1, periodEnd: addDays(PREV_MONTH_1, 29),
    amount: 950, listAmount: 950, status: 'paid',
    paidAt: addDays(PREV_MONTH_1, 10) + 'T12:00:00Z', dueDate: addDays(PREV_MONTH_1, 15),
  }),
  tuitionInvoice({
    key: 'maya-pm', familyId: IDS.lin, studentId: IDS.maya, parentEmail: 'lin.family@example.com', studentName: 'Maya Lin',
    billingPeriod: PREV_MONTH_1, periodStart: PREV_MONTH_1, periodEnd: addDays(PREV_MONTH_1, 29),
    amount: 950, listAmount: 950, status: 'paid',
    paidAt: addDays(PREV_MONTH_1, 8) + 'T09:30:00Z', dueDate: addDays(PREV_MONTH_1, 15),
  }),
  tuitionInvoice({
    key: 'jordan-pm', familyId: IDS.reed, studentId: IDS.jordan, parentEmail: 'reed.family@example.com', studentName: 'Jordan Reed',
    billingPeriod: PREV_MONTH_1, periodStart: PREV_MONTH_1, periodEnd: addDays(PREV_MONTH_1, 29),
    // Florida FES-UA scholarship example
    amount: 575, listAmount: 950, discountAmount: 375, discountNote: 'Florida FES-UA State Scholarship Applied',
    description: `Annual Tuition: $11,400.00 ($950.00/mo) | Florida FES-UA State Scholarship Applied (-$375.00/mo) | Net Monthly Tuition Due: $575.00`,
    status: 'paid',
    paidAt: addDays(PREV_MONTH_1, 12) + 'T14:00:00Z', dueDate: addDays(PREV_MONTH_1, 15),
  }),
  tuitionInvoice({
    key: 'noah-pm', familyId: IDS.patel, studentId: IDS.noah, parentEmail: 'patel.family@example.com', studentName: 'Noah Patel',
    billingPeriod: PREV_MONTH_1, periodStart: PREV_MONTH_1, periodEnd: addDays(PREV_MONTH_1, 29),
    // Active-duty military discount
    amount: 807.50, listAmount: 950, discountAmount: 142.50, discountNote: 'Active-Duty Military Discount 15%',
    description: `Annual Tuition: $11,400.00 ($950.00/mo) | Active-Duty Military Discount 15% (-$142.50) | Net Due: $807.50`,
    status: 'paid',
    paidAt: addDays(PREV_MONTH_1, 5) + 'T10:00:00Z', dueDate: addDays(PREV_MONTH_1, 15),
  }),
  tuitionInvoice({
    key: 'chloe-2m', familyId: IDS.bennett, studentId: IDS.chloe, parentEmail: 'bennett.family@example.com', studentName: 'Chloe Bennett',
    billingPeriod: TWO_MONTHS_AGO_1, periodStart: TWO_MONTHS_AGO_1, periodEnd: addDays(TWO_MONTHS_AGO_1, 29),
    amount: 950, listAmount: 950, status: 'paid',
    paidAt: addDays(TWO_MONTHS_AGO_1, 11) + 'T11:00:00Z', dueDate: addDays(TWO_MONTHS_AGO_1, 15),
  }),
  tuitionInvoice({
    key: 'ethan-2m', familyId: IDS.hayes, studentId: IDS.ethan, parentEmail: 'hayes.family@example.com', studentName: 'Ethan Hayes',
    billingPeriod: TWO_MONTHS_AGO_1, periodStart: TWO_MONTHS_AGO_1, periodEnd: addDays(TWO_MONTHS_AGO_1, 29),
    amount: 950, listAmount: 950, status: 'paid',
    paidAt: addDays(TWO_MONTHS_AGO_1, 14) + 'T16:30:00Z', dueDate: addDays(TWO_MONTHS_AGO_1, 15),
  }),
  tuitionInvoice({
    key: 'olivia-2m', familyId: IDS.taylor, studentId: IDS.olivia, parentEmail: 'taylor.family@example.com', studentName: 'Olivia Taylor',
    billingPeriod: TWO_MONTHS_AGO_1, periodStart: TWO_MONTHS_AGO_1, periodEnd: addDays(TWO_MONTHS_AGO_1, 29),
    amount: 950, listAmount: 950, status: 'paid',
    paidAt: addDays(TWO_MONTHS_AGO_1, 7) + 'T08:00:00Z', dueDate: addDays(TWO_MONTHS_AGO_1, 15),
  }),
  // ---- OPEN invoices for current month, due next week ----
  tuitionInvoice({
    key: 'samira-cur', familyId: IDS.cruz, studentId: IDS.samira, parentEmail: 'cruz.family@example.com', studentName: 'Samira Cruz',
    billingPeriod: CURRENT_MONTH_1, periodStart: CURRENT_MONTH_1, periodEnd: addDays(CURRENT_MONTH_1, 29),
    amount: 950, listAmount: 950, status: 'sent',
    paidAt: null, dueDate: NEXT_MONTH_15,
  }),
  tuitionInvoice({
    key: 'lucas-cur', familyId: IDS.morales, studentId: IDS.lucas, parentEmail: 'morales.family@example.com', studentName: 'Lucas Morales',
    billingPeriod: CURRENT_MONTH_1, periodStart: CURRENT_MONTH_1, periodEnd: addDays(CURRENT_MONTH_1, 29),
    amount: 950, listAmount: 950, status: 'sent',
    paidAt: null, dueDate: NEXT_MONTH_15,
  }),
  tuitionInvoice({
    key: 'leo-cur', familyId: IDS.vance, studentId: IDS.leo, parentEmail: 'vance.family@example.com', studentName: 'Leo Vance',
    billingPeriod: CURRENT_MONTH_1, periodStart: CURRENT_MONTH_1, periodEnd: addDays(CURRENT_MONTH_1, 29),
    amount: 950, listAmount: 950, status: 'sent',
    paidAt: null, dueDate: NEXT_MONTH_15,
  }),
  tuitionInvoice({
    key: 'chloe-cur', familyId: IDS.bennett, studentId: IDS.chloe, parentEmail: 'bennett.family@example.com', studentName: 'Chloe Bennett',
    billingPeriod: CURRENT_MONTH_1, periodStart: CURRENT_MONTH_1, periodEnd: addDays(CURRENT_MONTH_1, 29),
    amount: 950, listAmount: 950, status: 'sent',
    paidAt: null, dueDate: NEXT_MONTH_15,
  }),
  // ---- VOIDED invoice ----
  {
    id: invoiceId('samira-void'),
    school_id: IDS.school,
    family_id: IDS.cruz,
    student_id: IDS.samira,
    parent_email: 'cruz.family@example.com',
    kind: 'tuition',
    title: 'Tuition – Samira Cruz (3-day hybrid) [VOIDED]',
    description: `Voided: Family transitioned from 3-day hybrid to full enrollment; replaced by INV-2026-11-04 | Original amount: $665.00/mo (3-day hybrid rate)`,
    amount: 665,
    list_amount: 950,
    discount_amount: 285,
    currency: 'USD',
    billing_period: TWO_MONTHS_AGO_1,
    period_start: TWO_MONTHS_AGO_1,
    period_end: addDays(TWO_MONTHS_AGO_1, 29),
    status: 'void',
    due_date: addDays(TWO_MONTHS_AGO_1, 15),
    sent_at: new Date(NOW.getTime() - 70 * 86400000).toISOString(),
    paid_at: null,
    emailed_at: new Date(NOW.getTime() - 70 * 86400000).toISOString(),
  },
]

// Daily feed entries
const FEED_ENTRIES = [
  {
    id: stableId('feed:tactile_kits'),
    school_id: IDS.school,
    class_id: IDS.friday,
    student_ids: [],
    entry_type: 'milestone',
    timestamp: new Date(NOW.getTime() - 3 * 86400000).toISOString(),
    author_id: OPERATOR_ID,
    title: '📦 Tactile Learning Kits Have Arrived!',
    description: 'Our long-awaited tactile supply kits are here! Each kit includes Orton-Gillingham letter tiles, sand-tray writing boards, pipe-cleaner manipulatives, and sensory fidgets. We\'ll be distributing them at Friday pickup. All 9 learners will have their own kit to take home—these support multisensory decoding practice between sessions.',
    metadata: { tags: ['supplies', 'orton-gillingham', 'tactile'] },
  },
  {
    id: stableId('feed:soil_test'),
    school_id: IDS.school,
    class_id: IDS.friday,
    student_ids: [IDS.leo, IDS.noah, IDS.samira],
    entry_type: 'activity',
    timestamp: new Date(NOW.getTime() - 2 * 86400000).toISOString(),
    author_id: OPERATOR_ID,
    title: '🌱 Community Garden Soil Testing – Friday Lab',
    description: 'Leo, Noah, and Samira led the community garden soil-pH testing station today as part of our Friday Community Action lab. They collected samples from 6 different beds, ran pH strips, and recorded their findings on the shared data sheet. Next step: mapping their data onto a visual floor plan of the garden. Leo built a tactile tally tool out of pipe cleaners—absolute genius.',
    metadata: { location: 'Community Garden – Eastside Branch', tags: ['community_action', 'science', 'data'] },
  },
  {
    id: stableId('feed:library_audit'),
    school_id: IDS.school,
    class_id: IDS.friday,
    student_ids: [IDS.jordan, IDS.olivia, IDS.chloe],
    entry_type: 'activity',
    timestamp: new Date(NOW.getTime() - 86400000).toISOString(),
    author_id: OPERATOR_ID,
    title: '♿ Library Accessibility Audit Checklists Complete',
    description: 'Jordan, Olivia, and Chloe completed their public library accessibility audit today using our custom ADA/sensory checklist. Jordan flagged 4 physical barriers near the entrance stacks; Olivia documented the café layout for wheelchair clearance; Chloe noted the absence of quiet zones and sensory-friendly lighting in the kids\' section. We\'re compiling the findings into a formal recommendation letter to send to the library director next week.',
    metadata: { location: 'Central Public Library', tags: ['accessibility', 'community_action', 'ada'] },
  },
  {
    id: stableId('feed:energy_inquiry'),
    school_id: IDS.school,
    class_id: IDS.studio68,
    student_ids: [IDS.noah, IDS.jordan, IDS.lucas, IDS.chloe, IDS.olivia],
    entry_type: 'activity',
    timestamp: NOW.toISOString(),
    author_id: OPERATOR_ID,
    title: '⚡ Energy Systems Concept Map – Studio 6–8 Launch',
    description: 'Studio 6–8 launched this week\'s inquiry: "How does energy shape power across physical systems and human communities?" Noah came in with a fully sketched concept map connecting kinetic energy → electrical grid → community infrastructure → historical power inequities. We built on his map as a class and added two new branches: renewable transitions and municipal funding. Lucas contributed a stunning visual of energy flow through a neighborhood grid. This week\'s whiteboard is going to fill up fast.',
    metadata: { theme: 'Energy & Power', tags: ['inquiry', 'science', 'social_studies'] },
  },
]

// Whiteboard boards
const WHITEBOARD_BOARDS = [
  {
    id: IDS.wb1,
    school_id: IDS.school,
    class_id: IDS.friday,
    session_id: null,
    student_id: null,
    kind: 'teacher',
    board_key: `class:${IDS.friday}:teacher`,
    doc: {
      title: 'Accessibility Audit: Public Library & Museum Floor Plan',
      notes: 'ADA compliance checklist and sensory-inclusion audit in progress. Physical barriers, wheelchair clearance, quiet zones.',
      last_updated: NOW.toISOString(),
    },
    ready: false,
    updated_by: OPERATOR_ID,
  },
  {
    id: IDS.wb2,
    school_id: IDS.school,
    class_id: IDS.studio68,
    session_id: null,
    student_id: null,
    kind: 'teacher',
    board_key: `class:${IDS.studio68}:teacher`,
    doc: {
      title: 'Energy Systems & Power Distribution Concept Map',
      nodes: [
        { id: 'n1', label: 'Kinetic Energy' },
        { id: 'n2', label: 'Electrical Grid' },
        { id: 'n3', label: 'Community Infrastructure' },
        { id: 'n4', label: 'Historical Power Inequities' },
        { id: 'n5', label: 'Renewable Transitions' },
        { id: 'n6', label: 'Municipal Funding' },
      ],
      notes: 'Week 1 inquiry: How does energy shape power across physical and human systems?',
      last_updated: NOW.toISOString(),
    },
    ready: false,
    updated_by: OPERATOR_ID,
  },
]

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const describe = (e) => [e?.code, e?.message].filter(Boolean).join(' ') || 'unknown error'

async function insert(admin, table, rows, log) {
  const list = Array.isArray(rows) ? rows : [rows]
  if (!list.length) return
  const { error } = await admin.from(table).insert(list)
  if (error) throw new Error(`${table}: ${describe(error)}`)
  log(`  ${table}: ${list.length} row(s)`)
}

async function upsert(admin, table, rows, log) {
  const list = Array.isArray(rows) ? rows : [rows]
  if (!list.length) return
  const { error } = await admin.from(table).upsert(list)
  if (error) throw new Error(`${table}: ${describe(error)}`)
  log(`  ${table} (upsert): ${list.length} row(s)`)
}

// ---------------------------------------------------------------------------
// Class insert via direct Postgres with impersonated JWT
// ---------------------------------------------------------------------------

async function insertClassesPg(dbUrl, classes, log) {
  const pool = new pg.Pool({ connectionString: dbUrl, max: 1, ssl: { rejectUnauthorized: false } })
  const client = await pool.connect()
  try {
    for (const cls of classes) {
      await client.query('BEGIN')
      // Set auth.uid() = operator_id so the class trigger sees the school owner
      await client.query(
        `SELECT set_config('request.jwt.claims', $1, true)`,
        [JSON.stringify({ sub: OPERATOR_ID, role: 'authenticated' })]
      )
      await client.query(
        `INSERT INTO public.school_classes
           (id, school_id, name, grouping, grade_notes, archived, student_ids, guide_ids, assignments)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
         ON CONFLICT (school_id, id) DO NOTHING`,
        [
          cls.id, cls.school_id, cls.name, cls.grouping, cls.grade_notes, cls.archived,
          cls.student_ids, cls.guide_ids, JSON.stringify(cls.assignments),
        ]
      )
      await client.query('COMMIT')
      log(`  school_classes: "${cls.name}"`)
    }
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {})
    throw err
  } finally {
    client.release()
    await pool.end()
  }
}

// ---------------------------------------------------------------------------
// Status check
// ---------------------------------------------------------------------------

async function checkStatus(admin) {
  const { data, error } = await admin.from('schools').select('id,name').eq('id', IDS.school)
  if (error) throw new Error(`status check: ${describe(error)}`)
  return (data ?? []).length > 0
}

// ---------------------------------------------------------------------------
// Apply
// ---------------------------------------------------------------------------

async function doApply(env, log) {
  const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key, SUPABASE_DB_URL: dbUrl } = env
  if (!url || !key) throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local')
  if (!dbUrl) throw new Error('Missing SUPABASE_DB_URL in .env.local')

  const admin = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } })

  // 0. Check if school already exists
  if (await checkStatus(admin)) {
    log('Everroot Academy already exists (school id matches). Use --remove first to reseed.')
    return 0
  }

  // 1. Update operator user metadata
  log('Updating operator user metadata...')
  const { error: userErr } = await admin.auth.admin.updateUserById(OPERATOR_ID, {
    app_metadata: { role: 'operator' },
    user_metadata: { full_name: 'Tamzid Azad', role: 'operator' },
  })
  if (userErr) throw new Error(`updateUserById: ${describe(userErr)}`)
  log('  tamzidazad2@gmail.com: app_metadata.role = operator')

  // 2. Create school
  log('Creating school...')
  await insert(admin, 'schools', SCHOOL_ROW, log)

  // 3. School operators
  log('Creating school_operators...')
  await insert(admin, 'school_operators', [
    {
      school_id: IDS.school,
      user_id: OPERATOR_ID,
      email: OPERATOR_EMAIL,
      name: 'Tamzid Azad',
      role: 'operator',
      status: 'active',
    },
    {
      school_id: IDS.school,
      user_id: null,
      email: 'katelynn.stone@everrootacademy.org',
      name: 'Katelynn Stone',
      role: 'operator',
      status: 'active',
    },
  ], log)

  // 4. Grades
  log('Creating grades...')
  await insert(admin, 'school_grades', GRADES.map(g => ({ ...g, school_id: IDS.school, archived: false })), log)

  // 5. Staff
  log('Creating staff...')
  await insert(admin, 'staff_members', STAFF, log)

  // 6. Families
  log('Creating families...')
  await insert(admin, 'families', FAMILIES.map(f => ({ ...f, school_id: IDS.school })), log)

  // 7. Students
  log('Creating students...')
  await insert(admin, 'students', STUDENTS, log)

  // 8. Classes (via direct Postgres with JWT impersonation)
  log('Creating classes via direct Postgres (JWT impersonation for trigger)...')
  await insertClassesPg(dbUrl, CLASSES, log)

  // 9. Weekly themes (via save_weekly_theme RPC)
  log('Creating weekly themes...')
  const themes = [
    {
      week_start: THIS_MONDAY,
      question: 'How does energy shape power across physical systems and human communities?',
      summary: 'Interdisciplinary inquiry connecting physics of energy to community infrastructure and historical access to power.',
      subject_focus: [
        { subject: 'Science', focus: 'Kinetic, electrical, and renewable energy systems' },
        { subject: 'Social Studies', focus: 'Historical and contemporary access to power and infrastructure' },
        { subject: 'Language Arts', focus: 'Evidence-based argument and inquiry writing' },
        { subject: 'Math', focus: 'Real-world data collection, measurement, and modeling' },
      ],
    },
    {
      week_start: NEXT_MONDAY,
      question: 'Who can and cannot access public spaces in our city?',
      summary: 'Hands-on accessibility investigation in libraries, parks, and museums evaluating ADA compliance and sensory inclusion.',
      subject_focus: [
        { subject: 'Social Studies', focus: 'Rights, equity, and civic responsibility' },
        { subject: 'Civics', focus: 'ADA legislation, municipal obligations, and community advocacy' },
        { subject: 'Community Projects', focus: 'Accessibility auditing using rubric-based observation tools' },
      ],
    },
  ]
  for (const theme of themes) {
    const { error } = await admin.rpc('save_weekly_theme', {
      p_actor: OPERATOR_ID,
      p_school: IDS.school,
      p_data: { week_start: theme.week_start, question: theme.question, summary: theme.summary, subject_focus: theme.subject_focus },
      p_version: 0,
    })
    if (error) throw new Error(`save_weekly_theme (${theme.week_start}): ${describe(error)}`)
    log(`  weekly_themes: "${theme.week_start}" saved`)
  }

  // 10. Gradebook skills (direct insert; service_role only table)
  log('Creating gradebook skills...')
  // School-wide skills (class_id = null) and class-specific skills
  for (const skill of SKILLS) {
    const { error } = await admin.from('gradebook_skills').insert(skill)
    if (error) throw new Error(`gradebook_skills "${skill.name}": ${describe(error)}`)
    log(`  gradebook_skills: "${skill.name}"`)
  }

  // 11. Gradebook scores (via save_gradebook_score RPC)
  log('Creating gradebook scores...')
  for (const score of SCORE_SPECS) {
    const { error } = await admin.rpc('save_gradebook_score', {
      p_actor: OPERATOR_ID,
      p_school: IDS.school,
      p_student: score.student,
      p_skill: score.skill,
      p_data: {
        level: score.level,
        attempt: score.attempt,
        assessed_on: score.assessed_on,
        class_id: score.class,
        note: score.note,
        evidence: [],
      },
      p_version: 0,
    })
    if (error) throw new Error(`save_gradebook_score (student ${score.student}, skill ${score.skill}, attempt ${score.attempt}): ${describe(error)}`)
  }
  log(`  gradebook_scores: ${SCORE_SPECS.length} row(s)`)

  // 12. Invoices
  log('Creating invoices...')
  await insert(admin, 'invoices', INVOICES, log)

  // 13. Whiteboard boards
  log('Creating whiteboard boards...')
  await insert(admin, 'whiteboard_boards', WHITEBOARD_BOARDS, log)

  // 14. Newsletter (via save_newsletter + mark_newsletter_sent)
  log('Creating newsletter...')
  const nlDateFrom = addDays(THIS_MONDAY, -7)
  const nlDateTo = addDays(THIS_MONDAY, 4)
  const { data: nlData, error: nlErr } = await admin.rpc('save_newsletter', {
    p_actor: OPERATOR_ID,
    p_school: IDS.school,
    p_data: {
      title: 'Everroot Weekly: How Energy Shapes Power & Community Investigations',
      date_from: nlDateFrom,
      date_to: nlDateTo,
      sections: [
        {
          id: 'sec-inquiry',
          kind: 'theme',
          heading: '⚡ This Week\'s Inquiry: Energy & Power',
          body: 'This week we launched our cross-studio inquiry: "How does energy shape power across physical systems and human communities?" Studio 6–8 built a concept map connecting kinetic energy to community infrastructure and historical equity. Studio 3–5 explored energy transfer through hands-on experiments. Both studios will present their initial findings at Friday circle.',
        },
        {
          id: 'sec-og',
          kind: 'skills',
          heading: '📖 Orton-Gillingham Progress',
          body: 'Our foundational literacy tutoring group is making incredible strides! Jordan, Lucas, and Ethan have all moved from Level 1 to Level 2 on multisyllabic decoding in just four weeks of daily short-burst OG sessions. Jordan and Lucas are also demonstrating Level 3 (Proficient) evidence-based reasoning in their inquiry work—proof that literacy skills and topical mastery can grow at different paces at the same time.',
        },
        {
          id: 'sec-friday',
          kind: 'text',
          heading: '🏛️ Friday Community Trip: Library Accessibility Audit',
          body: 'Last Friday\'s trip to the Central Public Library was a highlight of the month. Jordan, Olivia, and Chloe completed formal ADA accessibility audits using our custom checklist. Noah documented the full library floor plan and recommended three systemic improvements to the head librarian, who has invited us back to share our full report at next month\'s board meeting. We are so proud of how our learners showed up as advocates.',
        },
        {
          id: 'sec-kits',
          kind: 'text',
          heading: '📦 Tactile Learning Kits: Reminder for Pickup',
          body: 'A reminder: our new tactile supply kits (Orton-Gillingham letter tiles, sand-tray writing boards, pipe-cleaner manipulatives, and sensory fidgets) are available for pickup at Friday afternoon dismissal. Please send in the signed materials agreement if you haven\'t already. These kits stay with your learner and support multisensory decoding practice at home.',
        },
      ],
    },
    p_version: 0,
  })
  if (nlErr) throw new Error(`save_newsletter: ${describe(nlErr)}`)
  const nlId = (Array.isArray(nlData) ? nlData[0] : nlData)?.id
  if (!nlId) throw new Error('save_newsletter returned no id')

  // Mark as sent
  const { error: sentErr } = await admin.rpc('mark_newsletter_sent', {
    p_actor: OPERATOR_ID,
    p_school: IDS.school,
    p_id: nlId,
    p_version: 1,
    p_recipient_count: 9,
  })
  if (sentErr) throw new Error(`mark_newsletter_sent: ${describe(sentErr)}`)
  log(`  newsletters: published (id ${nlId})`)

  // 15. Daily feed entries
  log('Creating daily feed entries...')
  await insert(admin, 'daily_feed_entries', FEED_ENTRIES, log)

  log('')
  log('✓ Everroot Academy seeded successfully.')
  log(`  School ID:    ${IDS.school}`)
  log(`  Operator:     ${OPERATOR_EMAIL} (${OPERATOR_ID})`)
  log(`  Staff:        Katelynn Stone, Tamzid Azad`)
  log(`  Families:     ${FAMILIES.length} (9 enrolled + 3 prospective)`)
  log(`  Students:     ${STUDENTS.length} (9 enrolled + 3 pending)`)
  log(`  Classes:      ${CLASSES.length}`)
  log(`  Invoices:     ${INVOICES.length} (7 paid, 4 open, 1 voided)`)
  log(`  Gradebook:    ${SKILLS.length} skills, ${SCORE_SPECS.length} scores`)
  log(`  Feed:         ${FEED_ENTRIES.length} entries`)
  log(`  Newsletter:   1 published`)
  log(`  Whiteboards:  ${WHITEBOARD_BOARDS.length}`)
  return 0
}

// ---------------------------------------------------------------------------
// Remove
// ---------------------------------------------------------------------------

async function doRemove(env, log) {
  const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key } = env
  const admin = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } })

  if (!(await checkStatus(admin))) {
    log('Everroot Academy not found. Nothing to remove.')
    return 0
  }

  const tables = [
    'daily_feed_entries', 'whiteboard_boards', 'newsletters', 'weekly_themes',
    'gradebook_scores', 'gradebook_skills', 'invoices',
    'school_class_history', 'school_classes',
    'students', 'families', 'staff_members', 'school_grades',
    'school_operators', 'schools',
  ]
  for (const t of tables) {
    const { error } = await admin.from(t).delete().eq('school_id', IDS.school)
    if (error) log(`  ${t}: ${describe(error)} (may be expected)`)
    else log(`  ${t}: deleted`)
  }
  // Also clear operator metadata
  await admin.auth.admin.updateUserById(OPERATOR_ID, {
    app_metadata: {},
    user_metadata: {},
  })
  log('  operator metadata: cleared')
  log('✓ Everroot Academy removed.')
  return 0
}

// ---------------------------------------------------------------------------
// Dry run
// ---------------------------------------------------------------------------

function dryRun(log) {
  log('')
  log('DRY RUN – no network calls, nothing written.')
  log(`School:    "${SCHOOL_NAME}"  id=${IDS.school}`)
  log(`Operator:  ${OPERATOR_EMAIL}  id=${OPERATOR_ID}`)
  log(`Timezone:  America/New_York  |  Currency: USD  |  Monthly fee: $950`)
  log('')
  log('Would create:')
  log(`  school_operators:  2 (Tamzid Azad + Katelynn Stone)`)
  log(`  school_grades:     ${GRADES.length} (Grade 3–8)`)
  log(`  staff_members:     ${STAFF.length} (Katelynn Stone, Tamzid Azad)`)
  log(`  families:          ${FAMILIES.length} (9 enrolled + 3 prospective)`)
  log(`  students:          ${STUDENTS.length} (9 admitted + 3 pending_payment)`)
  log(`  school_classes:    ${CLASSES.length}`)
  CLASSES.forEach(c => log(`    • ${c.name} (${c.student_ids.length} students)`))
  log(`  weekly_themes:     2 (current + next week)`)
  log(`  gradebook_skills:  ${SKILLS.length}`)
  log(`  gradebook_scores:  ${SCORE_SPECS.length}`)
  log(`  invoices:          ${INVOICES.length} (7 paid, 4 open, 1 voided)`)
  log(`  whiteboard_boards: ${WHITEBOARD_BOARDS.length}`)
  log(`  newsletters:       1 (published)`)
  log(`  daily_feed_entries: ${FEED_ENTRIES.length}`)
  log('')
  log('Run with --apply to seed, --remove to clean up.')
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

const args = process.argv.slice(2)
const mode = args.includes('--apply') ? 'apply' : args.includes('--remove') ? 'remove' : 'dry-run'

const envPath = new URL('../.env.local', import.meta.url).pathname
const env = loadEnv(envPath)

const log = (msg) => console.log(msg)

try {
  if (mode === 'dry-run') {
    dryRun(log)
  } else if (mode === 'apply') {
    const code = await doApply(env, log)
    process.exit(code)
  } else if (mode === 'remove') {
    const code = await doRemove(env, log)
    process.exit(code)
  }
} catch (err) {
  console.error(`\nFATAL: ${err.message}`)
  process.exit(1)
}
