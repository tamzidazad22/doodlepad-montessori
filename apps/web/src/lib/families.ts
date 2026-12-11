// Pure family logic shared by server loaders, screens and tests.
import { deriveLearnerPinHint } from '@/lib/kiosk-badges'

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export const GRADE_OPTIONS = ['Pre-K', 'K', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th']

export type FamilyRow = {
  id: string
  school_id: string
  name: string
  email: string
  phone: string | null
  user_id: string | null
  status: 'active' | 'inactive'
  created_at?: string | null
  updated_at?: string | null
  secondary_parent_name?: string | null
  secondary_parent_email?: string | null
  secondary_parent_phone?: string | null
  secondary_guardian_name?: string | null
  secondary_guardian_email?: string | null
  secondary_guardian_phone?: string | null
  payment_split_notes?: string | null
  /** Audience segment (see `audience-tags.ts`). May be absent before the migration is applied. */
  audience?: string | null
  policies_consented_at?: string | null
  policies_consented_by?: string | null
}

export type ChildRow = {
  id: string
  family_id: string | null
  first_name: string
  last_name: string
  grade_level: string | null
  date_of_birth: string | null
  status: string | null
  /** Missing on rows from before the admission update; those children are admitted. */
  admission_status?: string | null
  tuition_plan_id?: string | null
  state_voucher_program?: string | null
  state_voucher_id?: string | null
  state_voucher_amount?: number | null
  sibling_discount_pct?: number | null
}

export type FamilyChild = {
  id: string
  first_name: string
  last_name: string
  grade_level: string
  date_of_birth: string
  active: boolean
  /** Whether the child has completed admission. Until they have, they have no portal access. */
  admission: 'admitted' | 'pending_payment'
  /** Username of the child's own login, or null when they do not have one. */
  username: string | null
  /** Deterministic starter PIN hint derived from the child's identity, or null when no login. */
  pinHint?: string | null
  tuition_plan_id?: string | null
  state_voucher_program?: string | null
  state_voucher_id?: string | null
  state_voucher_amount?: number | null
  sibling_discount_pct?: number | null
}

export type UnassignedStudent = {
  id: string
  first_name: string
  last_name: string
  grade_level?: string | null
  date_of_birth?: string | null
}

export type FamilyView = {
  id: string
  name: string
  email: string
  phone: string
  created_at?: string | null
  updated_at?: string | null
  secondary_parent_name?: string
  secondary_parent_email?: string
  secondary_parent_phone?: string
  secondary_guardian_name?: string
  secondary_guardian_email?: string
  secondary_guardian_phone?: string
  payment_split_notes?: string
  /** Audience segment key (see `audience-tags.ts`); defaults to `current_family`. */
  audience: string
  active: boolean
  /** The parent has accepted the invitation and can sign in. */
  joined: boolean
  /** An invitation link is out and still usable. */
  invited: boolean
  children: FamilyChild[]
  policies_consented_at?: string | null
  policies_consented_by?: string | null
}

const clean = (value: string | null | undefined) => (value ?? '').trim()

export const childName = (c: { first_name: string; last_name: string }) =>
  `${clean(c.first_name)} ${clean(c.last_name)}`.trim()

export function cleanEmail(value: unknown) {
  return typeof value === 'string' ? value.trim().toLowerCase() : ''
}

/** Validates the fields a family is created or edited with. Returns an error message or null. */
export function familyFieldError(input: {
  name?: unknown
  email?: unknown
  phone?: unknown
  secondary_parent_name?: unknown
  secondary_parent_email?: unknown
  secondary_parent_phone?: unknown
}) {
  if (typeof input.name !== 'string' || !input.name.trim()) return 'Enter the parent’s name.'
  if (input.name.trim().length > 120) return 'The parent’s name is too long.'
  if (!EMAIL_PATTERN.test(cleanEmail(input.email))) return 'Enter a valid parent email.'
  if (typeof input.phone === 'string' && input.phone.trim().length > 40)
    return 'The phone number is too long.'
  if (
    typeof input.secondary_parent_name === 'string' &&
    input.secondary_parent_name.trim().length > 120
  )
    return 'The second parent’s name is too long.'
  if (
    typeof input.secondary_parent_email === 'string' &&
    input.secondary_parent_email.trim() &&
    !EMAIL_PATTERN.test(cleanEmail(input.secondary_parent_email))
  )
    return 'Enter a valid email for the second parent.'
  if (
    typeof input.secondary_parent_phone === 'string' &&
    input.secondary_parent_phone.trim().length > 40
  )
    return 'The second parent’s phone number is too long.'
  return null
}

export function childFieldError(input: { first_name?: unknown; last_name?: unknown }) {
  if (typeof input.first_name !== 'string' || !input.first_name.trim())
    return 'Enter the child’s first name.'
  if (typeof input.last_name !== 'string' || !input.last_name.trim())
    return 'Enter the child’s last name.'
  if (input.first_name.trim().length > 80 || input.last_name.trim().length > 80)
    return 'A name is too long.'
  return null
}

/** Combines the four tables a family screen needs into one list, sorted by parent name. */
export function buildFamilyViews(input: {
  families: FamilyRow[]
  children: ChildRow[]
  usernames: Record<string, string>
  pins?: Record<string, string | null>
  invitedFamilyIds: Set<string>
}): FamilyView[] {
  const famSchoolMap = new Map(input.families.map((f) => [f.id, f.school_id]))
  const kids = new Map<string, FamilyChild[]>()
  for (const c of input.children) {
    if (!c.family_id) continue
    const list = kids.get(c.family_id) ?? []
    list.push({
      id: c.id,
      first_name: clean(c.first_name),
      last_name: clean(c.last_name),
      grade_level: clean(c.grade_level),
      date_of_birth: clean(c.date_of_birth),
      active: (c.status ?? 'active') === 'active',
      admission: c.admission_status === 'pending_payment' ? 'pending_payment' : 'admitted',
      username: input.usernames[c.id] ?? null,
      pinHint:
        input.pins?.[c.id] ||
        (input.usernames[c.id]
          ? deriveLearnerPinHint(
              { id: c.id, first_name: c.first_name, last_name: c.last_name, username: input.usernames[c.id] },
              c.family_id ? famSchoolMap.get(c.family_id) : null,
            )
          : null),
      tuition_plan_id: c.tuition_plan_id ?? null,
      state_voucher_program: c.state_voucher_program ?? 'none',
      state_voucher_id: c.state_voucher_id ?? null,
      state_voucher_amount: Number(c.state_voucher_amount || 0),
      sibling_discount_pct: Number(c.sibling_discount_pct || 0),
    })
    kids.set(c.family_id, list)
  }
  return input.families
    .map((f) => ({
      id: f.id,
      name: clean(f.name),
      email: clean(f.email).toLowerCase(),
      phone: clean(f.phone),
      created_at: f.created_at || null,
      updated_at: f.updated_at || null,
      secondary_parent_name: clean(f.secondary_parent_name || f.secondary_guardian_name),
      secondary_parent_email: clean(f.secondary_parent_email || f.secondary_guardian_email).toLowerCase(),
      secondary_parent_phone: clean(f.secondary_parent_phone || f.secondary_guardian_phone),
      secondary_guardian_name: clean(f.secondary_guardian_name || f.secondary_parent_name),
      secondary_guardian_email: clean(f.secondary_guardian_email || f.secondary_parent_email).toLowerCase(),
      secondary_guardian_phone: clean(f.secondary_guardian_phone || f.secondary_parent_phone),
      payment_split_notes: clean(f.payment_split_notes),
      audience: clean(f.audience) || 'current_family',
      active: f.status === 'active',
      joined: Boolean(f.user_id),
      invited: !f.user_id && input.invitedFamilyIds.has(f.id),
      policies_consented_at: (f as Record<string, unknown>).policies_consented_at as string | null ?? null,
      policies_consented_by: (f as Record<string, unknown>).policies_consented_by as string | null ?? null,
      children: (kids.get(f.id) ?? []).sort(
        (a, b) =>
          Number(b.active) - Number(a.active) || childName(a).localeCompare(childName(b)),
      ),
    }))
    .sort((a, b) => {
      const timeA = new Date(a.updated_at || a.created_at || 0).getTime()
      const timeB = new Date(b.updated_at || b.created_at || 0).getTime()
      if (timeB !== timeA) return timeB - timeA
      return (a.name || a.email).toLowerCase().localeCompare((b.name || b.email).toLowerCase())
    })
}

export function searchFamilies(families: FamilyView[], query: string) {
  const q = query.trim().toLowerCase()
  if (!q) return families
  const digits = q.replace(/\D/g, '')
  return families.filter(
    (f) =>
      f.name.toLowerCase().includes(q) ||
      f.email.includes(q) ||
      (digits.length > 0 && f.phone.replace(/\D/g, '').includes(digits)) ||
      (f.secondary_parent_name && f.secondary_parent_name.toLowerCase().includes(q)) ||
      (f.secondary_parent_email && f.secondary_parent_email.includes(q)) ||
      (digits.length > 0 &&
        f.secondary_parent_phone &&
        f.secondary_parent_phone.replace(/\D/g, '').includes(digits)) ||
      f.children.some((c) => childName(c).toLowerCase().includes(q)),
  )
}

export function activeChildren(family: FamilyView) {
  return family.children.filter((c) => c.active)
}
