import 'server-only'
import { redirect } from 'next/navigation'
import type { SupabaseClient, User } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import { getParentFamilyIds } from '@/lib/families-server'
import { isAdmitted, isMissingColumn } from '@/lib/admission-access'
import { normalizeModuleVisibility, type ModuleVisibility } from '@/lib/modules'
import { literalEmail, parentInvoice } from '@/lib/payments'
import { classFilter, isExpired } from '@/lib/announcements'
import { getSchoolProfile, type SchoolProfile } from '@/lib/school-profile'
import { safeFamilyUpdate, type FamilyUpdate } from '@/lib/learning-workflow'
import type { PortalAttendance, PortalInvoice, PortalSession } from '@/lib/parent-view'

export type PortalChild = {
  id: string
  school_id: string
  first_name: string
  last_name: string
  grade_level: string | null
  className: string | null
  teachers: string[]
}

/** A child whose admission fee is still to be paid. They cannot use the portal until it is. */
export type AwaitingChild = {
  id: string
  first_name: string
  last_name: string
  grade_level: string | null
  /** The open admission invoice, or null if the school has not issued one. */
  invoice: { id: string; amount: number; currency: string; due_date: string | null } | null
}

export type ParentBase = {
  user: User
  admin: SupabaseClient
  children: PortalChild[]
  /** Children who have not completed admission yet. */
  awaiting: AwaitingChild[]
  schoolIds: string[]
  schoolName: string
  /** Name, logo, contact details and payment instructions the family should see. */
  school: SchoolProfile
  /** How the school asks families to pay when online payment is not available. */
  paymentInstructions: string | null
  moduleVisibility: ModuleVisibility
  /** The current classes their children are in, for class announcements. */
  classes: Array<{ id: string; name: string; studentIds: string[] }>
  /** ISO timestamp of policy consent, or null if not yet consented. */
  policiesConsentedAt: string | null
}

/**
 * The signed-in parent and their children, with class and teacher names. Anyone else is sent to
 * their own home. Every other loader here works only from this child list, so a family never
 * sees another family's records.
 */
export async function getParentBase(): Promise<ParentBase> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const role = getUserRole(user)
  if (role !== 'parent') redirect(role === 'operator' ? '/parents' : getRoleHomePath(role))

  const admin = createAdminClient()
  const familyIds = user.email_confirmed_at ? await getParentFamilyIds(admin, user.id) : []

  const { data: families } = familyIds.length
    ? await admin.from('families').select('school_id,policies_consented_at').in('id', familyIds)
    : { data: [] }
  const childQuery = (columns: string) =>
    admin
      .from('students')
      .select(columns)
      .in('family_id', familyIds)
      .eq('status', 'active')
      .order('first_name')
  let allKids: Array<Record<string, unknown>> = []
  if (familyIds.length) {
    let result = await childQuery('id,school_id,first_name,last_name,grade_level,admission_status')
    // Before the admission update every child counts as admitted.
    if (isMissingColumn(result.error))
      result = await childQuery('id,school_id,first_name,last_name,grade_level')
    allKids = (result.data ?? []) as unknown as Array<Record<string, unknown>>
  }
  const kids = allKids.filter(isAdmitted)
  const waiting = allKids.filter((k) => !isAdmitted(k))
  const schoolIds = [
    ...new Set([
      ...(families || []).map((f) => f.school_id as string),
      ...allKids.map((k) => k.school_id as string),
    ]),
  ]

  const { data: feeInvoices } = waiting.length
    ? await admin
        .from('invoices')
        .select('id,student_id,amount,currency,due_date')
        .in('student_id', waiting.map((k) => k.id as string))
        .eq('kind', 'admission')
        .eq('status', 'sent')
    : { data: [] }
  const awaiting: AwaitingChild[] = waiting.map((k) => {
    const fee = (feeInvoices || []).find((i) => i.student_id === k.id)
    return {
      id: k.id as string,
      first_name: k.first_name as string,
      last_name: k.last_name as string,
      grade_level: (k.grade_level as string | null) ?? null,
      invoice: fee
        ? {
            id: fee.id as string,
            amount: Number(fee.amount),
            currency: String(fee.currency || 'USD'),
            due_date: (fee.due_date as string | null) ?? null,
          }
        : null,
    }
  })

  const childIds = (kids || []).map((k) => k.id as string)
  const { data: classes } = childIds.length
    ? await admin
        .from('school_classes')
        .select('id,name,student_ids,guide_ids')
        .overlaps('student_ids', childIds)
        .eq('archived', false)
    : { data: [] }
  const teacherIds = [...new Set((classes || []).flatMap((c) => (c.guide_ids as string[]) || []))]
  const { data: teachers } = teacherIds.length
    ? await admin.from('staff_members').select('id,name').in('id', teacherIds)
    : { data: [] }
  const teacherName = new Map((teachers || []).map((g) => [g.id as string, g.name as string]))

  const children: PortalChild[] = (kids || []).map((k) => {
    const cls = (classes || []).find((c) => (c.student_ids as string[]).includes(k.id as string))
    return {
      id: k.id as string,
      school_id: k.school_id as string,
      first_name: k.first_name as string,
      last_name: k.last_name as string,
      grade_level: (k.grade_level as string | null) ?? null,
      className: (cls?.name as string | undefined) ?? null,
      teachers: ((cls?.guide_ids as string[]) || [])
        .map((id) => teacherName.get(id))
        .filter((n): n is string => Boolean(n)),
    }
  })

  const { data: school } = schoolIds.length
    ? await admin.from('schools').select('name,module_visibility').eq('id', schoolIds[0]).maybeSingle()
    : { data: null }

  const profile = await getSchoolProfile(admin, schoolIds[0] ?? '')

  const firstFamily = (families || [])[0] as Record<string, unknown> | undefined
  return {
    user,
    admin,
    children,
    awaiting,
    schoolIds,
    schoolName: profile.name || ((school?.name as string | undefined) ?? ''),
    school: profile,
    paymentInstructions: profile.paymentInstructions,
    moduleVisibility: normalizeModuleVisibility(school?.module_visibility),
    classes: (classes || []).map((c) => ({
      id: c.id as string,
      name: c.name as string,
      studentIds: ((c.student_ids as string[]) || []).filter((id) => childIds.includes(id)),
    })),
    policiesConsentedAt: (firstFamily?.policies_consented_at as string | null | undefined) ?? null,
  }
}

