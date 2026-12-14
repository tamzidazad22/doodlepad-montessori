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
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="break-words text-base font-semibold sm:text-lg">{s.title}</h3>
                  <span className="inline-flex items-center rounded-md bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                    {s.approach === 'thematic'
                      ? 'Thematic Inquiry'
                      : s.approach === 'competency'
                        ? 'Competency-based'
                        : (APPROACHES as Record<string, string>)[s.approach] || 'Subject Plan'}
                  </span>
                </div>

                {s.currentTheme && (
                  <div className="rounded-lg border border-sky-100 bg-sky-50/60 p-3 sm:p-4">
                    <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-sky-800">
                      <span className="inline-block h-1.5 w-1.5 rounded-full bg-sky-500" />
                      Weekly Inquiry Focus
                    </div>
                    <p className="mt-1 text-sm font-medium text-sky-950 sm:text-base">
                      {s.currentTheme.question}
                    </p>
                    {s.currentTheme.summary && (
                      <p className="mt-1 text-xs text-sky-800 sm:text-sm">
                        {s.currentTheme.summary}
                      </p>
                    )}
                  </div>
                )}

                {s.startUnit !== null && s.units && s.units[s.startUnit] && (
                  <p className="text-sm">
                    Your starting point: <strong>{s.units[s.startUnit]?.title}</strong>
                  </p>
                )}

                {s.pace && <p className="text-sm text-slate-600">Your pace: {s.pace}</p>}

                {s.goals.length > 0 && (
                  <div>
                    <h4 className="mb-2 text-sm font-medium text-slate-900">Learning goals</h4>
                    <ul className="space-y-1.5 break-words text-sm text-slate-600">
                      {s.goals.map((g, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <span className="mt-1.5 h-1.5 w-1.5 flex-shrink-0 rounded-full bg-emerald-500" />
                          <span>{g}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {s.skills && s.skills.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-sm font-medium text-slate-900">Skills & Competencies</h4>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {s.skills.map((sk) => {
                        const badgeClasses =
                          sk.status === 'Mastered'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : sk.status === 'Practicing'
                              ? 'bg-blue-50 text-blue-700 border border-blue-200'
                              : sk.status === 'Introduced'
                                ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                : 'bg-slate-50 text-slate-600 border border-slate-200'
                        return (
                          <div
                            key={sk.id}
                            className="flex items-start justify-between gap-3 rounded-lg border border-slate-100 bg-slate-50/50 p-3"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="break-words text-sm font-medium text-slate-800">{sk.name}</p>
                              {sk.description ? (
                                <p className="mt-0.5 break-words text-xs text-slate-500">{sk.description}</p>
                              ) : null}
                            </div>
                            <span
                              className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-xs font-medium ${badgeClasses}`}
                            >
                              {sk.status || 'Goal'}
                            </span>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )}

                {s.units && s.units.length > 0 && (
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
                          {u.resources && u.resources.length > 0 && (
                            <ul className="mt-2 space-y-1">
                              {u.resources.map((r, j) =>
                                r.url && resourceLink(r.url) ? (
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
                )}
              </article>
            ))}
          </section>
        ))
      )}
    </div>
  )
}
