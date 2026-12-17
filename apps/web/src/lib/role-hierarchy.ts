export type PlatformRole =
  | 'super_admin'
  | 'admin'
  | 'school_admin'
  | 'teacher'
  | 'parent'
  | 'student'

export interface RoleConfig {
  key: PlatformRole
  rank: number // Lower number = higher authority (1 is highest)
  label: string
  shortLabel: string
  levelName: string
  description: string
  badgeBg: string
  badgeText: string
  badgeBorder: string
  color: string
}

export const ROLE_CONFIGS: Record<PlatformRole, RoleConfig> = {
  super_admin: {
    key: 'super_admin',
    rank: 1,
    label: 'Super Admin',
    shortLabel: 'Super Admin',
    levelName: 'Level 1',
    description: 'Supreme platform authority. Can configure system, manage all admins, schools, and users.',
    badgeBg: 'bg-purple-100',
    badgeText: 'text-purple-800',
    badgeBorder: 'border-purple-300',
    color: '#7C3AED',
  },
  admin: {
    key: 'admin',
    rank: 2,
    label: 'Platform Admin',
    shortLabel: 'Admin',
    levelName: 'Level 2',
    description: 'Platform management. Can provision schools, manage platform users, and review operations.',
    badgeBg: 'bg-blue-100',
    badgeText: 'text-blue-800',
    badgeBorder: 'border-blue-300',
    color: '#2563EB',
  },
  school_admin: {
    key: 'school_admin',
    rank: 3,
    label: 'School Admin',
    shortLabel: 'School Admin',
    levelName: 'Level 3',
    description: 'School operator or principal with full operational authority over their school.',
    badgeBg: 'bg-emerald-100',
    badgeText: 'text-emerald-800',
    badgeBorder: 'border-emerald-300',
    color: '#059669',
  },
  teacher: {
    key: 'teacher',
    rank: 4,
    label: 'Teacher / Guide',
    shortLabel: 'Teacher',
    levelName: 'Level 4',
    description: 'Faculty member managing classrooms, curriculum delivery, sessions, and grading.',
    badgeBg: 'bg-teal-100',
    badgeText: 'text-teal-800',
    badgeBorder: 'border-teal-300',
    color: '#0D9488',
  },
  parent: {
    key: 'parent',
    rank: 5,
    label: 'Parent / Guardian',
    shortLabel: 'Parent',
    levelName: 'Level 5',
    description: 'Family account. Can manage enrolled children, view schedules, and pay invoices.',
    badgeBg: 'bg-amber-100',
    badgeText: 'text-amber-800',
    badgeBorder: 'border-amber-300',
    color: '#D97706',
  },
  student: {
    key: 'student',
    rank: 6,
    label: 'Student',
    shortLabel: 'Student',
    levelName: 'Level 6',
    description: 'Learner account. Can attend sessions, work on assignments, and view grades.',
    badgeBg: 'bg-indigo-100',
    badgeText: 'text-indigo-800',
    badgeBorder: 'border-indigo-300',
    color: '#6366F1',
  },
}

export const ALL_ROLES: PlatformRole[] = [
  'super_admin',
  'admin',
  'school_admin',
  'teacher',
  'parent',
  'student',
]

export interface PermissionDefinition {
  id: string
  label: string
  description: string
  category: 'Platform' | 'School Operations' | 'Curriculum & Teaching' | 'Family & Student'
}

