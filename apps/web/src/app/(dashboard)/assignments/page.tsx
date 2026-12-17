import { redirect } from 'next/navigation'
import { getRequestUser } from '@/lib/auth/request-user'
import { getRoleHomePath, getUserRole, isOperatorRole } from '@/lib/auth/roles'
import { getPrimarySchoolContextForUser } from '@/lib/school-context'
import { getTeacherWorkspace, getStudentClassWorkspace } from '@/lib/portal-server'
import { getStudentProfile } from '@/lib/student-portal'
import { createAdminClient } from '@/lib/supabase/admin'
import { fetchAssignments } from '@/lib/assignments-server'
import type { AssignmentRow, SubmissionRow } from '@/lib/assignments-server'
import AssignmentsClient from './AssignmentsClient'
import type {
  AssignmentData,
  SubmissionData,
  ClassOption,
  SessionOption,
  StudentRosterItem,
} from './AssignmentsClient'

export const dynamic = 'force-dynamic'

export default async function AssignmentsPage() {
  const user = await getRequestUser()
  if (!user) redirect('/login')

  const role = getUserRole(user)
  if (!isOperatorRole(role) && role !== 'teacher_guide' && role !== 'student') {
    redirect(getRoleHomePath(role))
  }

  const { schoolId, moduleVisibility } = await getPrimarySchoolContextForUser(user, role)
  if (!schoolId) redirect(getRoleHomePath(role))

  if (moduleVisibility.curriculum === false) {
    return (
      <div className="mx-auto max-w-3xl p-4 sm:p-6 lg:p-8">
        <div className="rounded-[13px] border border-slate-200 bg-white p-6 shadow-xs">
          <h1 className="text-xl font-bold text-[var(--navy)]">Assignments & Activities</h1>
          <p className="mt-2 text-sm text-slate-500">
            Turn on Curriculum in Settings to use assignments and activities.
          </p>
        </div>
      </div>
    )
  }

  const db = createAdminClient()

  // ------------------------------------------------------------------
  // Student role branch
  // ------------------------------------------------------------------
  if (role === 'student') {
    const student = await getStudentProfile(user.id)
    if (!student) {
      return (
        <div className="mx-auto max-w-3xl p-4 sm:p-6 lg:p-8">
          <div className="rounded-[13px] border border-slate-200 bg-white p-6 shadow-xs">
            <h1 className="text-xl font-bold text-[var(--navy)]">My Assignments</h1>
            <p className="mt-2 text-sm text-slate-500">
              Ask your school administrator to link this login to your student profile.
            </p>
          </div>
        </div>
      )
    }

    const studentWorkspace = await getStudentClassWorkspace(user).catch(() => null)
    const studentClasses: ClassOption[] = (studentWorkspace?.classes ?? []).map((c) => ({
      id: c.id,
      name: c.name,
      student_ids: [student.id],
    }))
    const studentClassIds = studentClasses.map((c) => c.id)

    // Load assignments published for the school or student's classes
    let rawAssignments: AssignmentRow[] = []
    try {
      rawAssignments = await fetchAssignments(db, student.school_id, { status: 'published' })
    } catch {
      rawAssignments = []
    }

    const filteredAssignments = rawAssignments.filter(
      (a) => !a.class_id || studentClassIds.includes(a.class_id),
    )

    // Load student's own submissions
    const { data: rawSubmissions } = await db
      .from('assignment_submissions')
      .select('*')
      .eq('school_id', student.school_id)
      .eq('student_id', student.id)

    const classNameMap = new Map(studentClasses.map((c) => [c.id, c.name]))

    const assignments: AssignmentData[] = filteredAssignments.map((a) => ({
      id: a.id,
      school_id: a.school_id,
      class_id: a.class_id,
      className: a.class_id ? classNameMap.get(a.class_id) ?? 'Class Assignment' : 'School-Wide',
      session_id: a.session_id,
      title: a.title,
      subject: a.subject,
      instructions: a.instructions,
      objectives: a.objectives ?? [],
      submission_types: a.submission_types ?? ['text'],
      grading_type: a.grading_type ?? 'mastery',
      points: a.points ?? 100,
      due_date: a.due_date,
      allow_peer_showcase: a.allow_peer_showcase ?? false,
      status: a.status,
      quiz_data: a.quiz_data ?? [],
      template_materials: (a.template_materials as AssignmentData['template_materials']) ?? [],
      created_by: a.created_by,
      created_at: a.created_at,
      updated_at: a.updated_at,
    }))

    const submissions: SubmissionData[] = (
      (rawSubmissions ?? []) as Array<Record<string, unknown>>
    ).map((s) => ({
      id: String(s.id),
      assignment_id: String(s.assignment_id),
      student_id: String(s.student_id),
      studentName: `${student.first_name} ${student.last_name}`.trim(),
      school_id: String(s.school_id),
      submission_type: String(s.submission_type ?? 'text'),
      response: String(s.response ?? ''),
      attachments: Array.isArray(s.attachments)
        ? (s.attachments as Array<{ name: string; url: string; size?: number; type?: string }>)
        : [],
      quiz_answers: (s.quiz_answers as Record<string, unknown>) ?? {},
      status: (s.status as SubmissionData['status']) ?? 'submitted',
      score: typeof s.score === 'number' ? s.score : null,
      mastery_rating: typeof s.mastery_rating === 'number' ? s.mastery_rating : null,
      feedback: typeof s.feedback === 'string' ? s.feedback : null,
      revision_note: typeof s.revision_note === 'string' ? s.revision_note : null,
      submitted_at: String(s.submitted_at ?? ''),
      reviewed_at: typeof s.reviewed_at === 'string' ? s.reviewed_at : null,
      reviewed_by: typeof s.reviewed_by === 'string' ? s.reviewed_by : null,
    }))

    return (
      <AssignmentsClient
        role="student"
        studentProfile={{
          id: student.id,
          name: `${student.first_name} ${student.last_name}`.trim(),
        }}
        classes={studentClasses}
        sessions={[]}
        students={[{ id: student.id, name: `${student.first_name} ${student.last_name}`.trim() }]}
        initialAssignments={assignments}
        initialSubmissions={submissions}
      />
    )
  }

  // ------------------------------------------------------------------
  // Operator / Teacher role branch
  // ------------------------------------------------------------------
  let classRows: { id: string; name: string; student_ids: string[] | null }[] = []
  if (isOperatorRole(role)) {
    const { data } = await db
      .from('school_classes')
      .select('id,name,student_ids')
      .eq('school_id', schoolId)
      .eq('archived', false)
      .order('name')
    classRows = (data ?? []) as typeof classRows
  } else {
    const workspace = await getTeacherWorkspace(user).catch(() => null)
    classRows =
      workspace && workspace.schoolId === schoolId
        ? workspace.classes.map((c) => ({
            id: c.id,
            name: c.name,
            student_ids: c.student_ids ?? [],
          }))
        : []
  }

  const classes: ClassOption[] = classRows.map((c) => ({
    id: c.id,
    name: c.name,
    student_ids: c.student_ids ?? [],
  }))

  const studentIds = [...new Set(classes.flatMap((c) => c.student_ids ?? []))]
  const { data: studentRows } = studentIds.length
    ? await db
        .from('students')
        .select('id,first_name,last_name,status')
        .eq('school_id', schoolId)
        .in('id', studentIds)
    : { data: [] as { id: string; first_name: string | null; last_name: string | null; status: string | null }[] }

  const studentNameMap = new Map(
    (studentRows ?? []).map((s) => [
      s.id,
      `${s.first_name ?? ''} ${s.last_name ?? ''}`.trim() || 'Student',
    ]),
  )

  const students: StudentRosterItem[] = (studentRows ?? []).map((s) => ({
    id: s.id,
    name: `${s.first_name ?? ''} ${s.last_name ?? ''}`.trim() || 'Student',
  }))

  // Load recent learning sessions
  const classIds = classes.map((c) => c.id)
  let sessionRows: { id: string; class_id: string; starts_at: string; ends_at?: string | null; activity_snapshot: { title?: string } | null }[] = []
  if (classIds.length) {
    const { data: sessData } = await db
      .from('learning_sessions')
      .select('id,class_id,starts_at,ends_at,activity_snapshot')
      .eq('school_id', schoolId)
      .in('class_id', classIds)
      .neq('status', 'cancelled')
      .order('starts_at', { ascending: false })
      .limit(60)
    sessionRows = (sessData ?? []) as typeof sessionRows
  }

  const sessions: SessionOption[] = sessionRows.map((s) => ({
    id: s.id,
    class_id: s.class_id,
    starts_at: s.starts_at,
    ends_at: s.ends_at ?? null,
    title: s.activity_snapshot?.title?.trim() || 'Session',
  }))

  // Fetch all assignments for school
  let rawAssignments: AssignmentRow[] = []
  try {
    rawAssignments = await fetchAssignments(db, schoolId)
  } catch {
    rawAssignments = []
  }

  // Fetch all submissions for school
  const { data: rawSubmissions } = await db
    .from('assignment_submissions')
    .select('*')
    .eq('school_id', schoolId)

  const classNameMap = new Map(classes.map((c) => [c.id, c.name]))
  const sessionNameMap = new Map(sessions.map((s) => [s.id, s.title]))

  const allSubmissions: SubmissionData[] = (
    (rawSubmissions ?? []) as Array<Record<string, unknown>>
  ).map((s) => ({
    id: String(s.id),
    assignment_id: String(s.assignment_id),
    student_id: String(s.student_id),
    studentName: studentNameMap.get(String(s.student_id)) ?? 'Student',
    school_id: String(s.school_id),
    submission_type: String(s.submission_type ?? 'text'),
    response: String(s.response ?? ''),
    attachments: Array.isArray(s.attachments)
      ? (s.attachments as Array<{ name: string; url: string; size?: number; type?: string }>)
      : [],
    quiz_answers: (s.quiz_answers as Record<string, unknown>) ?? {},
    status: (s.status as SubmissionData['status']) ?? 'submitted',
    score: typeof s.score === 'number' ? s.score : null,
    mastery_rating: typeof s.mastery_rating === 'number' ? s.mastery_rating : null,
    feedback: typeof s.feedback === 'string' ? s.feedback : null,
    revision_note: typeof s.revision_note === 'string' ? s.revision_note : null,
    submitted_at: String(s.submitted_at ?? ''),
    reviewed_at: typeof s.reviewed_at === 'string' ? s.reviewed_at : null,
    reviewed_by: typeof s.reviewed_by === 'string' ? s.reviewed_by : null,
  }))

  // Precompute stats per assignment
  const assignments: AssignmentData[] = rawAssignments.map((a) => {
    const classObj = classes.find((c) => c.id === a.class_id)
    const totalStudents = classObj?.student_ids?.length ?? studentIds.length ?? 0
    const subs = allSubmissions.filter((s) => s.assignment_id === a.id)
    const submittedCount = subs.length
    const needsReviewCount = subs.filter((s) => s.status === 'submitted').length
    const approvedCount = subs.filter((s) => s.status === 'reviewed').length
    const revisionCount = subs.filter((s) => s.status === 'revision_requested').length

    return {
      id: a.id,
      school_id: a.school_id,
      class_id: a.class_id,
      className: a.class_id ? classNameMap.get(a.class_id) ?? 'Class' : 'School-Wide',
      session_id: a.session_id,
      sessionTitle: a.session_id ? sessionNameMap.get(a.session_id) : undefined,
      title: a.title,
      subject: a.subject,
      instructions: a.instructions,
      objectives: a.objectives ?? [],
      submission_types: a.submission_types ?? ['text'],
      grading_type: a.grading_type ?? 'mastery',
      points: a.points ?? 100,
      due_date: a.due_date,
      allow_peer_showcase: a.allow_peer_showcase ?? false,
      status: a.status,
      quiz_data: a.quiz_data ?? [],
      template_materials: (a.template_materials as AssignmentData['template_materials']) ?? [],
      created_by: a.created_by,
      created_at: a.created_at,
      updated_at: a.updated_at,
      stats: {
        totalStudents,
        submittedCount,
        needsReviewCount,
        approvedCount,
        revisionCount,
      },
    }
  })

  return (
    <AssignmentsClient
      role={isOperatorRole(role) ? 'operator' : 'teacher_guide'}
      classes={classes}
      sessions={sessions}
      students={students}
      initialAssignments={assignments}
      initialSubmissions={allSubmissions}
    />
  )
}
