/**
 * Pure consolidation + filtering logic for the "Users & Roles" management workspace.
 *
 * Deliberately free of `server-only`, Supabase, React, or any runtime dependency so it can be
 * unit-tested directly with node:test. The server page shapes raw table rows into the input below
 * and hands the resulting `RoleUser[]` to the client component as plain serializable data.
 */

export type RoleUserKind = 'operator' | 'staff' | 'parent' | 'student' | 'invitation'

export type RoleKey = 'operator' | 'staff' | 'parent' | 'student'

export interface RoleUser {
  id: string
  /** Backing Supabase Auth user id, when this roster entry has an account. */
  userId: string | null
  kind: RoleUserKind
  /** Invitations map to their invited role. */
  roleKey: RoleKey
  displayName: string
  email: string | null
  /** Student login handle, when present. */
  login: string | null
  hasPin: boolean
  /** Secondary line, e.g. "Grade 3" for students. */
  subMeta: string | null
  status: 'active' | 'inactive' | 'invited'
  inviteToken: string | null
  staffId: string | null
  familyId: string | null
  studentId: string | null
}

export interface OperatorInput {
  id: string
  email?: string | null
  name?: string | null
  role?: string | null
  status?: string | null
  user_id?: string | null
}

export interface StaffInput {
  id: string
  name?: string | null
  email?: string | null
  role?: string | null
  status?: string | null
  user_id?: string | null
}

export interface StudentInput {
  id: string
  first_name?: string | null
  last_name?: string | null
  name?: string | null
  grade_level?: string | number | null
  status?: string | null
  student_email?: string | null
  login_identifier?: string | null
  pin?: string | null
}

export interface FamilyInput {
  id: string
  name?: string | null
  email?: string | null
  user_id?: string | null
  status?: string | null
}

export interface InvitationInput {
  id: string
  email?: string | null
  role?: string | null
  token?: string | null
  accepted_at?: string | null
  revoked_at?: string | null
}

export interface ConsolidateInput {
  operator?: OperatorInput | null
  operators?: OperatorInput[] | null
  staff?: StaffInput[]
  students?: StudentInput[]
  families?: FamilyInput[]
  invitations?: InvitationInput[]
}

const normEmail = (value: unknown): string | null => {
  if (typeof value !== 'string') return null
  const trimmed = value.trim().toLowerCase()
  return trimmed || null
}

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '')

/** Turns a raw grade value into a readable "Grade N" label; passes through non-numeric labels. */
function formatGrade(grade: string | number | null | undefined): string | null {
  if (grade === null || grade === undefined) return null
  const raw = String(grade).trim()
  if (!raw) return null
  return /^\d+$/.test(raw) ? `Grade ${raw}` : raw
}

/** Maps an invitation's stored role to a RoleKey; defaults to staff for teacher/guide roles. */
function inviteRoleKey(role: string | null | undefined): RoleKey {
  switch (role) {
    case 'parent':
      return 'parent'
    case 'student':
      return 'student'
    case 'operator':
      return 'operator'
    default:
      // 'teacher_guide', 'teacher', or anything unrecognised is a staff seat.
      return 'staff'
  }
}

/**
 * Consolidates the operator, staff, students, families, and pending invitations into a single
 * ordered roster. Order: operator, then staff, then parents, then students, then any standalone
 * invitations. An invitation whose email already matches a staff or parent (or the operator) is
 * dropped — the real record wins and already carries an 'invited' status when it hasn't been
 * claimed yet.
 */
