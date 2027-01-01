import {
  hasCareRoutineEnvironment,
  normalizeEnvironments,
  type MontessoriEnvironment,
} from './montessori-environments'

export type ModuleKey =
  | 'curriculum'     // Montessori Records & Parent Education
  | 'daily_care'     // Naps, Meals, Diapers & Infant Care Logs
  | 'health_safety'  // Allergies, Medical Alerts & Emergency Pickup Contacts
  | 'attendance'     // Attendance Roster, Door Tablet Kiosk & Timeclock
  | 'scheduling'     // Classes & Rosters
  | 'billing'        // Tuition Invoicing & Family Balances
  | 'vouchers_esa'   // Childcare Subsidies & Subsidy Split-Pay (key name kept for stored records)
  | 'feed'           // Family Photo Stream & Daily Feed
  | 'communication'  // Messages & Announcements
  | 'forms'          // Digital Forms, Enrollment Packets & Waivers

export type SchoolArchetype = 'microschool' | 'hybrid_microschool' | 'childcare' | 'elementary' | 'custom'

export type ModuleVisibility = Record<ModuleKey, boolean> &
  Partial<Record<SubmoduleKey, boolean>> & {
    school_model?: SchoolArchetype
    onboarding_completed_at?: string
    policy_consent_required?: boolean
    /** Montessori environments the school offers (Nido, Toddler, Primary). Absent on older records. */
    environments?: MontessoriEnvironment[]
  }

export function isSchoolArchetype(value: unknown): value is SchoolArchetype {
  return value === 'microschool' || value === 'hybrid_microschool' || value === 'childcare' || value === 'elementary' || value === 'custom'
}

export const ALL_MODULE_KEYS: ModuleKey[] = [
  'curriculum',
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
// Removed features (Phase 0). Schools keep these keys in their stored module_visibility JSON.
// They are read only to keep archetype detection and legacy-style edits stable, and are never
// written back: normalizeModuleVisibility drops them.
// ---------------------------------------------------------------------------

/** Legacy module booleans whose features were removed (mastery portfolios, gradebook). */
export const REMOVED_LEGACY_MODULE_KEYS = ['portfolios', 'gradebook'] as const

/**
 * Removed submodules, by the legacy module they belonged to. A stored `true` still counts towards
 * its legacy parent so a legacy-style edit does not switch on a kept sibling by mistake.
 */
const REMOVED_SUBMODULES_BY_LEGACY_PARENT: Partial<Record<ModuleKey, string[]>> = {
  curriculum: ['curriculum.activity_library', 'curriculum.weekly_themes', 'curriculum.whiteboard_studio', 'curriculum.assignments'],
  scheduling: ['scheduling.daily_sessions', 'scheduling.recurring_series'],
}

/** Renamed submodule keys: old stored key -> current key. The old value is read when the new key is absent. */
export const RENAMED_SUBMODULE_KEYS: Record<string, SubmoduleKey> = {
  'vouchers.esa_tracking': 'vouchers.childcare_subsidies',
}

/**
 * The legacy module booleans each archetype preset had before Phase 0, frozen. Records written before
 * the removal (they still carry `portfolios` / `gradebook`) are matched against these, so removing
 * features never moves a school to another archetype or to 'custom'.
 */
const LEGACY_ARCHETYPE_SIGNATURES: Record<PresetArchetype, Record<string, boolean>> = {
  microschool: {
    portfolios: true, curriculum: true, gradebook: false, daily_care: false, health_safety: true, attendance: true,
    scheduling: true, billing: true, vouchers_esa: true, feed: false, communication: true, forms: true,
  },
  hybrid_microschool: {
    portfolios: true, curriculum: true, gradebook: true, daily_care: false, health_safety: true, attendance: true,
    scheduling: true, billing: true, vouchers_esa: true, feed: false, communication: true, forms: true,
  },
  childcare: {
    portfolios: false, curriculum: false, gradebook: false, daily_care: true, health_safety: true, attendance: true,
    scheduling: true, billing: true, vouchers_esa: false, feed: true, communication: true, forms: true,
  },
  elementary: {
    portfolios: true, curriculum: true, gradebook: true, daily_care: false, health_safety: true, attendance: true,
    scheduling: true, billing: true, vouchers_esa: true, feed: false, communication: true, forms: true,
  },
}

function hasRemovedLegacyKeys(raw: Record<string, unknown>): boolean {
  return REMOVED_LEGACY_MODULE_KEYS.some((key) => typeof raw[key] === 'boolean')
}

// ---------------------------------------------------------------------------
// 3-tier capability taxonomy: Domain -> Module -> Submodule.
// The legacy `ModuleKey` booleans remain the stored/consumed contract;
// submodules are an additive layer that is dual-read by normalizeModuleVisibility.
// ---------------------------------------------------------------------------

export type DomainKey = 'admissions' | 'academics' | 'operations' | 'finance' | 'community' | 'administration'

export type ModuleDefinitionKey =
  | 'students_families' | 'enrolment_pipeline' | 'forms_waivers'
  | 'classes_cohorts' | 'curriculum_pedagogy'
  | 'attendance_presence' | 'daily_care_logs' | 'health_safety' | 'emergency_evacuation'
  | 'tuition_billing' | 'vouchers_esa' | 'staff_teachers' | 'payroll_compensation'
  | 'communication_messages' | 'newsletters' | 'feed'
  | 'settings' | 'roles' | 'copilot'

export type SubmoduleKey =
  | 'students.directory' | 'students.family_linking'
  | 'enrolment.inquiry_waitlist' | 'enrolment.offers_contracts'
  | 'forms.builder_templates' | 'forms.sharing_distribution' | 'forms.responses_reminders'
  | 'classes.rosters_cohorts'
  | 'attendance.student_roster' | 'attendance.kiosk_mode'
  | 'daily_care.infant_toddler_routines'
  | 'health_safety.medical_allergies' | 'health_safety.emergency_pickups'
  | 'safety.evacuation_manifest' | 'safety.drill_records'
  | 'billing.tuition_invoicing' | 'billing.online_payments' | 'billing.tuition_plans' | 'billing.receipts_ledger'
  | 'vouchers.childcare_subsidies' | 'vouchers.split_payments'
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
  // Capability aliases
  | 'admissions.inquiries_waitlist'
  | 'admissions.registration_contracts'
  | 'attendance.daily_roster'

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
  { key: 'community', name: 'Communication' },
  { key: 'admissions', name: 'Children & Admissions' },
  { key: 'academics', name: 'Classrooms & Montessori' },
  { key: 'operations', name: 'Daily Operations & Care' },
  { key: 'finance', name: 'Finance' },
  { key: 'administration', name: 'Administration' },
]

