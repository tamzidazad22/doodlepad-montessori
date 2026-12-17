export type ModuleKey =
  | 'portfolios'     // Progress Reports & Student Mastery
  | 'curriculum'     // Curriculum & Weekly Themes
  | 'gradebook'      // Traditional Gradebook & Report Cards
  | 'daily_care'     // Naps, Meals, Diapers & Infant Care Logs
  | 'health_safety'  // Allergies, Medical Alerts & Emergency Pickup Contacts
  | 'attendance'     // Attendance Roster, Door Tablet Kiosk & Timeclock
  | 'scheduling'     // Class Timetables, Studio Sessions & Calendar
  | 'billing'        // Tuition Invoicing & Family Balances
  | 'vouchers_esa'   // State ESA & School Choice Vouchers
  | 'feed'           // Family Photo Stream & Daily Feed
  | 'communication'  // Messages & Announcements
  | 'forms'          // Digital Forms, Enrollment Packets & Waivers

export type SchoolArchetype = 'microschool' | 'hybrid_microschool' | 'childcare' | 'elementary' | 'custom'

export type ModuleVisibility = Record<ModuleKey, boolean> &
  Partial<Record<SubmoduleKey, boolean>> & { school_model?: SchoolArchetype; onboarding_completed_at?: string; newsletter_settings?: Record<string, unknown>; policy_consent_required?: boolean }

export function isSchoolArchetype(value: unknown): value is SchoolArchetype {
  return value === 'microschool' || value === 'hybrid_microschool' || value === 'childcare' || value === 'elementary' || value === 'custom'
}

export const ALL_MODULE_KEYS: ModuleKey[] = [
  'portfolios',
  'curriculum',
  'gradebook',
  'daily_care',
  'health_safety',
  'attendance',
  'scheduling',
  'billing',
  'vouchers_esa',
  'feed',
  'communication',
  'forms',
]

// ---------------------------------------------------------------------------
// 3-tier capability taxonomy: Domain -> Module -> Submodule.
// The legacy 12 `ModuleKey` booleans remain the stored/consumed contract;
// submodules are an additive layer that is dual-read by normalizeModuleVisibility.
// ---------------------------------------------------------------------------

export type DomainKey = 'admissions' | 'academics' | 'operations' | 'finance' | 'community' | 'administration' | 'multi_program'

export type ModuleDefinitionKey =
  | 'students_families' | 'enrolment_pipeline' | 'forms_waivers'
  | 'classes_cohorts' | 'schedule_timetables' | 'curriculum_pedagogy' | 'progress_portfolios' | 'gradebook_evaluation'
  | 'attendance_presence' | 'daily_care_logs' | 'health_safety' | 'emergency_evacuation'
  | 'tuition_billing' | 'vouchers_esa' | 'staff_teachers' | 'payroll_compensation'
  | 'communication_messages' | 'newsletters' | 'feed'
  | 'settings' | 'roles' | 'copilot'
  | 'program_structure' | 'program_enrolment' | 'program_billing'

export type SubmoduleKey =
  | 'students.directory' | 'students.family_linking'
  | 'enrolment.inquiry_waitlist' | 'enrolment.offers_contracts'
  | 'forms.builder_templates' | 'forms.sharing_distribution' | 'forms.responses_reminders'
  | 'classes.rosters_cohorts'
  | 'scheduling.daily_sessions' | 'scheduling.recurring_series'
  | 'curriculum.activity_library' | 'curriculum.weekly_themes' | 'curriculum.whiteboard_studio' | 'curriculum.assignments'
  | 'portfolios.living_portfolios' | 'portfolios.narrative_reports'
  | 'gradebook.academic_grading' | 'gradebook.report_cards'
  | 'attendance.student_roster' | 'attendance.kiosk_mode'
  | 'daily_care.infant_toddler_routines'
  | 'health_safety.medical_allergies' | 'health_safety.emergency_pickups'
  | 'safety.evacuation_manifest' | 'safety.drill_records'
  | 'billing.tuition_invoicing' | 'billing.online_payments' | 'billing.tuition_plans' | 'billing.receipts_ledger'
  | 'vouchers.esa_tracking' | 'vouchers.split_payments'
  | 'staff.directory_roles' | 'staff.timeclock_timesheets'
  | 'payroll.wages_compensation' | 'payroll.external_export'
  | 'communication.direct_messaging' | 'communication.broadcast_alerts'
  | 'newsletters.block_editor' | 'newsletters.distribution'
  | 'feed.classroom_moments'
  | 'settings.branding_terminology'
  | 'roles.access_control'
  | 'copilot.assistant' | 'copilot.automated_actions'
  | 'curriculum.parent_education'
  | 'curriculum.montessori'
  | 'multi_program.programs_catalog'
  | 'multi_program.cohort_scoping'
  | 'multi_program.program_applications'
  | 'multi_program.dropin_guest_checkout'
  | 'multi_program.caregiver_attendance'
  | 'multi_program.camp_deposits'
  | 'multi_program.work_trade_credits'
  // Capability aliases
  | 'admissions.inquiries_waitlist'
  | 'admissions.registration_contracts'
  | 'attendance.daily_roster'
  | 'portfolios.milestones_evidence'
  | 'scheduling.timetables_routines'
  | 'scheduling.recurring_rooms'

