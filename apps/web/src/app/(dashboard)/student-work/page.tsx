import StudentWorkClient from '@/components/students/StudentWorkClient'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { GraduationCap } from 'lucide-react'
import { createAdminClient } from '@/lib/supabase/admin'
import { loadStudentWorkspace } from '@/lib/student-workspace-server'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import { getStudentProfile } from '@/lib/student-portal'
import { getRequestUser } from '@/lib/auth/request-user'
import { getPrimarySchoolContextForUser } from '@/lib/school-context'
import { determineInterfaceMode } from '@/lib/student-work-revisions'
import { AssignmentStatsCard } from '@/components/AssignmentStatsCard'
import { loadStudentAssignmentStats } from '@/lib/assignment-tracking-server'
export default async function StudentWorkPage() {
  const user = await getRequestUser()
  if (!user) redirect('/login')
  if (getUserRole(user) !== 'student') redirect(getRoleHomePath(getUserRole(user)))
  const [student, { moduleVisibility }] = await Promise.all([
    getStudentProfile(user.id),
    getPrimarySchoolContextForUser(user, 'student'),
  ])
  let sessions = null
  let loadFailed = false
  let assignmentStats = null
  if (student) {
    try {
      sessions = await loadStudentWorkspace(createAdminClient(), student)
    } catch {
      loadFailed = true
    }
    try {
      assignmentStats = await loadStudentAssignmentStats(student.school_id, student.id)
    } catch {
      assignmentStats = null
    }
  }
  return (
    <div className="mx-auto min-w-0 max-w-4xl space-y-6 overflow-x-hidden px-4 py-5 sm:space-y-8 sm:p-6 md:p-8">
      <header>
        <h1 className="text-2xl font-semibold text-[var(--navy)]">My work</h1>
        <p className="mt-2 text-sm text-slate-500">
          What to finish, what you have sent, and feedback from your teacher.
        </p>
        <Link
          href="/student-work/whiteboard"
          className="mt-3 inline-flex min-h-11 w-full items-center justify-center rounded-lg border-2 border-[var(--navy)] bg-[var(--navy)] px-4 py-2.5 text-sm font-bold text-white hover:bg-[var(--navy-hover)] sm:w-auto"
        >
          Open my whiteboard
        </Link>
      </header>
      {loadFailed && (
        <p role="alert" className="text-sm text-red-700">
          Your sessions could not be loaded. Refresh to try again.
        </p>
      )}
      {sessions && assignmentStats && <AssignmentStatsCard stats={assignmentStats} title="My assignments" />}
      {sessions && (
        <StudentWorkClient
          initial={sessions}
          showPortfolio={moduleVisibility.portfolios}
          studentId={student?.id}
          initialMode={student ? determineInterfaceMode(student) : 'standard'}
          studentName={student ? `${student.first_name} ${student.last_name}` : undefined}
        />
      )}
      {!student && (
        <div
          role="status"
          className="flex flex-col gap-3 rounded-[13px] border border-amber-200 bg-amber-50/70 p-4 sm:flex-row sm:items-center sm:gap-4 sm:p-5"
        >
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
            <GraduationCap className="h-6 w-6" aria-hidden="true" />
          </div>
          <div className="min-w-0 space-y-1">
            <h2 className="text-sm font-semibold text-amber-900">
              Student record not connected
            </h2>
            <p className="text-xs text-amber-800/90 sm:text-sm">
              Ask your school to connect this login to your student record. Once linked, your assignments, submissions, and feedback will appear here.
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