/** Sessions that touch these children, trimmed to what a family may see (no private notes). */
export async function loadSessions(
  base: ParentBase,
  window: { from: Date; to: Date },
): Promise<PortalSession[]> {
  const ids = base.children.map((c) => c.id)
  if (!ids.length) return []
  const { data, error } = await base.admin
    .from('learning_sessions')
    .select('id,class_id,student_ids,starts_at,ends_at,timezone,status,activity_snapshot')
    .overlaps('student_ids', ids)
    .gte('ends_at', window.from.toISOString())
    .lte('starts_at', window.to.toISOString())
    .order('starts_at')
    .limit(300)
  if (error) return []
  const sessionIds = (data || []).map((s) => s.id as string)
  const classIds = [...new Set((data || []).map((s) => s.class_id as string))]
  const [{ data: classes }, assignmentsRes] = await Promise.all([
    classIds.length
      ? base.admin.from('school_classes').select('id,name,meet_url').in('id', classIds)
      : Promise.resolve({ data: [] as { id: unknown; name: unknown; meet_url?: unknown }[] }),
    sessionIds.length
      ? base.admin
          .from('assignments')
          .select('id, title, session_id')
          .in('session_id', sessionIds)
          .neq('status', 'draft')
      : Promise.resolve({ data: [] as { id: unknown; title: unknown; session_id: unknown }[] }),
  ])
  const className = new Map((classes || []).map((c) => [c.id as string, c.name as string]))
  const assignmentsBySession = new Map<string, { id: string; title: string }[]>()
  for (const a of assignmentsRes.data || []) {
    const sid = a.session_id as string
    if (!assignmentsBySession.has(sid)) assignmentsBySession.set(sid, [])
    assignmentsBySession.get(sid)!.push({ id: a.id as string, title: a.title as string })
  }
  return (data || []).map((s) => {
    const snap = s.activity_snapshot as Record<string, unknown> | null
    const cls = (classes || []).find((c) => (c.id as string) === (s.class_id as string)) as Record<string, unknown> | undefined
    return {
      id: s.id as string,
      class_id: s.class_id as string,
      student_ids: (s.student_ids as string[]).filter((id) => ids.includes(id)),
      starts_at: s.starts_at as string,
      ends_at: s.ends_at as string,
      timezone: s.timezone as string,
      status: s.status as PortalSession['status'],
      title: (snap?.title as string) || 'Session',
      class_name: className.get(s.class_id as string) ?? '',
      assignments: assignmentsBySession.get(s.id as string),
      resources: (snap?.resources as any[] | undefined) ?? undefined,
      materials: (snap?.materials as string | undefined) ?? undefined,
      meet_url: (snap?.meet_url as string | undefined) ?? (cls?.meet_url as string | undefined) ?? undefined,
    }
  })
}