export type PresetArchetype = Exclude<SchoolArchetype, 'custom'>

export interface DomainDefinition {
  key: DomainKey
  name: string
}

export interface ModuleDefinition {
  key: ModuleDefinitionKey
  name: string
  domain: DomainKey
}

export interface SubmoduleDefinition {
  key: SubmoduleKey
  name: string
  description: string
  domain: DomainKey
  module: ModuleDefinitionKey
  dependencies: SubmoduleKey[]
  /** Archetypes whose preset enables this submodule by default. */
  defaultPresets: PresetArchetype[]
}

export const DOMAINS: DomainDefinition[] = [
  { key: 'admissions', name: 'Students & Admissions' },
  { key: 'academics', name: 'Learning & Academics' },
  { key: 'operations', name: 'Daily Operations & Care' },
  { key: 'finance', name: 'Finance & Staff' },
  { key: 'community', name: 'Community & Communications' },
  { key: 'administration', name: 'Administration & Governance' },
  { key: 'multi_program', name: 'Multi-Program Campus Operations' },
]

export const MODULE_DEFINITIONS: ModuleDefinition[] = [
  { key: 'students_families', name: 'Students & Families', domain: 'admissions' },
  { key: 'enrolment_pipeline', name: 'Enrollment Pipeline', domain: 'admissions' },
  { key: 'forms_waivers', name: 'Forms & Waivers', domain: 'admissions' },
  { key: 'classes_cohorts', name: 'Classes & Cohorts', domain: 'academics' },
  { key: 'schedule_timetables', name: 'Schedule & Timetables', domain: 'academics' },
  { key: 'curriculum_pedagogy', name: 'Curriculum & Pedagogy', domain: 'academics' },
  { key: 'progress_portfolios', name: 'Progress Reports & Portfolios', domain: 'academics' },
  { key: 'gradebook_evaluation', name: 'Gradebook & Formal Evaluation', domain: 'academics' },
  { key: 'attendance_presence', name: 'Attendance & Presence', domain: 'operations' },
  { key: 'daily_care_logs', name: 'Daily Care Logs', domain: 'operations' },
  { key: 'health_safety', name: 'Health & Safety', domain: 'operations' },
  { key: 'emergency_evacuation', name: 'Emergency Evacuation & Campus Safety', domain: 'operations' },
  { key: 'tuition_billing', name: 'Tuition & Family Billing (Inbound Revenue)', domain: 'finance' },
  { key: 'vouchers_esa', name: 'State Choice & ESA Vouchers (Inbound Revenue)', domain: 'finance' },
  { key: 'staff_teachers', name: 'Staff & Teachers (Outbound Operations)', domain: 'finance' },
  { key: 'payroll_compensation', name: 'Payroll & Compensation (Outbound Expenses)', domain: 'finance' },
  { key: 'communication_messages', name: 'Messages & Announcements', domain: 'community' },
  { key: 'newsletters', name: 'Newsletters', domain: 'community' },
  { key: 'feed', name: 'Photo Stream & Feed', domain: 'community' },
  { key: 'settings', name: 'School Settings', domain: 'administration' },
  { key: 'roles', name: 'Roles & Permissions', domain: 'administration' },
  { key: 'copilot', name: 'AI School Copilot', domain: 'administration' },
  { key: 'program_structure', name: 'Program Structure & Hierarchy', domain: 'multi_program' },
  { key: 'program_enrolment', name: 'Multi-Program Enrollment & Admissions', domain: 'multi_program' },
  { key: 'program_billing', name: 'Multi-Program Tuition & Financial Aid', domain: 'multi_program' },
]

export const ALL_PRESETS: PresetArchetype[] = ['microschool', 'hybrid_microschool', 'childcare', 'elementary']
export const NO_CHILDCARE_PRESETS: PresetArchetype[] = ['microschool', 'hybrid_microschool', 'elementary']
export const STRUCTURED_ACADEMIC_PRESETS: PresetArchetype[] = ['hybrid_microschool', 'elementary']
export const CHILDCARE_ONLY: PresetArchetype[] = ['childcare']
export const ELEMENTARY_ONLY: PresetArchetype[] = ['elementary']

