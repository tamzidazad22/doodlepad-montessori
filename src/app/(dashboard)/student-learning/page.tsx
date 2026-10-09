import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import { getStudentClassWorkspace } from '@/lib/portal-server'
import { safeResourceUrl } from '@/lib/curriculum'
import { APPROACHES } from '@/lib/classes'
function resourceLink(url: string) {
  try {
    return safeResourceUrl(url)
  } catch {
    return ''
  }
}
export default async function StudentLearningPage() {
  const db = await createClient()
  const {
    data: { user },
  } = await db.auth.getUser()
  if (!user) redirect('/login')
  if (getUserRole(user) !== 'student') redirect(getRoleHomePath(getUserRole(user)))
  let w
  try {
    w = await getStudentClassWorkspace(user)
  } catch {
    return (
      <p role="alert" className="p-8 text-red-700">
        Your subjects could not be loaded. Refresh to try again.
      </p>
    )
  }
  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6 md:p-8">
      <header>
        <h1 className="text-2xl font-semibold">My learning</h1>
        <p className="mt-2 text-sm text-slate-500">Your subjects, learning goals and materials.</p>
      </header>
      {!w.student ? (
        <p className="text-sm text-slate-500">
          Ask your school to connect this login email to your student record.
        </p>
      ) : !w.classes.length ? (
        <p className="text-sm text-slate-500">
          Your teacher will help you get started once your class is assigned.
        </p>
      ) : (
        w.classes.map((c) => (
          <section key={c.id} className="space-y-4">
            <h2 className="text-lg font-semibold">{c.name}</h2>
            {!c.subjects.length && (
              <p className="text-sm text-slate-500">
                Your subject plans will appear here when they are ready.
              </p>
            )}
            {c.subjects.map((s) => (
              <article
                key={s.id}
                className="space-y-4 rounded-[13px] border border-[var(--line)] bg-white p-5"
              >
                <div>
                  <h3 className="font-semibold">{s.title}</h3>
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
                    <ul className="list-inside list-disc space-y-1 text-sm text-slate-600">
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
                      className={`rounded-lg p-3 ${i === s.startUnit ? 'bg-[var(--emerald-tint)]' : 'bg-slate-50'}`}
                    >
                      <p className="text-sm font-medium">
                        {i + 1}. {u.title}
                        {i === s.startUnit && (
                          <span className="ml-2 text-xs text-[var(--emerald-dark)]">
                            Start here
                          </span>
                        )}
                      </p>
                      {u.resources.length > 0 && (
                        <ul className="mt-2 space-y-1">
                          {u.resources.map((r, j) =>
                            resourceLink(r.url) ? (
                              <li key={j}>
                                <a
                                  href={resourceLink(r.url)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-sm text-slate-600 underline underline-offset-4"
                                >
                                  {r.title} ↗
                                </a>
                              </li>
                            ) : null,
                          )}
                        </ul>
                      )}
                    </li>
                  ))}
                </ol>
              </article>
            ))}
          </section>
        ))
      )}
      <p className="text-sm text-slate-500">
        Looking for something your teacher shared earlier?{' '}
        <Link href="/student-study" className="underline">
          Open materials
        </Link>
        .
      </p>
    </div>
  )
}