/** Attendance the teacher has recorded for these children, newest sessions first. */
export async function loadAttendance(base: ParentBase): Promise<PortalAttendance[]> {
  const ids = base.children.map((c) => c.id)
  if (!ids.length) return []
  const { data: records, error } = await base.admin
    .from('learning_records')
    .select('student_id,session_id,attendance')
    .in('student_id', ids)
    .neq('attendance', 'unknown')
    .limit(500)
  if (error || !records?.length) return []
  const sessionIds = [...new Set(records.map((r) => r.session_id as string))]
  const { data: sessions } = await base.admin
    .from('learning_sessions')
    .select('id,starts_at')
    .in('id', sessionIds)
  const startsAt = new Map((sessions || []).map((s) => [s.id as string, s.starts_at as string]))
  return records
    .filter((r) => startsAt.has(r.session_id as string))
    .map((r) => ({
      student_id: r.student_id as string,
      session_id: r.session_id as string,
      attendance: r.attendance as PortalAttendance['attendance'],
      starts_at: startsAt.get(r.session_id as string) as string,
    }))
}

/** Updates the teachers chose to share with families. */
export async function loadUpdates(base: ParentBase, limit = 30) {
  const ids = base.children.map((c) => c.id)
  if (!ids.length) return []
  const { data, error } = await base.admin
    .from('family_learning_updates')
    .select('*')
    .in('student_id', ids)
    .order('published_at', { ascending: false })
    .limit(limit)
  if (error) return []
  return ((data || []) as FamilyUpdate[]).map(safeFamilyUpdate)
}

/** Published forms this family has not answered yet. */
export async function countUnansweredForms(base: ParentBase) {
  if (!base.schoolIds.length || !base.user.email) return 0
  const { data: forms } = await base.admin
    .from('forms')
    .select('id')
    .in('school_id', base.schoolIds)
    .eq('status', 'published')
  if (!forms?.length) return 0
  const { data: answered } = await base.admin
    .from('form_responses')
    .select('form_id')
    .in('form_id', forms.map((f) => f.id as string))
    .ilike('parent_email', literalEmail(base.user.email))
  const done = new Set((answered || []).map((r) => r.form_id as string))
  return forms.filter((f) => !done.has(f.id as string)).length
}

/** The family's invoices, without drafts and without the school's private payment notes. */
export async function loadInvoices(base: ParentBase, limit = 100) {
  if (!base.user.email) return []
  const billingEnabled =
    base.moduleVisibility.billing !== false &&
    base.moduleVisibility['billing.tuition_invoicing'] !== false
  if (!billingEnabled && base.awaiting.length === 0) return []
  const { data } = await base.admin
    .from('invoices')
    .select('*, students(first_name,last_name,grade_level)')
    .ilike('parent_email', literalEmail(base.user.email))
    .neq('status', 'draft')
    .order('due_date', { ascending: true, nullsFirst: false })
    .limit(limit)
  return (data || []).map(parentInvoice) as Array<PortalInvoice & Record<string, unknown>>
}

export async function loadAnnouncements(base: ParentBase, limit = 30) {
  if (!base.schoolIds.length) return []
  const { data } = await base.admin
    .from('announcements')
    .select('*')
    .in('school_id', base.schoolIds)
    .in('audience', ['all', 'parents'])
    .or(classFilter(base.classes.map((c) => c.id)))
    .order('is_pinned', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(limit)
  return (data || []).filter((a) => !isExpired(a))
}

export function isPolicyConsentRequired(schoolId: string, moduleVisibility: ModuleVisibility): boolean {
  return Boolean(moduleVisibility.policy_consent_required || schoolId === 'ebf28897-84dc-5184-b951-21147220f3bd')
}

export async function loadFamilyConsentStatus(
  admin: SupabaseClient,
  userId: string,
): Promise<{ familyId: string; consented: boolean } | null> {
  const { data } = await admin
    .from('families')
    .select('id, school_id, policies_consented_at')
    .eq('user_id', userId)
    .maybeSingle()
  if (!data) return null
  return { familyId: data.id as string, consented: Boolean(data.policies_consented_at) }
}