const moduleDomain = (key: ModuleDefinitionKey): DomainKey =>
  MODULE_DEFINITIONS.find((m) => m.key === key)!.domain

function sub(
  key: SubmoduleKey,
  module: ModuleDefinitionKey,
  name: string,
  description: string,
  dependencies: SubmoduleKey[] = [],
  defaultPresets: PresetArchetype[] = ALL_PRESETS,
): SubmoduleDefinition {
  return { key, name, description, domain: moduleDomain(module), module, dependencies, defaultPresets }
}

export const SUBMODULE_DEFINITIONS: SubmoduleDefinition[] = [
  sub('students.directory', 'students_families', 'Student Directory & Profiles', 'Searchable student records with profiles, contact details and enrollment status.'),
  sub('students.family_linking', 'students_families', 'Family Relationships & Guardians', 'Link students to parents and guardians, including shared and split households.'),
  sub('enrolment.inquiry_waitlist', 'enrolment_pipeline', 'Inquiries & Waitlist', 'Capture expressions of interest and manage the waiting list for open places.'),
  sub('enrolment.offers_contracts', 'enrolment_pipeline', 'Admissions Offers & Registration', 'Issue admission offers and complete registration and enrollment contracts.'),
  sub('forms.builder_templates', 'forms_waivers', 'Form Builder & Template Library', 'Build custom forms or start from ready-made enrollment, medical and waiver templates.'),
  sub('forms.sharing_distribution', 'forms_waivers', 'Universal Share Links & Portal Availability', 'Share forms with a link or make them available inside the family portal.'),
  sub('forms.responses_reminders', 'forms_waivers', 'Submission Review & 1-Click Reminders', 'Review submissions and nudge families who have not responded with one click.'),
  sub('classes.rosters_cohorts', 'classes_cohorts', 'Classrooms & Cohort Rostering', 'Organise students into classrooms and cohorts, both same-age grade levels and multi-age studios.'),
  sub('scheduling.daily_sessions', 'schedule_timetables', 'Daily Studio Sessions', 'Plan and run the sessions that make up each school day.'),
  sub('scheduling.recurring_series', 'schedule_timetables', 'Course & Timetable Series', 'Repeat classes and courses on a weekly timetable.', [], NO_CHILDCARE_PRESETS),
  sub('curriculum.activity_library', 'curriculum_pedagogy', 'Curriculum & Activity Bank', 'A reusable library of units, activities and learning resources.', [], NO_CHILDCARE_PRESETS),
  sub('curriculum.weekly_themes', 'curriculum_pedagogy', 'Weekly Themes', 'Set a theme for the week and connect activities and sessions to it.', [], NO_CHILDCARE_PRESETS),
  sub('curriculum.whiteboard_studio', 'curriculum_pedagogy', 'Interactive Whiteboard & Live Sharing', 'Real-time collaborative drawing canvas, live student grid view, teacher annotation layer, and session materials bridge.', [], NO_CHILDCARE_PRESETS),
  sub('curriculum.assignments', 'curriculum_pedagogy', 'Assignments & Activities', 'Create assignments with live quizzes, video recordings, physical photo evidence, and manage submissions.', [], NO_CHILDCARE_PRESETS),
  sub(
    'curriculum.parent_education',
    'curriculum_pedagogy',
    'Parent Education & Family Learning',
    'Family learning courses, modules, articles, videos, and completion quizzes alongside school operations.',
    [],
    ['microschool', 'hybrid_microschool'],
  ),
  sub(
    'curriculum.montessori',
    'curriculum_pedagogy',
    'Montessori Curriculum',
    'Child-wise individualized learning plans, AMI Montessori areas (Practical Life, Sensorial, Language, Mathematics, Cultural), and observation tracking.',
    [],
    [], // Empty defaultPresets: OFF by default for all archetypes!
  ),
  sub('portfolios.living_portfolios', 'progress_portfolios', 'Student Mastery Portfolios', 'Collect work samples and mastery evidence in a living portfolio per student.', [], NO_CHILDCARE_PRESETS),
  sub('portfolios.narrative_reports', 'progress_portfolios', 'Narrative Progress Reports', 'Write narrative progress reports to share with families.', [], NO_CHILDCARE_PRESETS),
  sub('gradebook.academic_grading', 'gradebook_evaluation', 'Academic Gradebook', 'Record assignments and letter or percentage grades.', [], STRUCTURED_ACADEMIC_PRESETS),
  sub('gradebook.report_cards', 'gradebook_evaluation', 'Formal Report Cards', 'Produce formal report cards from gradebook results.', [], STRUCTURED_ACADEMIC_PRESETS),
  sub('attendance.student_roster', 'attendance_presence', 'Daily Student Roster', 'Mark daily check-in and check-out for every student.'),
  sub('attendance.kiosk_mode', 'attendance_presence', 'Door Tablet Kiosk', 'PIN-based check-in from a tablet at the door.', [], CHILDCARE_ONLY),
  sub('daily_care.infant_toddler_routines', 'daily_care_logs', 'Infant & Toddler Care Feed', 'Log naps, meals, diapers and milestones for early learners.', [], CHILDCARE_ONLY),
  sub('health_safety.medical_allergies', 'health_safety', 'Medical & Allergy Alerts', 'Surface severe allergies and medical conditions where staff need them.'),
  sub('health_safety.emergency_pickups', 'health_safety', 'Authorized Pickups & Emergency Contacts', 'Keep authorized pickup people and emergency contacts for each child.'),
  sub('safety.evacuation_manifest', 'emergency_evacuation', 'Emergency Evacuation & Safety Manifest', 'Print a live manifest of who is on site for evacuations.'),
  sub('safety.drill_records', 'emergency_evacuation', 'Safety & Fire Drill Logging', 'Record fire and safety drills for compliance.'),
  sub('billing.tuition_invoicing', 'tuition_billing', 'Tuition Invoicing & Manual Payments', 'Create tuition invoices and record manual payments.'),
  sub('billing.online_payments', 'tuition_billing', 'Online Payments & Auto-Pay', 'Let families pay online and set up automatic payments.', ['billing.tuition_invoicing']),
  sub('billing.tuition_plans', 'tuition_billing', 'Tuition Payment Plans', 'Offer tuition plans and instalment schedules.', ['billing.tuition_invoicing']),
  sub('billing.receipts_ledger', 'tuition_billing', 'Receipts & Ledger', 'Issue receipts and keep a ledger of family balances.', ['billing.tuition_invoicing']),
  sub('vouchers.esa_tracking', 'vouchers_esa', 'ESA & State Grant Tracking', 'Track ESA funds and state grants against tuition.', ['billing.tuition_invoicing'], NO_CHILDCARE_PRESETS),
  sub('vouchers.split_payments', 'vouchers_esa', 'Split-Pay Co-Payments', 'Split an invoice between a voucher and the family co-payment.', ['vouchers.esa_tracking'], NO_CHILDCARE_PRESETS),
  sub('staff.directory_roles', 'staff_teachers', 'Staff Directory & Room Assignments', 'Maintain the staff directory and assign staff to rooms.'),
  sub('staff.timeclock_timesheets', 'staff_teachers', 'Staff Timeclock & Timesheets', 'Staff clock in and out and review timesheets.'),
  sub('payroll.wages_compensation', 'payroll_compensation', 'Hourly Wages & Contract Stipends', 'Set hourly wages and contract stipends and calculate pay.', ['staff.timeclock_timesheets']),
  sub('payroll.external_export', 'payroll_compensation', 'Gusto / External Payroll Export', 'Export payroll data for Gusto or another payroll provider.', ['payroll.wages_compensation']),
  sub('communication.direct_messaging', 'communication_messages', 'Direct Family Messaging', 'Message families one to one or in small groups.'),
  sub('communication.broadcast_alerts', 'communication_messages', 'School-Wide Announcements', 'Send announcements and urgent notices to the whole school.'),
  sub('newsletters.block_editor', 'newsletters', 'Newsletter Block Editor', 'Compose newsletters from text, image and highlight blocks.', [], ELEMENTARY_ONLY),
  sub('newsletters.distribution', 'newsletters', 'Newsletter Publishing', 'Publish newsletters to families by email and portal.', [], ELEMENTARY_ONLY),
  sub('feed.classroom_moments', 'feed', 'Classroom Moments Feed', 'Share photos and daily highlights with families.', [], CHILDCARE_ONLY),
  sub('settings.branding_terminology', 'settings', 'School Profile & Custom Terminology', 'Set the school profile, branding and preferred terminology.'),
  sub('roles.access_control', 'roles', 'Role Access Control', 'Control what each staff role can see and do.'),
  sub('copilot.assistant', 'copilot', 'AI School Assistant', 'Conversational AI copilot drawer for lesson planning, parent message drafting, policy Q&A, and quick school queries.'),
  sub('copilot.automated_actions', 'copilot', 'Autonomous School Actions', 'Copilot-executed operations and automated drafting (e.g. running multi-step enrollment workflows, generating starter activity packs).', ['copilot.assistant']),
  sub(
    'multi_program.programs_catalog',
    'program_structure',
    'Programs & Campus Catalog',
    'Define named programs (Wild Willow, Farm & Forest, etc.), age bands, and meeting locations',
    [],
    [],
  ),
  sub(
    'multi_program.cohort_scoping',
    'program_structure',
    'Program-Scoped Classes & Rosters',
    'Scope classes, cohorts, and student rosters to individual programs',
    ['multi_program.programs_catalog'],
    [],
  ),
  sub(
    'multi_program.program_applications',
    'program_enrolment',
    'Program-Specific Public Applications',
    'Distinct public application and registration links per program',
    ['multi_program.programs_catalog'],
    [],
  ),
  sub(
    'multi_program.dropin_guest_checkout',
    'program_enrolment',
    '1-Page Guest Checkout',
    'Quick guest checkout for adult evening workshops and drop-in community tickets',
    [],
    [],
  ),
  sub(
    'multi_program.caregiver_attendance',
    'program_enrolment',
    'Attending Adult Roster',
    'Capture attending caregiver/parent name & liability waiver for parent-child cohorts (Little Willows)',
    [],
    [],
  ),
  sub(
    'multi_program.camp_deposits',
    'program_billing',
    'Camp Deposits & Scheduled Balance Billing',
    '$14 non-refundable camp deposit with scheduled balance invoicing',
    [],
    [],
  ),
  sub(
    'multi_program.work_trade_credits',
    'program_billing',
    'Work-Trade Credits & Grant Tiers',
    '$10/hr volunteer work-trade credit invoice line items & DEKKO foundation financial aid tiers',
    [],
    [],
  ),
]

