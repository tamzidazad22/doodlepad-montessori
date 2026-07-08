import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import ParentsClient from './ParentsClient'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import { redirect } from 'next/navigation'
import { assignmentMatchesGrade } from '@/lib/assignments'
import type { Assignment, AssignmentSubmission } from '@/lib/assignments'
import { normalizeModuleVisibility } from '@/lib/modules'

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

export default async function ParentsPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const role = getUserRole(user)

  if (role !== 'operator' && role !== 'parent') {
    redirect(getRoleHomePath(role))
  }

  let announcements = []
  let students: ParentStudent[] = []
  let attendance: AttendanceRecord[] = []
  let grades: GradeRecord[] = []
  let assignments: Assignment[] = []
  let submissions: AssignmentSubmission[] = []
  let invoices: InvoiceRecord[] = []
  let moduleVisibility = normalizeModuleVisibility(null)

  if (user) {
    if (role === 'operator') {
      const { data: school } = await supabase.from('schools').select('id').eq('operator_id', user.id).single()
      if (school) {
        const [annRes, studRes, invoiceRes] = await Promise.all([
          supabase.from('announcements').select('*').eq('school_id', school.id).order('is_pinned', { ascending: false }).order('created_at', { ascending: false }),
          supabase.from('students').select('*').eq('school_id', school.id).order('last_name'),
          createAdminClient()
            .from('invoices')
            .select('*, students(first_name,last_name,grade_level)')
            .eq('school_id', school.id)
            .order('due_date', { ascending: true, nullsFirst: false })
            .order('created_at', { ascending: false }),
        ])
        announcements = annRes.data || []
        students = studRes.data || []
        invoices = invoiceRes.error ? [] : (invoiceRes.data || []) as InvoiceRecord[]

        const { data: schoolSettings } = await createAdminClient()
          .from('schools')
          .select('module_visibility')
          .eq('id', school.id)
          .maybeSingle()
        moduleVisibility = normalizeModuleVisibility(schoolSettings?.module_visibility)
      }
    } else if (role === 'parent' && user.email) {
      const admin = createAdminClient()
      const { data: childRecords } = await admin
        .from('students')
        .select('*')
        .ilike('parent_email', user.email)
        .order('last_name')

      students = (childRecords || []) as ParentStudent[]
      const schoolIds = Array.from(new Set(students.map((student) => student.school_id).filter(Boolean)))
      const studentIds = students.map((student) => student.id).filter(Boolean)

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
            .order('created_at', { ascending: false }),
          admin
            .from('assignments')
            .select('*')
            .in('school_id', schoolIds)
            .eq('status', 'published')
            .order('due_date', { ascending: true, nullsFirst: false })
            .order('created_at', { ascending: false }),
        ])

        announcements = parentAnnouncementsRes.data || []
        assignments = assignmentRes.error
          ? []
          : ((assignmentRes.data || []) as Assignment[]).filter((assignment) => students.some((student) => assignmentMatchesGrade(assignment, student.grade_level)))
      }

      if (studentIds.length > 0) {
        const [attendanceRes, gradesRes, submissionRes, invoiceRes] = await Promise.all([
          admin.from('attendance').select('*').in('student_id', studentIds).order('date', { ascending: false }),
          admin.from('grades').select('*').in('student_id', studentIds).order('graded_at', { ascending: false }),
          admin.from('assignment_submissions').select('*').in('student_id', studentIds).order('submitted_at', { ascending: false }),
          admin.from('invoices').select('*, students(first_name,last_name,grade_level)').in('student_id', studentIds).neq('status', 'draft').order('due_date', { ascending: true, nullsFirst: false }),
        ])
        attendance = (attendanceRes.data || []) as AttendanceRecord[]
        grades = (gradesRes.data || []) as GradeRecord[]
        submissions = submissionRes.error ? [] : (submissionRes.data || []) as AssignmentSubmission[]
        invoices = invoiceRes.error ? [] : (invoiceRes.data || []) as InvoiceRecord[]
      }
    }
  }

  return (
    <ParentsClient
      viewerRole={role}
      initialAnnouncements={announcements}
      initialStudents={students}
      initialAttendance={attendance}
      initialGrades={grades}
      initialAssignments={assignments}
      initialSubmissions={submissions}
      initialInvoices={invoices}
      moduleVisibility={moduleVisibility}
    />
  )
}