export function consolidateSchoolUsers(input: ConsolidateInput): RoleUser[] {
  const users: RoleUser[] = []
  const knownEmails = new Set<string>()

  if (input.operator) {
    const email = normEmail(input.operator.email)
    if (email) knownEmails.add(email)
    users.push({
      id: input.operator.id,
      userId: input.operator.id,
      kind: 'operator',
      roleKey: 'operator',
      displayName: text(input.operator.name) || email || 'Operator',
      email,
      login: null,
      hasPin: false,
      subMeta: 'School owner',
      status: 'active',
      inviteToken: null,
      staffId: null,
      familyId: null,
      studentId: null,
    })
  }

  for (const op of input.operators ?? []) {
    if (op.id === input.operator?.id || (input.operator?.id && op.user_id === input.operator.id)) {
      continue
    }
    const email = normEmail(op.email)
    if (email && knownEmails.has(email)) {
      continue
    }
    if (email) knownEmails.add(email)
    users.push({
      id: op.id,
      userId: op.user_id ?? null,
      kind: 'operator',
      roleKey: 'operator',
      displayName: text(op.name) || email || 'Operator',
      email,
      login: null,
      hasPin: false,
      subMeta: 'School operator',
      status: (op.status === 'inactive' ? 'inactive' : op.user_id ? 'active' : 'invited') as 'active' | 'inactive' | 'invited',
      inviteToken: null,
      staffId: null,
      familyId: null,
      studentId: null,
    })
  }

  for (const member of input.staff ?? []) {
    const email = normEmail(member.email)
    if (email) knownEmails.add(email)
    users.push({
      id: member.id,
      userId: member.user_id ?? null,
      kind: 'staff',
      roleKey: 'staff',
      displayName: text(member.name) || email || 'Teacher / Guide',
      email,
      login: null,
      hasPin: false,
      subMeta: 'Teacher / Guide',
      status: member.status === 'inactive' ? 'inactive' : member.status === 'active' ? 'active' : 'invited',
      inviteToken: null,
      staffId: member.id,
      familyId: null,
      studentId: null,
    })
  }

  for (const family of input.families ?? []) {
    const email = normEmail(family.email)
    if (email) knownEmails.add(email)
    users.push({
      id: family.id,
      userId: family.user_id ?? null,
      kind: 'parent',
      roleKey: 'parent',
      displayName: text(family.name) || email || 'Parent',
      email,
      login: null,
      hasPin: false,
      subMeta: 'Parent / Guardian',
      status: family.status === 'inactive' ? 'inactive' : family.user_id ? 'active' : 'invited',
      inviteToken: null,
      staffId: null,
      familyId: family.id,
      studentId: null,
    })
  }

  for (const student of input.students ?? []) {
    const name = text(student.name) || `${text(student.first_name)} ${text(student.last_name)}`.trim()
    const email = normEmail(student.student_email)
    const login = text(student.login_identifier) || null
    users.push({
      id: student.id,
      userId: null,
      kind: 'student',
      roleKey: 'student',
      displayName: name || login || 'Student',
      email,
      login,
      hasPin: Boolean(text(student.pin)),
      subMeta: formatGrade(student.grade_level),
      status:
        student.status === 'inactive'
          ? 'inactive'
          : student.status && student.status !== 'active' && student.status !== 'enrolled'
            ? 'invited'
            : 'active',
      inviteToken: null,
      staffId: null,
      familyId: null,
      studentId: student.id,
    })
  }

  for (const invite of input.invitations ?? []) {
    // Only truly pending invitations are relevant here.
    if (invite.accepted_at || invite.revoked_at) continue
    const email = normEmail(invite.email)
    // An invitation that duplicates a real member (same email) is not shown separately.
    if (email && knownEmails.has(email)) continue
    if (email) knownEmails.add(email)
    users.push({
      id: invite.id,
      userId: null,
      kind: 'invitation',
      roleKey: inviteRoleKey(invite.role),
      displayName: email || 'Pending invitation',
      email,
      login: null,
      hasPin: false,
      subMeta: 'Invitation pending',
      status: 'invited',
      inviteToken: text(invite.token) || null,
      staffId: null,
      familyId: null,
      studentId: null,
    })
  }

  return users
}

export interface FilterOpts {
  search?: string
  role?: 'all' | RoleKey
  status?: 'all' | 'active' | 'inactive' | 'invited'
}

/** Filters the roster by free-text search (name/email/login), role, and status. */
export function filterRoleUsers(users: RoleUser[], opts: FilterOpts = {}): RoleUser[] {
  const term = (opts.search ?? '').trim().toLowerCase()
  const role = opts.role ?? 'all'
  const status = opts.status ?? 'all'
  return users.filter((user) => {
    if (role !== 'all' && user.roleKey !== role) return false
    if (status !== 'all' && user.status !== status) return false
    if (!term) return true
    const haystack = [user.displayName, user.email, user.login]
      .filter((value): value is string => Boolean(value))
      .join(' ')
      .toLowerCase()
    return haystack.includes(term)
  })
}

export interface RoleCounts {
  all: number
  staff: number
  parent: number
  student: number
  operator: number
}

/** Totals by role key, plus an `all` total, for the filter pills. */
export function roleCounts(users: RoleUser[]): RoleCounts {
  const counts: RoleCounts = { all: users.length, staff: 0, parent: 0, student: 0, operator: 0 }
  for (const user of users) {
    counts[user.roleKey] += 1
  }
  return counts
}

/**
 * Builds the shareable invite link for a token. Returns an empty string when either the origin or
 * the token is missing, so callers never surface a broken `/join?token=` link.
 */
export function inviteLinkFor(origin: string, token: string): string {
  const safeOrigin = (origin ?? '').trim().replace(/\/+$/, '')
  const safeToken = (token ?? '').trim()
  if (!safeOrigin || !safeToken) return ''
  return `${safeOrigin}/join?token=${encodeURIComponent(safeToken)}`
}
