import { redirect } from 'next/navigation'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import { getStudentClassWorkspace } from '@/lib/portal-server'
import { safeResourceUrl } from '@/lib/curriculum'
import { APPROACHES } from '@/lib/classes'
import { getRequestUser } from '@/lib/auth/request-user'
function resourceLink(url: string) {
  try {
    return safeResourceUrl(url)
  } catch {
    return ''
  }
}
export default async function StudentLearningPage() {
  const user = await getRequestUser()
  if (!user) redirect('/login')
  if (getUserRole(user) !== 'student') redirect(getRoleHomePath(getUserRole(user)))
  let w
  try {
    w = await getStudentClassWorkspace(user)
  } catch {
    return (
      <p role="alert" className="p-4 text-sm text-red-700 sm:p-6 md:p-8">
        Your subjects could not be loaded. Refresh to try again.
      </p>
    )
  }
  return (
    <div className="mx-auto min-w-0 max-w-4xl space-y-6 overflow-x-hidden p-4 sm:p-6 md:p-8">
      <header>
        <h1 className="text-2xl font-semibold">My learning</h1>
        <p className="mt-2 text-sm text-slate-500">Your subjects, learning goals and materials.</p>
      </header>
      {!w.student ? (
        <p className="text-sm text-slate-500">
          Ask your school to connect this login to your student record.
        </p>
      ) : !w.classes.length ? (
        <p className="text-sm text-slate-500">
          Your teacher will help you get started once your class is assigned.
        </p>
      ) : (
        w.classes.map((c) => (
          <section key={c.id} className="min-w-0 space-y-4">
            <h2 className="break-words text-lg font-semibold">{c.name}</h2>
            {!c.subjects.length && (
              <p className="text-sm text-slate-500">
                Your subject plans will appear here when they are ready.
              </p>
            )}
            {c.subjects.map((s) => (
              <article
                key={s.id}
                className="min-w-0 space-y-4 overflow-hidden rounded-[13px] border border-[var(--line)] bg-white p-4 sm:p-5"
              >
                <div>
                  <h3 className="break-words font-semibold">{s.title}</h3>
                  <p className="mt-1 text-sm text-slate-500">{APPROACHES[s.approach]}</p>
                </div>
                {s.startUnit !== null && (
                  <p className="text-sm">
                    Your starting point: <strong>{s.units[s.startUnit]?.title}</strong>
                  </p>
                )}
                {s.pace && <p className="text-sm text-slate-600">Your pace: {s.pace}</p>}
                {s.goals.length > 0 && (
                  <div>
                    <h4 className="mb-2 text-sm font-medium">Learning goals</h4>
                    <ul className="space-y-1 break-words pl-5 text-sm text-slate-600 [list-style-position:outside]">
                      {s.goals.map((g, i) => (
                        <li key={i}>{g}</li>
                      ))}
                    </ul>
                  </div>
                )}
                <ol className="space-y-3">
                  {s.units.map((u, i) => (
                    <li
                      key={i}
                      className={`min-w-0 rounded-lg p-3 ${i === s.startUnit ? 'bg-[var(--emerald-tint)]' : 'bg-slate-50'}`}
                    >
                      <details open={i === (s.startUnit ?? 0)}>
                        <summary className="min-h-11 cursor-pointer break-words py-3 text-sm font-medium">
                          <span className="min-w-0">
                            {i + 1}. {u.title}
                          {i === s.startUnit && (
                            <span className="ml-2 inline-block text-xs text-[var(--emerald-dark)]">
                              Start here
                            </span>
                          )}
                          </span>
                        </summary>
                        {u.resources.length > 0 && (
                        <ul className="mt-2 space-y-1">
                          {u.resources.map((r, j) =>
                            resourceLink(r.url) ? (
                              <li key={j}>
                                <a
                                  href={resourceLink(r.url)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex min-h-11 max-w-full items-center break-all text-sm text-slate-600 underline underline-offset-4"
                                >
                                  {r.title} ↗
                                </a>
                              </li>
                            ) : null,
                          )}
                        </ul>
                        )}
                      </details>
                    </li>
                  ))}
                </ol>
              </article>
            ))}
          </section>
        ))
      )}
    </div>
  )
}
