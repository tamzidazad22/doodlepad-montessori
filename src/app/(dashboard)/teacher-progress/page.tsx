import LearningWorkspace from '@/components/LearningWorkspace'
import MasteryRubricView from '@/components/mastery/MasteryRubricView'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import { loadClassProgress } from '@/lib/learner-progress-server'
import { attendanceText } from '@/lib/learner-progress'
import { recordLabel } from '@/lib/learner-profile'
import { getRequestUser } from '@/lib/auth/request-user'

export default async function TeacherProgressPage() {
  const user = await getRequestUser()
  if (!user) redirect('/login')
  if (getUserRole(user) !== 'teacher_guide') redirect(getRoleHomePath(getUserRole(user)))
  let progress
  try {
    progress = await loadClassProgress(user)
  } catch {
    return (
      <p role="alert" className="p-8 text-red-700">
        Learner progress could not be loaded. Refresh to try again.
      </p>
    )
  }
  const day = (iso: string) =>
    new Intl.DateTimeFormat('en-GB', {
      day: 'numeric',
      month: 'short',
      timeZone: progress.timeZone,
    }).format(new Date(iso))

  return (
    <div className="mx-auto max-w-5xl space-y-8 p-6 md:p-8">
      <header>
        <h1 className="text-2xl font-semibold text-[var(--navy)]">Progress</h1>
        <p className="mt-2 text-sm text-[var(--slate)]">
          How each learner in your classes is doing, from the sessions you have recorded.
        </p>
      </header>

      {progress.failed && (
        <p role="alert" className="text-sm text-red-700">
          Some progress could not be loaded. Refresh to try again.
        </p>
      )}
      {!progress.classes.length && (
        <p className="text-sm text-[var(--slate)]">
          No classes assigned yet. Progress appears once your operator adds you to a class.
        </p>
      )}

      {progress.classes.map((c) => {
        const toMark = c.learners.reduce((n, l) => n + l.progress.unmarked, 0)
        return (
          <section
            key={c.id}
            aria-labelledby={`progress-${c.id}`}
            className="rounded-[13px] border border-[var(--line)] bg-white"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2 px-5 pt-5">
              <h2 id={`progress-${c.id}`} className="text-lg font-semibold text-[var(--navy)]">
                {c.name}
              </h2>
              {toMark > 0 && (
                <p className="text-sm text-[var(--slate)]">
                  {toMark} learner session{toMark === 1 ? '' : 's'} without attendance.{' '}
                  <Link href="/sessions" className="underline">
                    Open sessions
                  </Link>
                </p>
              )}
            </div>
            {c.learners.length === 0 ? (
              <p className="px-5 pb-5 pt-3 text-sm text-[var(--slate)]">No learners in this class yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="mt-3 w-full min-w-[34rem] text-left text-sm">
                  <thead>
                    <tr className="border-y border-[var(--line)] bg-[var(--bg)] text-xs uppercase tracking-wide text-[var(--slate)]">
                      <th scope="col" className="px-5 py-2 font-semibold">Learner</th>
                      <th scope="col" className="px-3 py-2 font-semibold">Attended</th>
                      <th scope="col" className="px-3 py-2 font-semibold">Activities done</th>
                      <th scope="col" className="px-3 py-2 font-semibold">Latest understanding</th>
                      <th scope="col" className="px-5 py-2 font-semibold">Last session</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--line)]">
                    {c.learners.map((l) => (
                      <tr key={l.id}>
                        <th scope="row" className="px-5 py-3 font-medium">
                          <Link
                            href={`/teacher-learners/${l.id}`}
                            className="underline-offset-4 hover:underline"
                          >
                            {l.name}
                          </Link>
                        </th>
                        <td className="px-3 py-3">
                          {attendanceText(l.progress) ?? <span className="text-[var(--slate)]">Not marked</span>}
                        </td>
                        <td className="px-3 py-3">
                          {l.progress.held ? `${l.progress.completed} of ${l.progress.held}` : (
                            <span className="text-[var(--slate)]">No sessions yet</span>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          {l.progress.latestUnderstanding ? (
                            recordLabel(l.progress.latestUnderstanding)
                          ) : (
                            <span className="text-[var(--slate)]">Not observed</span>
                          )}
                        </td>
                        <td className="px-5 py-3">
                          {l.progress.lastSessionAt ? (
                            day(l.progress.lastSessionAt)
                          ) : (
                            <span className="text-[var(--slate)]">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )
      })}

      <section aria-labelledby="mastery-heading" className="space-y-4">
        <div>
          <h2 id="mastery-heading" className="text-lg font-semibold text-[var(--navy)]">
            Mastery rubric & re-assessment portfolio
          </h2>
          <p className="mt-1 text-sm text-[var(--slate)]">
            Inspect each learner&apos;s rating on the 0–4, Montessori or traditional scale, follow
            multi-attempt growth (Attempt 1 → Attempt 2), and open attached work evidence.
          </p>
        </div>
        <div className="rounded-[13px] border border-[var(--line)] bg-white p-4 md:p-5">
          <MasteryRubricView title="Mastery rubric" />
        </div>
      </section>

      <section aria-labelledby="updates-heading" className="space-y-4">
        <div>
          <h2 id="updates-heading" className="text-lg font-semibold text-[var(--navy)]">
            Observations and family updates
          </h2>
          <p className="mt-1 text-sm text-[var(--slate)]">
            Review what you recorded, then share an update with each family.
          </p>
        </div>
        <LearningWorkspace mode="progress" />
      </section>
      <p className="text-xs text-[var(--slate)]">
        A recorded result is one piece of evidence about learning, not a verdict.
      </p>
    </div>
  )
}
