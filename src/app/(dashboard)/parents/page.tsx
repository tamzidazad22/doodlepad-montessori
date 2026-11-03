import { isStripeConfigured } from '@/lib/stripe'
import { literalEmail, parentInvoice } from '@/lib/payments'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import ParentsClient from './ParentsClient'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import { redirect } from 'next/navigation'
import { assignmentMatchesGrade } from '@/lib/assignments'
import type { Assignment, AssignmentSubmission } from '@/lib/assignments'
import { normalizeModuleVisibility } from '@/lib/modules'
import { isExpired } from '@/lib/announcements'
import { getPrimarySchoolContextForUser, getSchoolIdsForUser } from '@/lib/school-context'
import { getParentFamilyIds, loadFamilyViews } from '@/lib/families-server'
import type { FamilyView } from '@/lib/families'

type ParentStudent = {
  id: string
  school_id?: string
  first_name: string
  last_name: string
  grade_level: string | null
  parent_name: string | null
  parent_email: string | null
}

type AttendanceRecord = {
  id: string
  student_id: string
  status: 'present' | 'absent' | 'late' | 'excused'
  date: string
}

type GradeRecord = {
  id: string
  student_id: string
  assignment_id: string | null
  assignment_submission_id: string | null
  quiz_id: string | null
  quiz_attempt_id: string | null
  subject: string
  score: number | null
  max_score: number | null
  letter_grade: string | null
  graded_at: string
}

type InvoiceRecord = {
  id: string
  student_id: string | null
  parent_email: string
  title: string
  description: string | null
  amount: number
  currency: string | null
  due_date: string | null
  status: 'draft' | 'sent' | 'paid' | 'void'
  paid_at: string | null
  created_at: string
  students?: { first_name: string; last_name: string; grade_level: string | null } | null
}

export default async function ParentsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; payment?: string }>
}) {
  const { tab, payment } = await searchParams
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  const role = getUserRole(user)

  if (role !== 'operator' && role !== 'parent') {
    redirect(getRoleHomePath(role))
  }

  let announcements = []
  let students: ParentStudent[] = []
  let familyViews: FamilyView[] = []
  let attendance: AttendanceRecord[] = []
  let grades: GradeRecord[] = []
  let assignments: Assignment[] = []
  let submissions: AssignmentSubmission[] = []
  let invoices: InvoiceRecord[] = []
  let moduleVisibility = normalizeModuleVisibility(null)

  if (user) {
    if (role === 'operator') {
      const { schoolId, moduleVisibility: schoolModuleVisibility } =
        await getPrimarySchoolContextForUser(user, role)
      moduleVisibility = schoolModuleVisibility
      if (schoolId) {
        const [annRes, studRes, invoiceRes] = await Promise.all([
          supabase
            .from('announcements')
            .select('*')
            .eq('school_id', schoolId)
            .order('is_pinned', { ascending: false })
            .order('created_at', { ascending: false })
            .limit(30),
          supabase
            .from('students')
            .select('*, families(name,email,phone)')
            .eq('school_id', schoolId)
            .order('last_name')
            .limit(500),
          createAdminClient()
            .from('invoices')
            .select('*, students(first_name,last_name,grade_level)')
            .eq('school_id', schoolId)
            .order('due_date', { ascending: true, nullsFirst: false })
            .order('created_at', { ascending: false })
            .limit(100),
        ])
        announcements = annRes.data || []
        // The invoice form addresses a bill to the child's family, so expose its contact details.
        students = (studRes.data || []).map(({ families: family, ...student }) => ({
          ...student,
          parent_name: family?.name ?? null,
          parent_email: family?.email ?? null,
        }))
        invoices = invoiceRes.error ? [] : ((invoiceRes.data || []) as InvoiceRecord[])
      }
    } else if (role === 'parent' && user.email && user.email_confirmed_at) {
      const admin = createAdminClient()
      const familyIds = await getParentFamilyIds(admin, user.id)
      familyViews = await loadFamilyViews(admin, { familyIds })
      const { data: childRecords } = familyIds.length
        ? await admin
            .from('students')
            .select('*')
            .in('family_id', familyIds)
            .eq('status', 'active')
            .order('last_name')
        : { data: [] }

      students = (childRecords || []) as ParentStudent[]
      // The school comes from the family, so a parent whose children are not added yet still
      // sees their school's announcements.
      const schoolIds = await getSchoolIdsForUser(user, role)
      const studentIds = students.map((student) => student.id).filter(Boolean)
      const { data: payerInvoices } = await admin
        .from('invoices')
        .select('*, students(first_name,last_name,grade_level)')
        .ilike('parent_email', literalEmail(user.email || ''))
        .neq('status', 'draft')
        .order('due_date', { ascending: true, nullsFirst: false })
        .limit(100)
      invoices = (payerInvoices || []).map(parentInvoice)

      if (schoolIds.length > 0) {
        const { data: schoolSettings } = await admin
          .from('schools')
          .select('module_visibility')
          .eq('id', schoolIds[0])
          .maybeSingle()
        moduleVisibility = normalizeModuleVisibility(schoolSettings?.module_visibility)

        const [parentAnnouncementsRes, assignmentRes] = await Promise.all([
          admin
            .from('announcements')
            .select('*')
            .in('school_id', schoolIds)
            .in('audience', ['all', 'parents'])
            .order('is_pinned', { ascending: false })
            .order('created_at', { ascending: false })
            .limit(30),
          admin
            .from('assignments')
            .select('*')
            .in('school_id', schoolIds)
            .eq('status', 'published')
            .order('due_date', { ascending: true, nullsFirst: false })
            .order('created_at', { ascending: false })
            .limit(50),
        ])

        announcements = (parentAnnouncementsRes.data || []).filter((a) => !isExpired(a))
        assignments = assignmentRes.error
          ? []
          : ((assignmentRes.data || []) as Assignment[]).filter((assignment) =>
              students.some((student) => assignmentMatchesGrade(assignment, student.grade_level)),
            )
      }

      if (studentIds.length > 0) {
        const [attendanceRes, gradesRes, submissionRes] = await Promise.all([
          admin
            .from('attendance')
            .select('*')
            .in('student_id', studentIds)
            .order('date', { ascending: false })
            .limit(60),
          admin
            .from('grades')
            .select('*')
            .in('student_id', studentIds)
            .order('graded_at', { ascending: false })
            .limit(50),
          admin
            .from('assignment_submissions')
            .select('*')
            .in('student_id', studentIds)
            .order('submitted_at', { ascending: false })
            .limit(50),
        ])
        attendance = (attendanceRes.data || []) as AttendanceRecord[]
        grades = (gradesRes.data || []) as GradeRecord[]
        submissions = submissionRes.error
          ? []
          : ((submissionRes.data || []) as AssignmentSubmission[])
      }
    }
  }

  return (
    <ParentsClient
      onlinePaymentsConfigured={isStripeConfigured()}
      paymentNotice={
        payment === 'returned'
          ? 'Confirming your payment with Stripe…'
          : payment === 'cancelled'
            ? 'Checkout cancelled. Your invoice remains open.'
            : null
      }
      key={tab || 'announcements'}
      initialActiveTab={
        role === 'operator' && tab === 'bills' && moduleVisibility.billing
          ? 'bills'
          : 'announcements'
      }
      viewerRole={role}
      initialAnnouncements={announcements}
      initialStudents={students}
      initialFamilies={familyViews}
      initialAttendance={attendance}
      initialGrades={grades}
      initialAssignments={assignments}
      initialSubmissions={submissions}
      initialInvoices={invoices}
      moduleVisibility={moduleVisibility}
    />
  )
}