export const ALL_SUBMODULE_KEYS: SubmoduleKey[] = SUBMODULE_DEFINITIONS.map((s) => s.key)
const SUBMODULE_BY_KEY = new Map<SubmoduleKey, SubmoduleDefinition>(SUBMODULE_DEFINITIONS.map((s) => [s.key, s]))

export const SUBMODULE_ALIASES: Record<string, SubmoduleKey[]> = {
  'admissions.inquiries_waitlist': ['enrolment.inquiry_waitlist'],
  'enrolment.inquiry_waitlist': ['admissions.inquiries_waitlist'],
  'admissions.registration_contracts': ['enrolment.offers_contracts'],
  'enrolment.offers_contracts': ['admissions.registration_contracts'],
  'attendance.daily_roster': ['attendance.student_roster'],
  'attendance.student_roster': ['attendance.daily_roster'],
  'portfolios.milestones_evidence': ['portfolios.living_portfolios'],
  'portfolios.living_portfolios': ['portfolios.milestones_evidence'],
  'scheduling.timetables_routines': ['scheduling.daily_sessions'],
  'scheduling.daily_sessions': ['scheduling.timetables_routines'],
  'scheduling.recurring_rooms': ['scheduling.recurring_series', 'classes.rosters_cohorts'],
  'scheduling.recurring_series': ['scheduling.recurring_rooms'],
}

