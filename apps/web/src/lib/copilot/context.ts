/**
 * Copilot school-context loader, shared by the route and (later) agent tools.
 *
 * SECURITY: `admin` is the service-role client and bypasses RLS. Every query
 * in this module MUST be scoped with `.eq('school_id', schoolId)` (or by the
 * school's own id). Teachers must never receive school-wide family, invoice,
 * or curriculum-plan data; they only get their workspace classes.
 */
import type { User } from '@supabase/supabase-js'
import { createAdminClient } from '@/lib/supabase/admin'
import { getPrimarySchoolContextForUser } from '@/lib/school-context'
import { getTeacherWorkspace } from '@/lib/portal-server'
import type { CopilotSchoolContext } from '@/lib/copilot/tools'

export interface ToolContext {
  user: User
  role: 'operator' | 'teacher_guide'
  userId: string
  schoolId: string
  admin: ReturnType<typeof createAdminClient>
  school: CopilotSchoolContext
}

export type LoadCopilotContextResult =
  | { ok: true; ctx: ToolContext }
  | { ok: false; reason: 'no_school' }

export async function loadCopilotContext(
  user: User,
  role: 'operator' | 'teacher_guide',
): Promise<LoadCopilotContextResult> {
  const admin = createAdminClient()
  const { schoolId } = await getPrimarySchoolContextForUser(user, role)
  if (!schoolId) return { ok: false, reason: 'no_school' }

  const isTeacher = role === 'teacher_guide'
  const [schoolRes, familiesRes, operatorClassesRes, plansRes, invoicesRes, teacherWorkspace] = await Promise.all([
    admin.from('schools').select('id, name, currency, time_zone').eq('id', schoolId).maybeSingle(),
    isTeacher ? null : admin.from('families').select('id, name, email, status, payment_split_notes').eq('school_id', schoolId).eq('status', 'active'),
    isTeacher ? null : admin.from('school_classes').select('id, name, student_ids, guide_ids').eq('school_id', schoolId).eq('archived', false),
    isTeacher ? null : admin.from('curriculum_plans').select('id, title, subject_id, units').eq('school_id', schoolId),
    isTeacher ? null : admin.from('invoices').select('id, amount, status').eq('school_id', schoolId),
    isTeacher ? getTeacherWorkspace(user) : null,
  ])

  const schoolRow = schoolRes.data
  const families = (familiesRes?.data || []).map((f) => ({
    id: f.id,
    name: f.name || f.email,
    email: f.email,
    notes: f.payment_split_notes || null,
  }))
  const classRows = teacherWorkspace && teacherWorkspace.schoolId === schoolId
    ? teacherWorkspace.classes
    : operatorClassesRes?.data || []
  const activeClasses = classRows.map((c) => ({
    id: c.id,
    name: c.name,
    studentIds: isTeacher ? [] : c.student_ids || [],
    guideIds: isTeacher ? [] : c.guide_ids || [],
  }))
  const curriculumPlans = (plansRes?.data || []).map((p) => ({
    id: p.id,
    title: p.title,
    subjectId: p.subject_id,
    units: p.units || [],
  }))

  const invoices = invoicesRes?.data || []
  const unpaidInvoices = invoices.filter((i) => i.status === 'sent')
  const unpaidTotal = unpaidInvoices.reduce((sum, i) => sum + Number(i.amount || 0), 0)

  const school: CopilotSchoolContext = {
    schoolId,
    schoolName: schoolRow?.name || 'Microschool',
    currency: schoolRow?.currency || 'USD',
    timeZone: schoolRow?.time_zone || 'America/New_York',
    families,
    activeClasses,
    curriculumPlans,
    invoicesCount: invoices.length,
    unpaidInvoicesCount: unpaidInvoices.length,
    unpaidTotal: Math.round(unpaidTotal * 100) / 100,
  }

  return { ok: true, ctx: { user, role, userId: user.id, schoolId, admin, school } }
}

/**
 * Minimal context for confirming a stored action (execute route).
 *
 * `run` implementations only read admin, schoolId, userId, user and role, and
 * re-validate everything against the database. They never read `school`, so it
 * is a deliberately empty stub: no families, classes or plans are loaded here,
 * which keeps confirmation cheap and prevents `run` from trusting cached data.
 * The school id comes ONLY from the authenticated user's school membership,
 * never from the request payload. Returns null when the user has no school.
 */
export async function loadExecutionContext(
  user: User,
  role: 'operator' | 'teacher_guide',
): Promise<ToolContext | null> {
  const admin = createAdminClient()
  const { schoolId } = await getPrimarySchoolContextForUser(user, role)
  if (!schoolId) return null
  const school: CopilotSchoolContext = {
    schoolId,
    schoolName: '',
    currency: 'USD',
    timeZone: 'UTC',
    families: [],
    activeClasses: [],
    curriculumPlans: [],
    invoicesCount: 0,
    unpaidInvoicesCount: 0,
    unpaidTotal: 0,
  }
  return { user, role, userId: user.id, schoolId, admin, school }
}
