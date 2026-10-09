import StudentSessions from '@/components/StudentSessions'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import { getStudentHomeData } from '@/lib/student-portal'
import { getPrimarySchoolContextForUser } from '@/lib/school-context'
export default async function StudentHomePage() {
  const db = await createClient()
  const {
    data: { user },
  } = await db.auth.getUser()
  if (!user) redirect('/login')
  if (getUserRole(user) !== 'student') redirect(getRoleHomePath(getUserRole(user)))
  const [data, { moduleVisibility: v }] = await Promise.all([
    getStudentHomeData(user.email),
    getPrimarySchoolContextForUser(user, 'student'),
  ])
  const work = [
    ...(v.studentHomework
      ? data.assignments
          .filter(
            (a) =>
              !data.submissions.some((s) => s.assignment_id === a.id && s.status !== 'returned'),
          )
          .map((a) => ({ id: a.id, title: a.title, due: a.due_date, href: '/student-homework' }))
      : []),
    ...(v.studentExams
      ? data.quizzes
          .filter(
            (q) => !data.quizAttempts.some((a) => a.quiz_id === q.id && a.status !== 'returned'),
          )
          .map((q) => ({ id: q.id, title: q.title, due: q.due_date, href: '/student-exams' }))
      : []),
  ]
    .sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'))
    .slice(0, 5)
  return (
    <div className="mx-auto max-w-4xl space-y-8 p-6 md:p-8">
      <header>
        <h1 className="text-2xl font-semibold">
          {data.student ? `Hello, ${data.student.first_name}` : 'Today'}
        </h1>
        <p className="mt-2 text-sm text-slate-500">Choose what to work on next.</p>
      </header>
      <StudentSessions compact />
      {!data.student ? (
        <p className="text-sm text-slate-500">
          Ask your school to connect this login email to your student record.
        </p>
      ) : (
        <>
          <section>
            <div className="flex justify-between gap-4">
              <h2 className="font-semibold">Up next</h2>
              <Link href="/student-work" className="text-sm text-slate-500">
                All my work →
              </Link>
            </div>
            {work.length ? (
              <ul className="mt-3 divide-y divide-[var(--line)]">
                {work.map((w) => (
                  <li key={w.id}>
                    <Link href={w.href} className="flex justify-between gap-4 py-4 text-sm">
                      <span>{w.title}</span>
                      <span className="text-slate-500">{w.due ? `Due ${w.due}` : 'Open'} →</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-4 text-sm text-slate-500">
                No assignments waiting. Explore your subjects or check your teacher’s feedback.
              </p>
            )}
          </section>
          <Link
            href="/student-learning"
            className="flex justify-between rounded-[13px] border border-[var(--line)] bg-white p-5"
          >
            <div>
              <h2 className="font-semibold">My learning</h2>
              <p className="mt-1 text-sm text-slate-500">
                Open your subjects, goals and materials.
              </p>
            </div>
            <span aria-hidden="true">→</span>
          </Link>
          {v.scheduling && (
            <Link
              href="/student-routine"
              className="inline-block text-sm text-slate-500 hover:text-slate-900"
            >
              View school schedule →
            </Link>
          )}
        </>
      )}
    </div>
  )
}