export function isSubmoduleKey(value: unknown): value is SubmoduleKey {
  return typeof value === 'string' && SUBMODULE_BY_KEY.has(value as SubmoduleKey)
}

/** Selected keys plus all transitive dependencies; deduped, definition order, unknown keys ignored, cycle-safe. */
export function resolveSubmoduleDependencies(selectedKeys: SubmoduleKey[]): SubmoduleKey[] {
  const seen = new Set<SubmoduleKey>()
  const stack: SubmoduleKey[] = Array.isArray(selectedKeys) ? [...selectedKeys] : []
  while (stack.length) {
    const key = stack.pop()
    if (!isSubmoduleKey(key) || seen.has(key)) continue
    seen.add(key)
    for (const dep of SUBMODULE_BY_KEY.get(key)!.dependencies) stack.push(dep)
  }
  return ALL_SUBMODULE_KEYS.filter((key) => seen.has(key))
}

/**
 * Which submodules each legacy boolean controls.
 *
 * Legacy records have no switch for core submodules without a legacy parent, so those default ON.
 * Opt-in submodules with no default presets (such as multi_program.*) default OFF.
 */
export const LEGACY_MODULE_SUBMODULES: Record<ModuleKey, SubmoduleKey[]> = {
  portfolios: ['portfolios.living_portfolios', 'portfolios.narrative_reports'],
  curriculum: ['curriculum.activity_library', 'curriculum.weekly_themes', 'curriculum.whiteboard_studio', 'curriculum.assignments', 'curriculum.parent_education', 'curriculum.montessori'],
  gradebook: ['gradebook.academic_grading', 'gradebook.report_cards'],
  daily_care: ['daily_care.infant_toddler_routines'],
  health_safety: ['health_safety.medical_allergies', 'health_safety.emergency_pickups'],
  attendance: ['attendance.student_roster', 'attendance.kiosk_mode'],
  scheduling: ['scheduling.daily_sessions', 'scheduling.recurring_series', 'classes.rosters_cohorts'],
  billing: ['billing.tuition_invoicing', 'billing.online_payments', 'billing.tuition_plans', 'billing.receipts_ledger'],
  vouchers_esa: ['vouchers.esa_tracking', 'vouchers.split_payments'],
  feed: ['feed.classroom_moments'],
  communication: ['communication.direct_messaging', 'communication.broadcast_alerts'],
  forms: ['forms.builder_templates', 'forms.sharing_distribution', 'forms.responses_reminders'],
}