export const MODULE_DEFINITIONS: ModuleDefinition[] = [
  { key: 'students_families', name: 'Children & Families', domain: 'admissions' },
  { key: 'enrolment_pipeline', name: 'Enrollment Pipeline', domain: 'admissions' },
  { key: 'forms_waivers', name: 'Forms & Waivers', domain: 'admissions' },
  { key: 'classes_cohorts', name: 'Classes & Rosters', domain: 'academics' },
  { key: 'curriculum_pedagogy', name: 'Montessori Records & Parent Education', domain: 'academics' },
  { key: 'attendance_presence', name: 'Attendance & Presence', domain: 'operations' },
  { key: 'daily_care_logs', name: 'Daily Care Logs', domain: 'operations' },
  { key: 'health_safety', name: 'Health & Safety', domain: 'operations' },
  { key: 'emergency_evacuation', name: 'Emergency Evacuation & Campus Safety', domain: 'operations' },
  { key: 'tuition_billing', name: 'Tuition & Family Billing (Inbound Revenue)', domain: 'finance' },
  { key: 'vouchers_esa', name: 'Childcare Subsidies (Inbound Revenue)', domain: 'finance' },
  { key: 'staff_teachers', name: 'Staff & Teachers (Outbound Operations)', domain: 'finance' },
  { key: 'payroll_compensation', name: 'Payroll & Compensation (Outbound Expenses)', domain: 'finance' },
  { key: 'communication_messages', name: 'Messages & Announcements', domain: 'community' },
  { key: 'newsletters', name: 'Newsletters', domain: 'community' },
  { key: 'feed', name: 'Photo Stream & Feed', domain: 'community' },
  { key: 'settings', name: 'School Settings', domain: 'administration' },
  { key: 'roles', name: 'Roles & Permissions', domain: 'administration' },
  { key: 'copilot', name: 'AI School Copilot', domain: 'administration' },
]

