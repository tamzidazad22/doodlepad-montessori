import 'server-only'
import type { SupabaseClient, User } from '@supabase/supabase-js'
import { getParentFamilyIds } from '@/lib/families-server'
import { classFilter, isExpired, teacherFilter } from '@/lib/announcements'
import { getTeacherWorkspace } from '@/lib/portal-server'
import { literalEmail } from '@/lib/payments'
import { getStudentProfile, loadStudentAnnouncements } from '@/lib/student-portal'
import type { Badges, SeenArea } from '@/lib/badges'
import { isOperatorRole, type UserRole } from '@/lib/auth/roles'
import { normalizeModuleVisibility } from '@/lib/modules'

/** When this person last opened an area. Before they ever did, only things newer than their account count. */
async function seenAt(admin: SupabaseClient, user: User, area: SeenArea) {
  const { data } = await admin
    .from('portal_seen')
    .select('seen_at')
    .eq('user_id', user.id)
    .eq('area', area)
    .maybeSingle()
  return (data?.seen_at as string | undefined) ?? user.created_at
}

export async function markSeen(admin: SupabaseClient, user: User, area: SeenArea) {
  await admin
    .from('portal_seen')
    .upsert({ user_id: user.id, area, seen_at: new Date().toISOString() }, { onConflict: 'user_id,area' })
}

const countOf = (result: { count: number | null; error: unknown }) => (result.error ? 0 : (result.count ?? 0))

/** What is new for a parent since they last looked: messages (announcements and updates) and invoices. */
async function parentBadges(admin: SupabaseClient, user: User): Promise<Badges> {
  if (!user.email_confirmed_at || !user.email) return {}
  const familyIds = await getParentFamilyIds(admin, user.id)
  if (!familyIds.length) return {}
  const [{ data: families }, { data: kids }, messagesSince, billingSince] = await Promise.all([
    admin.from('families').select('school_id').in('id', familyIds),
    admin.from('students').select('id').in('family_id', familyIds).eq('status', 'active'),
    seenAt(admin, user, 'messages'),
    seenAt(admin, user, 'billing'),
  ])
  const schoolIds = [...new Set((families ?? []).map((f) => f.school_id as string))]
  const childIds = (kids ?? []).map((k) => k.id as string)

  const { data: schools } = schoolIds.length
    ? await admin.from('schools').select('id,module_visibility').in('id', schoolIds)
    : { data: [] }
  const billingEnabled = (schools || []).some((s) => {
    const mv = normalizeModuleVisibility(s.module_visibility)
    return mv.billing !== false && mv['billing.tuition_invoicing'] !== false
  })

  const { data: classRows } = childIds.length
    ? await admin.from('school_classes').select('id').overlaps('student_ids', childIds).eq('archived', false)
    : { data: [] }
  const classIds = (classRows ?? []).map((c) => c.id as string)

  const [announcements, updates, invoices] = await Promise.all([
    schoolIds.length
      ? admin
          .from('announcements')
          .select('*')
          .in('school_id', schoolIds)
          .in('audience', ['all', 'parents'])
          .or(classFilter(classIds))
          .gt('created_at', messagesSince)
          .limit(100)
      : { data: [] },
    childIds.length
      ? admin
          .from('family_learning_updates')
          .select('id', { count: 'exact', head: true })
          .in('student_id', childIds)
          .gt('published_at', messagesSince)
      : { count: 0, error: null },
    billingEnabled
      ? admin
          .from('invoices')
          .select('id', { count: 'exact', head: true })
          .ilike('parent_email', literalEmail(user.email))
          .eq('status', 'sent')
          .gt('sent_at', billingSince)
      : Promise.resolve({ count: 0, error: null }),
  ])
  const newAnnouncements = ((announcements.data ?? []) as Array<{ expires_at?: string | null }>).filter(
    (a) => !isExpired(a),
  ).length
  return {
    messages: newAnnouncements + countOf(updates as { count: number | null; error: unknown }),
    billing: countOf(invoices),
  }
}

/** Operators see how many tuition drafts are waiting for review. */
async function operatorBadges(admin: SupabaseClient, user: User): Promise<Badges> {
  const { data: school } = await admin.from('schools').select('id').eq('operator_id', user.id).maybeSingle()
  if (!school) return {}
  const drafts = await admin
    .from('invoices')
    .select('id', { count: 'exact', head: true })
    .eq('school_id', school.id)
    .eq('status', 'draft')
  return { billing: countOf(drafts) }
}

/** Teachers see how many announcements are new for everyone or for their classes. */
async function teacherBadges(admin: SupabaseClient, user: User): Promise<Badges> {
  const w = await getTeacherWorkspace(user)
  if (!w.schoolId) return {}
  const since = await seenAt(admin, user, 'messages')
  const { data } = await admin
    .from('announcements')
    .select('*')
    .eq('school_id', w.schoolId)
    .or(teacherFilter(w.classes.map((c) => c.id)))
    .gt('created_at', since)
    .limit(100)
  return {
    messages: ((data ?? []) as Array<{ expires_at?: string | null }>).filter((a) => !isExpired(a)).length,
  }
}

/** Students see how many school announcements are new since they last opened Messages. */
async function studentBadges(admin: SupabaseClient, user: User): Promise<Badges> {
  const student = await getStudentProfile(user.id)
  if (!student) return {}
  const since = await seenAt(admin, user, 'messages')
  const items = await loadStudentAnnouncements(admin, student.school_id, 100)
  return { messages: items.filter((a) => a.created_at > since).length }
}

export async function loadBadges(admin: SupabaseClient, user: User, role: string): Promise<Badges> {
  if (role === 'teacher_guide') return teacherBadges(admin, user)
  if (role === 'parent') return parentBadges(admin, user)
  if (isOperatorRole(role as UserRole)) return operatorBadges(admin, user)
  if (role === 'student') return studentBadges(admin, user)
  return {}
}