const SUBMODULE_LEGACY_PARENT = new Map<SubmoduleKey, ModuleKey>()
for (const legacyKey of ALL_MODULE_KEYS) {
  for (const subKey of LEGACY_MODULE_SUBMODULES[legacyKey]) SUBMODULE_LEGACY_PARENT.set(subKey, legacyKey)
}

function buildPreset(archetype: PresetArchetype): ModuleVisibility {
  const submodules = {} as Record<SubmoduleKey, boolean>
  for (const def of SUBMODULE_DEFINITIONS) submodules[def.key] = def.defaultPresets.includes(archetype)
  const legacy = {} as Record<ModuleKey, boolean>
  for (const key of ALL_MODULE_KEYS) legacy[key] = LEGACY_MODULE_SUBMODULES[key].some((s) => submodules[s])
  return { ...legacy, ...submodules, school_model: archetype }
}

export const ARCHETYPE_PRESETS: Record<PresetArchetype, ModuleVisibility> = {
  microschool: buildPreset('microschool'),
  hybrid_microschool: buildPreset('hybrid_microschool'),
  childcare: buildPreset('childcare'),
  elementary: buildPreset('elementary'),
}

export const DEFAULT_MODULE_VISIBILITY: ModuleVisibility = {
  ...ARCHETYPE_PRESETS.microschool,
}

export type ModuleCategoryKey = 'academics' | 'care' | 'operations' | 'finances' | 'community'

export interface ModuleCategory {
  id: ModuleCategoryKey
  label: string
  description: string
  modules: ModuleKey[]
}

export const MODULE_CATEGORIES: ModuleCategory[] = [
  {
    id: 'academics',
    label: 'Academics & Pedagogy',
    description: 'Curriculum design, project portfolios, and student assessment.',
    modules: ['portfolios', 'curriculum', 'gradebook'],
  },
  {
    id: 'care',
    label: 'Care & Wellness',
    description: 'Daily infant/toddler routines, health alerts, and emergency contacts.',
    modules: ['daily_care', 'health_safety'],
  },
  {
    id: 'operations',
    label: 'School Operations',
    description: 'Attendance rosters, check-in kiosks, and studio timetables.',
    modules: ['attendance', 'scheduling'],
  },
  {
    id: 'finances',
    label: 'Tuition & Funding',
    description: 'Invoicing, autopay, and state choice scholarship vouchers.',
    modules: ['billing', 'vouchers_esa'],
  },
  {
    id: 'community',
    label: 'Community & Enrollment',
    description: 'Family photo stream, messaging, and digital enrollment forms.',
    modules: ['communication', 'feed', 'forms'],
  },
]

export interface ModuleSetting {
  key: ModuleKey
  label: string
  description: string
  category: ModuleCategoryKey
  archetypes: Array<Exclude<SchoolArchetype, 'custom'>>
}