export const ALL_PRESETS: PresetArchetype[] = ['microschool', 'hybrid_microschool', 'childcare', 'elementary']
export const NO_CHILDCARE_PRESETS: PresetArchetype[] = ['microschool', 'hybrid_microschool', 'elementary']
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
  sub('students.directory', 'students_families', 'Child Directory & Profiles', 'Searchable child records with profiles, contact details and enrollment status.'),
  sub('students.family_linking', 'students_families', 'Family Relationships & Guardians', 'Link children to parents and guardians, including shared and split households.'),
  sub('enrolment.inquiry_waitlist', 'enrolment_pipeline', 'Inquiries & Waitlist', 'Capture expressions of interest and manage the waiting list for open places.'),
  sub('enrolment.offers_contracts', 'enrolment_pipeline', 'Admissions Offers & Registration', 'Issue admission offers and complete registration and enrollment contracts.'),
  sub('forms.builder_templates', 'forms_waivers', 'Form Builder & Template Library', 'Build custom forms or start from ready-made enrollment, medical and waiver templates.'),
  sub('forms.sharing_distribution', 'forms_waivers', 'Universal Share Links & Portal Availability', 'Share forms with a link or make them available inside the family portal.'),
  sub('forms.responses_reminders', 'forms_waivers', 'Submission Review & 1-Click Reminders', 'Review submissions and nudge families who have not responded with one click.'),
  sub('classes.rosters_cohorts', 'classes_cohorts', 'Classrooms & Rosters', 'Organise children into classrooms with their guides.'),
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
    'Montessori Records',
    'Child-wise individualized learning plans, AMI Montessori areas (Practical Life, Sensorial, Language, Mathematics, Cultural), and observation tracking.',
    [],
    [], // Empty defaultPresets: OFF by default for all archetypes!
  ),
  sub('attendance.student_roster', 'attendance_presence', 'Daily Attendance Roster', 'Mark daily check-in and check-out for every child.'),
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
  sub('vouchers.childcare_subsidies', 'vouchers_esa', 'Childcare Subsidies', 'Track childcare subsidy funding (such as MA EEC) against tuition.', ['billing.tuition_invoicing'], NO_CHILDCARE_PRESETS),
  sub('vouchers.split_payments', 'vouchers_esa', 'Subsidy Split-Pay', 'Split an invoice between the subsidy and the family co-payment.', ['vouchers.childcare_subsidies'], NO_CHILDCARE_PRESETS),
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
  sub('copilot.assistant', 'copilot', 'AI School Assistant', 'Conversational AI copilot drawer for parent message drafting, policy Q&A, and quick school queries.'),
  sub('copilot.automated_actions', 'copilot', 'Autonomous School Actions', 'Copilot-executed operations and automated drafting (e.g. running multi-step enrollment workflows).', ['copilot.assistant']),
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
 * Opt-in submodules with no default presets (such as curriculum.montessori) default OFF.
 */
