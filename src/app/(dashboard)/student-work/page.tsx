import StudentSessions from '@/components/StudentSessions'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import { getStudentPortalData } from '@/lib/student-portal'
import { getPrimarySchoolContextForUser } from '@/lib/school-context'
export default async function StudentWorkPage() {
  const db = await createClient()
  const {
    data: { user },
  } = await db.auth.getUser()
  if (!user) redirect('/login')
  if (getUserRole(user) !== 'student') redirect(getRoleHomePath(getUserRole(user)))
  const [data, { moduleVisibility: v }] = await Promise.all([
    getStudentPortalData(user.email),
    getPrimarySchoolContextForUser(user, 'student'),
  ])
  const feedback = [
    ...(v.studentHomework
      ? data.submissions
          .filter((s) => s.feedback)
          .map((s) => ({
            id: s.id,
            title: data.assignments.find((a) => a.id === s.assignment_id)?.title || 'Assignment',
            feedback: s.feedback,
            date: s.reviewed_at || s.submitted_at,
            href: '/student-homework',
          }))
      : []),
    ...(v.studentExams
      ? data.quizAttempts
          .filter((a) => a.feedback)
          .map((a) => ({
            id: a.id,
            title: data.quizzes.find((q) => q.id === a.quiz_id)?.title || 'Assessment',
            feedback: a.feedback,
            date: a.reviewed_at || a.submitted_at,
            href: '/student-exams',
          }))
      : []),
  ].sort((a, b) => b.date.localeCompare(a.date))
  const pending = data.assignments.filter(
    (a) => !data.submissions.some((s) => s.assignment_id === a.id && s.status !== 'returned'),
  )
  const quizzes = data.quizzes.filter(
    (q) => !data.quizAttempts.some((a) => a.quiz_id === q.id && a.status !== 'returned'),
  )
  return (
    <div className="mx-auto max-w-4xl space-y-8 p-6 md:p-8">
      <header>
        <h1 className="text-2xl font-semibold">My work</h1>
        <p className="mt-2 text-sm text-slate-500">
          Work to finish and feedback from your teacher.
        </p>
      </header>
      <StudentSessions />
      {!data.student ? (
        <p className="text-sm text-slate-500">
          Ask your school to connect this login email to your student record.
        </p>
      ) : (
        <>
          <section>
            <h2 className="font-semibold">To do</h2>
            <div className="mt-3 divide-y divide-[var(--line)]">
              {v.studentHomework &&
                pending.map((a) => (
                  <Link
                    key={a.id}
                    href="/student-homework"
                    className="flex justify-between gap-3 py-4 text-sm"
                  >
                    <span>{a.title}</span>
                    <span className="text-slate-500">
                      {a.due_date ? `Due ${a.due_date}` : 'Assignment'} →
                    </span>
                  </Link>
                ))}
              {v.studentExams &&
                quizzes.map((q) => (
                  <Link
                    key={q.id}
                    href="/student-exams"
                    className="flex justify-between gap-3 py-4 text-sm"
                  >
                    <span>{q.title}</span>
                    <span className="text-slate-500">Assessment →</span>
                  </Link>
                ))}
              {(!v.studentHomework || !pending.length) && (!v.studentExams || !quizzes.length) && (
                <p className="py-4 text-sm text-slate-500">Nothing waiting to be completed.</p>
              )}
            </div>
          </section>
          <section>
            <h2 className="font-semibold">Teacher feedback</h2>
            {!feedback.length ? (
              <p className="mt-3 text-sm text-slate-500">
                Feedback will appear here after your teacher reviews your work.
              </p>
            ) : (
              <ul className="mt-3 space-y-3">
                {feedback.map((f) => (
                  <li
                    key={f.id}
                    className="rounded-[13px] border border-[var(--line)] bg-white p-4"
                  >
                    <Link href={f.href} className="text-sm font-semibold">
                      {f.title} →
                    </Link>
                    <p className="mt-2 whitespace-pre-wrap text-sm text-slate-600">{f.feedback}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  )
}