export const MODULE_SETTINGS: ModuleSetting[] = [
  {
    key: 'portfolios',
    label: 'Student Portfolios',
    description: 'Progress reports showcasing student mastery, project artifacts, and learning reflections.',
    category: 'academics',
    archetypes: ['microschool', 'hybrid_microschool'],
  },
  {
    key: 'curriculum',
    label: 'Curriculum & Units',
    description: 'Studio planning, theme-based projects, and mastery competencies.',
    category: 'academics',
    archetypes: ['microschool', 'hybrid_microschool', 'elementary'],
  },
  {
    key: 'gradebook',
    label: 'Gradebook & Report Cards',
    description: 'Traditional letter/percentage grades, weighted assignments, and formal report cards.',
    category: 'academics',
    archetypes: ['hybrid_microschool', 'elementary'],
  },
  {
    key: 'daily_care',
    label: 'Daily Care & Activity Logs',
    description: 'Nap times, bottle feedings, diapering, meal logs, and milestone updates for early learners.',
    category: 'care',
    archetypes: ['childcare'],
  },
  {
    key: 'health_safety',
    label: 'Health & Safety',
    description: 'Medical alerts, severe allergies, immunization records, and emergency pickup contacts.',
    category: 'care',
    archetypes: ['microschool', 'hybrid_microschool', 'childcare', 'elementary'],
  },
  {
    key: 'attendance',
    label: 'Attendance & Kiosk',
    description: 'Timestamped student check-in, pin-based kiosk mode, and staff timeclock.',
    category: 'operations',
    archetypes: ['microschool', 'hybrid_microschool', 'childcare', 'elementary'],
  },
  {
    key: 'scheduling',
    label: 'Classes & Timetables',
    description: 'Studio schedule, class calendar, learner routines, and recurring rooms.',
    category: 'operations',
    archetypes: ['microschool', 'hybrid_microschool', 'elementary'],
  },
  {
    key: 'billing',
    label: 'Tuition & Billing',
    description: 'Automated invoices, payment processing, family balances, and receipts.',
    category: 'finances',
    archetypes: ['microschool', 'hybrid_microschool', 'childcare', 'elementary'],
  },
  {
    key: 'vouchers_esa',
    label: 'ESA & Voucher Tracking',
    description: 'State Education Savings Account (ESA) direct invoicing, scholarship funds, and micro-grants.',
    category: 'finances',
    archetypes: ['microschool', 'hybrid_microschool'],
  },
  {
    key: 'feed',
    label: 'Photo Stream & Feed',
    description: 'Real-time classroom moments, photo albums, and daily highlights for parents.',
    category: 'community',
    archetypes: ['microschool', 'hybrid_microschool', 'childcare', 'elementary'],
  },
  {
    key: 'communication',
    label: 'Messages & Announcements',
    description: 'Direct family messaging, school-wide announcements, and emergency notices.',
    category: 'community',
    archetypes: ['microschool', 'hybrid_microschool', 'childcare', 'elementary'],
  },
  {
    key: 'forms',
    label: 'Forms & Waivers',
    description: 'Digital enrollment packets, medical releases, field trip permission slips, and waivers.',
    category: 'community',
    archetypes: ['microschool', 'hybrid_microschool', 'childcare', 'elementary'],
  },
]

export const ARCHETYPE_LABELS: Record<SchoolArchetype, { name: string; tag: string; description: string }> = {
  microschool: {
    name: 'Microschool',
    tag: 'Hero Model',
    description: 'Project-based learning, mastery portfolios, flexible schedules, and state ESA vouchers.',
  },
  hybrid_microschool: {
    name: 'Hybrid Microschool',
    tag: 'Hybrid Model',
    description: 'Online multi-age classes, Friday community projects, skill-level tutoring, mastery reporting and a gradebook.',
  },
  childcare: {
    name: 'Early Childhood & Daycare',
    tag: 'Care Focus',
    description: 'Infant/toddler daily activity logs, naps, meals, health alerts, and check-in kiosk.',
  },
  elementary: {
    name: 'Elementary Academy',
    tag: 'Academic Focus',
    description: 'Structured grade levels, curriculum units, formal gradebook, and attendance tracking.',
  },
  custom: {
    name: 'Custom Configuration',
    tag: 'Tailored',
    description: 'Fine-tuned module selection tailored to your unique learning model.',
  },
}

export function detectArchetype(visibility: ModuleVisibility): SchoolArchetype {
  if (!visibility || typeof visibility !== 'object') return 'custom'
  if (isSchoolArchetype(visibility.school_model)) return visibility.school_model

  const archetypes: Array<Exclude<SchoolArchetype, 'custom'>> = ['microschool', 'hybrid_microschool', 'childcare', 'elementary']

  for (const arch of archetypes) {
    const preset = ARCHETYPE_PRESETS[arch]
    const matches = ALL_MODULE_KEYS.every(
      (key) => Boolean(visibility[key]) === Boolean(preset[key]),
    )
    if (matches) return arch
  }

  return 'custom'
}

/**
 * Dual-read normalization.
 *
 * - Legacy-only record: each legacy boolean expands to its mapped submodules. Core submodules
 *   default on and opt-in submodules with no default presets default off.
 * - Record with submodule keys: explicit submodule booleans win, missing ones fall back to the
 *   legacy-expanded value. Legacy booleans are then written back (true iff any mapped child is on).
 *
 * Dependency / conflict rules (the same on both paths, so the result is a fixed point / idempotent):
 *   1. An explicit legacy boolean that contradicts the aggregate of its children (a legacy-style edit
 *      such as `{ ...saved, billing: false }`) overrides them, so old code keeps working.
 *   2. An explicitly enabled submodule pulls in its transitive dependencies (enabling them), EXCEPT
 *      a dependency whose legacy parent is explicitly false: the legacy "off" wins. This keeps legacy
 *      records verbatim (legacy toggles were always independent, e.g. vouchers_esa=true with
 *      billing=false stays as stored) and never re-enables something a school turned off.
 *   Inherited (non-explicit) submodule states are never cascaded off by dependencies.
 */