export const LEGACY_MODULE_SUBMODULES: Record<ModuleKey, SubmoduleKey[]> = {
  curriculum: ['curriculum.parent_education', 'curriculum.montessori'],
  daily_care: ['daily_care.infant_toddler_routines'],
  health_safety: ['health_safety.medical_allergies', 'health_safety.emergency_pickups'],
  attendance: ['attendance.student_roster', 'attendance.kiosk_mode'],
  scheduling: ['classes.rosters_cohorts'],
  billing: ['billing.tuition_invoicing', 'billing.online_payments', 'billing.tuition_plans', 'billing.receipts_ledger'],
  vouchers_esa: ['vouchers.childcare_subsidies', 'vouchers.split_payments'],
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

export type ModuleCategoryKey = 'academics' | 'care' | 'operations' | 'finances' | 'community' | 'admissions'

export interface ModuleCategory {
  id: ModuleCategoryKey
  label: string
  description: string
  modules: ModuleKey[]
}

export const MODULE_CATEGORIES: ModuleCategory[] = [
  {
    id: 'community',
    label: 'Communication',
    description: 'Direct messaging, announcements, and family photo stream.',
    modules: ['communication', 'feed'],
  },
  {
    id: 'admissions',
    label: 'Children & Admissions',
    description: 'Digital forms, enrollment packets, and liability waivers.',
    modules: ['forms'],
  },
  {
    id: 'academics',
    label: 'Montessori & Family Learning',
    description: 'Montessori lesson records, child plans, and parent education.',
    modules: ['curriculum'],
  },
  {
    id: 'operations',
    label: 'Daily Operations & Care',
    description: 'Attendance rosters, check-in kiosks, classrooms, and daily care.',
    modules: ['attendance', 'scheduling', 'daily_care', 'health_safety'],
  },
  {
    id: 'finances',
    label: 'Finance',
    description: 'Invoicing, autopay, and childcare subsidies.',
    modules: ['billing', 'vouchers_esa'],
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
    key: 'curriculum',
    label: 'Montessori Records & Parent Education',
    description: 'Montessori lesson records, individual child plans, and parent education courses.',
    category: 'academics',
    archetypes: ['microschool', 'hybrid_microschool', 'elementary'],
  },
  {
    key: 'daily_care',
    label: 'Daily Care & Activity Logs',
    description: 'Nap times, bottle feedings, diapering, meal logs, and milestone updates for early learners.',
    category: 'operations',
    archetypes: ['childcare'],
  },
  {
    key: 'health_safety',
    label: 'Health & Safety',
    description: 'Medical alerts, severe allergies, immunization records, and emergency pickup contacts.',
    category: 'operations',
    archetypes: ['microschool', 'hybrid_microschool', 'childcare', 'elementary'],
  },
  {
    key: 'attendance',
    label: 'Attendance & Kiosk',
    description: 'Timestamped check-in, pin-based kiosk mode, and staff timeclock.',
    category: 'operations',
    archetypes: ['microschool', 'hybrid_microschool', 'childcare', 'elementary'],
  },
  {
    key: 'scheduling',
    label: 'Classes & Rosters',
    description: 'Classrooms, class rosters, and guide assignments.',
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
    label: 'Childcare Subsidies',
    description: 'Childcare subsidy tracking (such as MA EEC) and subsidy split-pay co-payments.',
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
    category: 'admissions',
    archetypes: ['microschool', 'hybrid_microschool', 'childcare', 'elementary'],
  },
]

export const ARCHETYPE_LABELS: Record<SchoolArchetype, { name: string; tag: string; description: string }> = {
  microschool: {
    name: 'Microschool',
    tag: 'Hero Model',
    description: 'Mixed-age classrooms, family communication, tuition billing, and childcare subsidies.',
  },
  hybrid_microschool: {
    name: 'Hybrid Microschool',
    tag: 'Hybrid Model',
    description: 'Mixed-age classrooms with flexible attendance, family communication, and tuition billing.',
  },
  childcare: {
    name: 'Early Childhood & Daycare',
    tag: 'Care Focus',
    description: 'Infant/toddler daily activity logs, naps, meals, health alerts, and check-in kiosk.',
  },
  elementary: {
    name: 'Elementary Academy',
    tag: 'Academic Focus',
    description: 'Structured age groups, newsletters, and attendance tracking.',
  },
  custom: {
    name: 'Custom Configuration',
    tag: 'Tailored',
    description: 'Fine-tuned module selection tailored to your unique learning model.',
  },
}

/**
 * The school's archetype: its stored `school_model` when valid, otherwise the preset whose legacy
 * booleans it matches. Records written before Phase 0 (they still carry the removed `portfolios` /
 * `gradebook` booleans) are matched against the frozen pre-removal signatures, so they resolve to
 * the same archetype as before. Missing booleans count as off.
 */
export function detectArchetype(visibility: ModuleVisibility): SchoolArchetype {
  if (!visibility || typeof visibility !== 'object') return 'custom'
  if (isSchoolArchetype(visibility.school_model)) return visibility.school_model
  const raw = visibility as unknown as Record<string, unknown>
  const legacy = hasRemovedLegacyKeys(raw)

  for (const arch of ALL_PRESETS) {
    const expected: Record<string, unknown> = legacy ? LEGACY_ARCHETYPE_SIGNATURES[arch] : ARCHETYPE_PRESETS[arch]
    const keys: string[] = legacy ? Object.keys(LEGACY_ARCHETYPE_SIGNATURES[arch]) : ALL_MODULE_KEYS
    if (keys.every((key) => Boolean(raw[key]) === Boolean(expected[key]))) return arch
  }

  return 'custom'
}

/** Archetype of a pre-Phase 0 record without `school_model`, exactly as the old detection read it. */
function inferLegacyArchetype(raw: Record<string, unknown>, normalized: ModuleVisibility): SchoolArchetype {
  const signature: Record<string, boolean> = {}
  for (const key of Object.keys(LEGACY_ARCHETYPE_SIGNATURES.microschool)) {
    if (typeof raw[key] === 'boolean') signature[key] = raw[key] as boolean
    else if ((ALL_MODULE_KEYS as string[]).includes(key)) signature[key] = Boolean(normalized[key as ModuleKey])
    else signature[key] = LEGACY_ARCHETYPE_SIGNATURES.microschool[key] // the old default record
  }
  for (const arch of ALL_PRESETS) {
    const expected = LEGACY_ARCHETYPE_SIGNATURES[arch]
    if (Object.keys(expected).every((key) => signature[key] === expected[key])) return arch
  }
  return 'custom'
}

/** Explicit boolean for a submodule, reading its pre-rename key when the current key is absent. */
function explicitSubmoduleValue(raw: Record<string, unknown>, key: SubmoduleKey): boolean | undefined {
  if (typeof raw[key] === 'boolean') return raw[key] as boolean
  for (const [oldKey, newKey] of Object.entries(RENAMED_SUBMODULE_KEYS)) {
    if (newKey === key && typeof raw[oldKey] === 'boolean') return raw[oldKey] as boolean
  }
  return undefined
}

/**
 * Dual-read normalization.
 *
 * - Legacy-only record: each legacy boolean expands to its mapped submodules. Core submodules
 *   default on and opt-in submodules with no default presets default off.
 * - Record with submodule keys: explicit submodule booleans win, missing ones fall back to the
 *   legacy-expanded value. Legacy booleans are then written back (true iff any mapped child is on).
 * - Keys of removed features (Phase 0) are accepted and dropped from the result. A record written
 *   before the removal, without a `school_model`, gets the archetype it resolved to before, so the
 *   dropped keys never change how the school is classified.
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
    const explicit = explicitSubmoduleValue(raw, def.key)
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
  // consistent, so this only triggers for legacy-style edits. A stored `true` on a removed child
  // still counts towards the aggregate, so it never switches a kept sibling on.
  for (const key of ALL_MODULE_KEYS) {
    if (typeof raw[key] !== 'boolean') continue
    const children = LEGACY_MODULE_SUBMODULES[key]
    const removedChildOn = (REMOVED_SUBMODULES_BY_LEGACY_PARENT[key] ?? []).some((c) => raw[c] === true)
    if ((children.some((c) => state[c]) || removedChildOn) === raw[key]) continue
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
  else if (hasRemovedLegacyKeys(raw)) result.school_model = inferLegacyArchetype(raw, result)
  if (typeof raw.onboarding_completed_at === 'string' && Number.isFinite(Date.parse(raw.onboarding_completed_at))) {
    result.onboarding_completed_at = raw.onboarding_completed_at
  }
  const environments = normalizeEnvironments(raw.environments)
  if (environments.length > 0) result.environments = environments
  return result
}

/** Preserve a legacy school's inferred model on its first module edit. */
export function preserveSchoolModel(value: unknown, current: unknown): ModuleVisibility {
  const source = value === undefined ? current : value
  const next = normalizeModuleVisibility(source)
  const previous = normalizeModuleVisibility(current)
  const sourceModel =
    source && typeof source === 'object' && !Array.isArray(source)
      ? (source as Record<string, unknown>).school_model
      : undefined
  const preserved = {
    ...next,
    school_model: isSchoolArchetype(sourceModel) ? sourceModel : detectArchetype(previous),
  }
  delete preserved.onboarding_completed_at
  if (previous.onboarding_completed_at) preserved.onboarding_completed_at = previous.onboarding_completed_at
  // A writer that does not know about environments (operator settings, legacy-style edits) keeps
  // the school's stored environments. Only a record that carries `environments` changes them.
  const sourceHasEnvironments =
    source && typeof source === 'object' && !Array.isArray(source) && 'environments' in (source as Record<string, unknown>)
  if (!sourceHasEnvironments && previous.environments) preserved.environments = previous.environments
  return preserved
}

// ---------------------------------------------------------------------------
// Montessori school preset (admin "Create School").
// ---------------------------------------------------------------------------

/**
 * `school_model` stored for new Montessori schools. The archetype list is legacy and is being
 * consolidated; 'microschool' is the engine value existing Montessori tenants already run on
 * (the default record), so navigation, roll call, role management and onboarding behave exactly
 * as they do for those schools. It is never shown in the Montessori admin UI.
 */
export const MONTESSORI_SCHOOL_MODEL: PresetArchetype = 'microschool'

/** Submodules that only make sense when the school runs a Nido or Toddler environment. */
export const CARE_ROUTINE_SUBMODULES: SubmoduleKey[] = ['daily_care.infant_toddler_routines']

/**
 * Module flags for a new Montessori school: every Montessori operations feature on, with infant and
 * toddler care routines (feeding, diapering, sleep) on only when Nido or Toddler is offered.
 */
export function buildMontessoriPreset(environments: readonly MontessoriEnvironment[]): ModuleVisibility {
  const envs = normalizeEnvironments([...environments])
  const careRoutines = hasCareRoutineEnvironment(envs)
  const flags: Record<string, unknown> = {}
  for (const def of SUBMODULE_DEFINITIONS) {
    flags[def.key] = CARE_ROUTINE_SUBMODULES.includes(def.key) ? careRoutines : true
  }
  for (const key of ALL_MODULE_KEYS) flags[key] = LEGACY_MODULE_SUBMODULES[key].some((s) => flags[s] === true)
  if (envs.length > 0) flags.environments = envs
  const preset = normalizeModuleVisibility(flags)
  preset.school_model = MONTESSORI_SCHOOL_MODEL
  return preset
}
