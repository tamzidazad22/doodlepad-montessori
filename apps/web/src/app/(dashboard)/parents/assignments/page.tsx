import { redirect } from 'next/navigation'
import { getRequestUser } from '@/lib/auth/request-user'
import { getUserRole } from '@/lib/auth/roles'
import { getParentBase } from '@/lib/parent-portal-server'
import { createAdminClient } from '@/lib/supabase/admin'
import ParentAssignmentsClient from './ParentAssignmentsClient'
import type { AssignmentRow, SubmissionRow, TemplateMaterial } from '@/lib/assignments-server'

export const dynamic = 'force-dynamic'

export type ChildAssignmentData = {
  childId: string
  childName: string
  assignments: Array<{
    id: string
    title: string
    subject: string
    instructions: string
    objectives: string[]
    due_date: string | null
    points: number
    grading_type: string
    template_materials?: TemplateMaterial[]
    submission: SubmissionRow | null
  }>
}

export default async function ParentAssignmentsPage() {
  const user = await getRequestUser()
  if (!user) redirect('/login')
  if (getUserRole(user) !== 'parent') redirect('/parents')

  const base = await getParentBase()
  const admin = createAdminClient()

  const childrenData: ChildAssignmentData[] = await Promise.all(
    base.children.map(async (child) => {
      let assignments: AssignmentRow[] = []
      let submissions: SubmissionRow[] = []

      try {
        const { data: rawAssignments } = await admin
          .from('assignments')
          .select('*')
          .eq('school_id', child.school_id)
          .eq('status', 'published')
          .order('created_at', { ascending: false })
        assignments = (rawAssignments ?? []) as AssignmentRow[]
      } catch {
        assignments = []
      }

      try {
        const { data: rawSubmissions } = await admin
          .from('assignment_submissions')
          .select('*')
          .eq('school_id', child.school_id)
          .eq('student_id', child.id)
        submissions = (rawSubmissions ?? []) as SubmissionRow[]
      } catch {
        submissions = []
      }

      const submissionMap = new Map(submissions.map((s) => [s.assignment_id, s]))

      return {
        childId: child.id,
        childName: `${child.first_name} ${child.last_name}`.trim(),
        assignments: assignments.map((a) => ({
          id: a.id,
          title: a.title,
          subject: a.subject,
          instructions: a.instructions,
          objectives: a.objectives ?? [],
          due_date: a.due_date,
          points: a.points ?? 100,
          grading_type: a.grading_type,
          template_materials: a.template_materials ?? [],
          submission: submissionMap.get(a.id) ?? null,
        })),
      }
    }),
  )

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-4 sm:p-6 lg:p-8">
      <header>
        <h1 className="text-2xl font-bold text-[var(--navy)]">Assignments</h1>
        <p className="mt-1 text-sm text-[var(--slate)]">
          Your {base.children.length === 1 ? "child's" : "children's"} assignments and submission status.
        </p>
      </header>
      <ParentAssignmentsClient children={childrenData} />
    </div>
  )
}