export function normalizeModuleVisibility(value: unknown): ModuleVisibility {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { ...DEFAULT_MODULE_VISIBILITY }
  }

  const raw = value as Record<string, unknown>
  const legacy = {} as Record<ModuleKey, boolean>
  for (const key of ALL_MODULE_KEYS) {
    legacy[key] = typeof raw[key] === 'boolean' ? (raw[key] as boolean) : DEFAULT_MODULE_VISIBILITY[key]
  }

  const state = {} as Record<SubmoduleKey, boolean>
  const isExplicit = new Set<SubmoduleKey>()
  for (const def of SUBMODULE_DEFINITIONS) {
    const parent = SUBMODULE_LEGACY_PARENT.get(def.key)
    const explicit = raw[def.key]
    if (typeof explicit === 'boolean') {
      state[def.key] = explicit
      isExplicit.add(def.key)
    } else {
      state[def.key] = def.defaultPresets.length === 0 ? false : (parent ? legacy[parent] : true)
    }
  }

  // Legacy-writer compatibility: old code toggles a legacy boolean on a record that already carries
  // submodule keys (`{ ...saved, billing: false }`). An explicit legacy boolean that contradicts the
  // aggregate of its children therefore wins and rewrites those children. New writers keep the two
  // consistent, so this only triggers for legacy-style edits.
  for (const key of ALL_MODULE_KEYS) {
    if (typeof raw[key] !== 'boolean') continue
    const children = LEGACY_MODULE_SUBMODULES[key]
    if (children.some((c) => state[c]) === raw[key]) continue
    for (const c of children) {
      if (raw[key] === true && SUBMODULE_BY_KEY.get(c)?.defaultPresets.length === 0) continue
      state[c] = raw[key] as boolean
      isExplicit.delete(c)
    }
  }

  const explicitOn = SUBMODULE_DEFINITIONS.filter((d) => isExplicit.has(d.key) && state[d.key]).map((d) => d.key)

  for (const key of resolveSubmoduleDependencies(explicitOn)) {
    const parent = SUBMODULE_LEGACY_PARENT.get(key)
    if (parent && raw[parent] === false) continue // an explicit legacy "off" is never silently overridden
    state[key] = true
  }

  const result = {} as ModuleVisibility
  for (const key of ALL_MODULE_KEYS) result[key] = LEGACY_MODULE_SUBMODULES[key].some((s) => state[s])
  for (const def of SUBMODULE_DEFINITIONS) result[def.key] = state[def.key]
  for (const alias of Object.keys(SUBMODULE_ALIASES)) {
    if (typeof raw[alias] === 'boolean') {
      result[alias as SubmoduleKey] = raw[alias] as boolean
    }
  }
  if (typeof raw.admissions === 'boolean') {
    (result as Record<string, unknown>).admissions = raw.admissions
  }

  if (isSchoolArchetype(raw.school_model)) result.school_model = raw.school_model
  if (typeof raw.onboarding_completed_at === 'string' && Number.isFinite(Date.parse(raw.onboarding_completed_at))) {
    result.onboarding_completed_at = raw.onboarding_completed_at
  }
  // Per-school newsletter section settings (see newsletter-settings.ts); kept verbatim, parsed on read.
  if (raw.newsletter_settings && typeof raw.newsletter_settings === 'object' && !Array.isArray(raw.newsletter_settings)) {
    result.newsletter_settings = raw.newsletter_settings as Record<string, unknown>
  }
  return result
}

/** Preserve a legacy school's inferred model on its first module edit. */
export function preserveSchoolModel(value: unknown, current: unknown): ModuleVisibility {
  const next = normalizeModuleVisibility(value === undefined ? current : value)
  const previous = normalizeModuleVisibility(current)
  const preserved = { ...next, school_model: next.school_model ?? detectArchetype(previous) }
  delete preserved.onboarding_completed_at
  if (previous.onboarding_completed_at) preserved.onboarding_completed_at = previous.onboarding_completed_at
  // Newsletter settings are only changed through /api/newsletters/settings, never by the module editor.
  delete preserved.newsletter_settings
  if (previous.newsletter_settings) preserved.newsletter_settings = previous.newsletter_settings
  return preserved
}
