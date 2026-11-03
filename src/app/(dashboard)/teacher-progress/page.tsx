import LearningWorkspace from '@/components/LearningWorkspace'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import { getTeacherWorkspace } from '@/lib/portal-server'
export default async function TeacherProgressPage() {
  const db = await createClient()
  const {
    data: { user },
  } = await db.auth.getUser()
  if (!user) redirect('/login')
  if (getUserRole(user) !== 'teacher_guide') redirect(getRoleHomePath(getUserRole(user)))
  let w
  try {
    w = await getTeacherWorkspace(user)
  } catch {
    return (
      <p role="alert" className="p-8 text-red-700">
        Learner progress could not be loaded. Refresh to try again.
      </p>
    )
  }
  const admin = createAdminClient()
  const [students, grades] = await Promise.all([
    w.schoolId
      ? admin
          .from('students')
          .select('id,first_name,last_name')
          .eq('school_id', w.schoolId)
          .in('id', w.studentIds)
      : Promise.resolve({ data: [], error: null }),
    admin
      .from('grades')
      .select('id,student_id,subject,score,max_score,letter_grade,graded_at')
      .in('student_id', w.studentIds)
      .order('graded_at', { ascending: false })
      .limit(100),
  ])
  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6 md:p-8">
      <LearningWorkspace mode="progress" />
      <header>
        <h1 className="text-2xl font-semibold">Progress</h1>
        <p className="mt-2 text-sm text-slate-500">
          Recent recorded results for learners in your assigned classes.
        </p>
      </header>
      {students.error || grades.error ? (
        <p role="alert" className="text-sm text-red-700">
          Results could not be loaded. Refresh to try again.
        </p>
      ) : !grades.data?.length ? (
        <p className="text-sm text-slate-500">No results recorded for your learners yet.</p>
      ) : (
        <ul className="divide-y divide-[var(--line)]">
          {grades.data.map((g) => {
            const s = students.data?.find((s) => s.id === g.student_id)
            return (
              <li key={g.id} className="flex justify-between gap-4 py-4 text-sm">
                <div>
                  <p className="font-medium">
                    {s ? (
                      <Link className="underline-offset-4 hover:underline" href={`/teacher-learners/${s.id}`}>
                        {s.first_name} {s.last_name}
                      </Link>
                    ) : (
                      'Learner'
                    )}
                  </p>
                  <p className="mt-1 text-slate-500">
                    {g.subject} · {g.graded_at}
                  </p>
                </div>
                <span>
                  {g.letter_grade ||
                    (g.score !== null ? `${g.score} / ${g.max_score}` : 'Feedback recorded')}
                </span>
              </li>
            )
          })}
        </ul>
      )}
      <p className="text-sm text-slate-500">
        A recorded score is one piece of evidence about learning.
      </p>
      <Link href="/assignments" className="inline-block text-sm underline">
        Review learner work →
      </Link>
    </div>
  )
}
