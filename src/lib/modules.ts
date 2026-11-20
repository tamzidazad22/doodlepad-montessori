export type ModuleKey =
  | 'portfolios'     // Progress Reports & Student Mastery
  | 'curriculum'     // Studio Planning & Inquiry Curriculum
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

export type ModuleVisibility = Record<ModuleKey, boolean> & { school_model?: SchoolArchetype; onboarding_completed_at?: string }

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

export const ARCHETYPE_PRESETS: Record<Exclude<SchoolArchetype, 'custom'>, ModuleVisibility> = {
  microschool: {
    portfolios: true,
    curriculum: true,
    gradebook: true,
    daily_care: true,
    health_safety: true,
    attendance: true,
    scheduling: true,
    billing: true,
    vouchers_esa: true,
    feed: true,
    communication: true,
    forms: true,
    school_model: 'microschool',
  },
  hybrid_microschool: {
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
  },
  childcare: {
    portfolios: true,
    curriculum: true,
    gradebook: true,
    daily_care: true,
    health_safety: true,
    attendance: true,
    scheduling: true,
    billing: true,
    vouchers_esa: true,
    feed: true,
    communication: true,
    forms: true,
    school_model: 'childcare',
  },
  elementary: {
    portfolios: true,
    curriculum: true,
    gradebook: true,
    daily_care: true,
    health_safety: true,
    attendance: true,
    scheduling: true,
    billing: true,
    vouchers_esa: true,
    feed: true,
    communication: true,
    forms: true,
    school_model: 'elementary',
  },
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
    description: 'Studio planning, inquiry units, and mastery competencies.',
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
    description: 'Inquiry-led learning, mastery portfolios, flexible schedules, and state ESA vouchers.',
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

export function normalizeModuleVisibility(value: unknown): ModuleVisibility {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { ...DEFAULT_MODULE_VISIBILITY }
  }

  const raw = value as Record<string, unknown>
  const result: Partial<ModuleVisibility> = {}

  for (const key of ALL_MODULE_KEYS) {
    if (typeof raw[key] === 'boolean') {
      result[key] = raw[key] as boolean
    } else {
      result[key] = DEFAULT_MODULE_VISIBILITY[key]
    }
  }

  if (isSchoolArchetype(raw.school_model)) result.school_model = raw.school_model
  if (typeof raw.onboarding_completed_at === 'string' && Number.isFinite(Date.parse(raw.onboarding_completed_at))) {
    result.onboarding_completed_at = raw.onboarding_completed_at
  }
  return result as ModuleVisibility
}

/** Preserve a legacy school's inferred model on its first module edit. */
export function preserveSchoolModel(value: unknown, current: unknown): ModuleVisibility {
  const next = normalizeModuleVisibility(value === undefined ? current : value)
  const previous = normalizeModuleVisibility(current)
  const preserved = { ...next, school_model: next.school_model ?? detectArchetype(previous) }
  delete preserved.onboarding_completed_at
  if (previous.onboarding_completed_at) preserved.onboarding_completed_at = previous.onboarding_completed_at
  return preserved
}