export const PERMISSION_DEFINITIONS: PermissionDefinition[] = [
  // Platform
  {
    id: 'manage_platform_admins',
    label: 'Manage Platform Admins',
    description: 'Invite, promote, and configure platform administrators.',
    category: 'Platform',
  },
  {
    id: 'manage_schools',
    label: 'Manage Schools & Provisioning',
    description: 'Create, modify, archive, and provision schools and client profiles.',
    category: 'Platform',
  },
  {
    id: 'manage_all_users',
    label: 'Manage All Users',
    description: 'Edit profiles, reset passwords, and manage accounts platform-wide.',
    category: 'Platform',
  },
  {
    id: 'manage_platform_billing',
    label: 'Platform Billing & Subscriptions',
    description: 'View and manage platform-level subscription plans and payments.',
    category: 'Platform',
  },
  {
    id: 'manage_pilot_requests',
    label: 'Pilot Requests & Leads',
    description: 'Review and manage inbound school pilot inquiries and lead statuses.',
    category: 'Platform',
  },

  // School Operations
  {
    id: 'manage_school_settings',
    label: 'School Settings & Branding',
    description: 'Update school name, logo, timezone, currency, and operational details.',
    category: 'School Operations',
  },
  {
    id: 'manage_classes',
    label: 'Manage Classes & Cohorts',
    description: 'Create and configure grades, cohorts, sections, and class rosters.',
    category: 'School Operations',
  },
  {
    id: 'manage_staff',
    label: 'Manage Staff & Teachers',
    description: 'Invite, assign, and manage teacher profiles and permissions.',
    category: 'School Operations',
  },
  {
    id: 'manage_admissions',
    label: 'Admissions & Enrollment',
    description: 'Review enrollment applications and admit students.',
    category: 'School Operations',
  },
  {
    id: 'manage_school_billing',
    label: 'School Invoices & Tuition',
    description: 'Create tuition invoices, connect Stripe, and record offline payments.',
    category: 'School Operations',
  },
  {
    id: 'manage_announcements',
    label: 'School Announcements',
    description: 'Publish notices and email bulletins to the entire school or specific classes.',
    category: 'School Operations',
  },
  {
    id: 'manage_programs',
    label: 'Manage Campus Programs & Offerings',
    description: 'Configure multi-program campus structures, age brackets, cohorts, and guest checkouts.',
    category: 'School Operations',
  },

  // Curriculum & Teaching
  {
    id: 'manage_curriculum',
    label: 'Curriculum Catalog & Planning',
    description: 'Author, assign, and manage curriculum plans and subjects.',
    category: 'Curriculum & Teaching',
  },
  {
    id: 'grade_assignments',
    label: 'Grade & Review Student Work',
    description: 'Review student submissions, provide feedback, and record marks.',
    category: 'Curriculum & Teaching',
  },
  {
    id: 'take_attendance',
    label: 'Record Session Attendance',
    description: 'Check in students and mark attendance for scheduled sessions.',
    category: 'Curriculum & Teaching',
  },
  {
    id: 'message_families',
    label: 'Message Families & Students',
    description: 'Direct communication with enrolled learners and their parents.',
    category: 'Curriculum & Teaching',
  },

  // Family & Student
  {
    id: 'manage_children',
    label: 'Manage Child Profiles',
    description: 'Update medical notes, emergency contacts, and child details.',
    category: 'Family & Student',
  },
  {
    id: 'pay_invoices',
    label: 'Pay Tuition Invoices',
    description: 'Settle invoices and view receipt history in parent portal.',
    category: 'Family & Student',
  },
  {
    id: 'submit_work',
    label: 'Submit Assignments',
    description: 'Upload learning artifacts and complete session tasks in student portal.',
    category: 'Family & Student',
  },
]

export const ROLE_DEFAULT_PERMISSIONS: Record<PlatformRole, string[]> = {
  super_admin: PERMISSION_DEFINITIONS.map((p) => p.id),
  admin: [
    'manage_schools',
    'manage_all_users',
    'manage_platform_billing',
    'manage_pilot_requests',
    'manage_school_settings',
    'manage_classes',
    'manage_curriculum',
    'manage_programs',
  ],
  school_admin: [
    'manage_school_settings',
    'manage_classes',
    'manage_curriculum',
    'manage_staff',
    'manage_admissions',
    'manage_school_billing',
    'manage_announcements',
    'manage_programs',
    'message_families',
    'grade_assignments',
    'take_attendance',
  ],
  teacher: [
    'manage_curriculum',
    'grade_assignments',
    'take_attendance',
    'message_families',
    'manage_announcements',
  ],
  parent: ['manage_children', 'pay_invoices', 'message_families'],
  student: ['submit_work', 'message_families'],
}

/**
 * Checks whether an actor can edit a target user according to the hierarchy:
 * "each level can edit people below them or at their level"
 */
export function canActorEditTarget(
  actor: { role: PlatformRole; schoolId?: string | null },
  target: {
    role: PlatformRole
    schoolId?: string | null
    isPrimarySuperAdmin?: boolean
    id?: string
    actorId?: string
  },
): { allowed: boolean; reason?: string } {
  const actorRank = ROLE_CONFIGS[actor.role]?.rank ?? 99
  const targetRank = ROLE_CONFIGS[target.role]?.rank ?? 99

  // Protection: Primary Super Admin cannot be edited by anyone other than themselves or another super admin
  if (target.isPrimarySuperAdmin && actor.role !== 'super_admin') {
    return {
      allowed: false,
      reason: 'Only a Super Admin can modify the Super Admin account.',
    }
  }

  // Non-super-admins cannot edit a super_admin
  if (target.role === 'super_admin' && actor.role !== 'super_admin') {
    return {
      allowed: false,
      reason: 'Platform Admins cannot modify a Super Admin.',
    }
  }

  // Hierarchy check: actor can edit people at their level or below them
  if (actorRank > targetRank) {
    return {
      allowed: false,
      reason: `You cannot edit users with a higher rank than your own (${ROLE_CONFIGS[target.role]?.label}).`,
    }
  }

  // School boundary check: school-level roles can only manage users in their own school
  if (actor.role === 'school_admin') {
    if (target.role === 'super_admin' || target.role === 'admin') {
      return { allowed: false, reason: 'School Admins cannot edit Platform Admins.' }
    }
    if (actor.schoolId && target.schoolId && actor.schoolId !== target.schoolId) {
      return { allowed: false, reason: 'You can only edit users within your own school.' }
    }
  }

  return { allowed: true }
}

/**
 * Checks whether an actor can assign a new role to a target.
 * An actor can only assign roles that are at or below their level.
 */
export function canActorAssignRole(
  actorRole: PlatformRole,
  newRole: PlatformRole,
): boolean {
  const actorRank = ROLE_CONFIGS[actorRole]?.rank ?? 99
  const newRank = ROLE_CONFIGS[newRole]?.rank ?? 99
  return actorRank <= newRank
}
