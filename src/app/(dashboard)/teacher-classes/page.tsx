import Link from 'next/link'
import { safeResourceUrl } from '@/lib/curriculum'
import { redirect } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/admin'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import { getTeacherWorkspace } from '@/lib/portal-server'
import { APPROACHES } from '@/lib/classes'
import { getRequestUser } from '@/lib/auth/request-user'
import { getPrimarySchoolContextForUser } from '@/lib/school-context'
import { getArchetypeVocabulary } from '@/lib/archetype-taxonomy'
import { detectArchetype } from '@/lib/modules'

function safeLink(url: string) {
  try {
    return safeResourceUrl(url)
  } catch {
    return ''
  }
}
export default async function TeacherClassesPage({ searchParams }: {
  searchParams?: Promise<{ class?: string }>
}) {
  const user = await getRequestUser()
  if (!user) redirect('/login')
  if (getUserRole(user) !== 'teacher_guide') redirect(getRoleHomePath(getUserRole(user)))
  const [{ moduleVisibility }, params] = await Promise.all([
    getPrimarySchoolContextForUser(user, 'teacher_guide'),
    searchParams,
  ])
  const className = getArchetypeVocabulary(detectArchetype(moduleVisibility)).classGroupSingular
  let w
  try {
    w = await getTeacherWorkspace(user)
  } catch {
    return (
      <p role="alert" className="p-8 text-red-700">
        Your classes could not be loaded. Refresh to try again.
      </p>
    )
  }
  const selected = w.classes.find((item) => item.id === params?.class) || w.classes[0]
  const { data: students, error } = w.schoolId && selected?.student_ids.length
    ? await createAdminClient()
        .from('students')
        .select('id,first_name,last_name')
        .eq('school_id', w.schoolId)
        .in('id', selected.student_ids)
    : { data: [], error: null }
  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6 md:p-8">
      <header>
        <h1 className="text-2xl font-semibold">My classes</h1>
        <p className="mt-2 text-sm text-slate-500">
          Learners and subject plans for the classes you teach.
        </p>
      </header>
      {error && (
        <p role="alert" className="text-sm text-red-700">
          Learner names could not be loaded. Refresh to try again.
        </p>
      )}
      {!w.classes.length && (
        <p className="text-sm text-slate-500">
          No classes assigned yet. Your operator can add you as a teacher.
        </p>
      )}
      {w.classes.length > 1 && (
        <form action="/teacher-classes" method="get" className="flex flex-wrap items-end gap-2">
          <label className="space-y-1 text-sm font-medium">
            <span className="block">{className}</span>
            <select name="class" defaultValue={selected?.id} className="rounded-lg border border-[var(--line)] bg-white px-3 py-2">
              {w.classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
          <button type="submit" className="rounded-lg bg-[var(--navy)] px-3 py-2 text-sm font-semibold text-white">Show</button>
        </form>
      )}
      {(selected ? [selected] : []).map((c) => (
        <section
          id={`class-${c.id}`}
          key={c.id}
          className="scroll-mt-6 space-y-4 rounded-[13px] border border-[var(--line)] bg-white p-5"
        >
          <h2 className="text-lg font-semibold">{c.name}</h2>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
            {(moduleVisibility.daily_care || moduleVisibility.feed) && (
              <Link className="font-semibold underline" href={`/classes/${c.id}/daily-feed`}>
                {moduleVisibility.daily_care ? 'Room log' : 'Classroom daily feed'}
              </Link>
            )}
            {moduleVisibility.curriculum && (
              <Link className="underline" href="/activities">Plan unit activities</Link>
            )}
            {moduleVisibility.scheduling && (
              <Link className="underline" href={`/sessions?class=${encodeURIComponent(c.id)}`}>Schedule and facilitate</Link>
            )}
            <Link className="underline" href="/teacher-messages">
              Message families
            </Link>
          </div>
          {c.student_ids.length ? (
            <ul className="flex flex-wrap gap-2 text-sm">
              {c.student_ids.map((id) => {
                const s = students?.find((s) => s.id === id)
                return s ? (
                  <li key={id}>
                    <Link
                      href={`/teacher-learners/${id}`}
                      className="rounded-full border border-[var(--line)] bg-white px-3 py-1 hover:bg-[var(--bg-soft)]"
                    >
                      {s.first_name} {s.last_name}
                    </Link>
                  </li>
                ) : (
                  <li key={id} className="px-3 py-1 text-slate-500">
                    Learner
                  </li>
                )
              })}
            </ul>
          ) : (
            <p className="text-sm text-slate-500">No learners added yet</p>
          )}
          {moduleVisibility.curriculum && !c.assignments.length && (
            <p className="text-sm text-slate-500">No subject plans assigned yet.</p>
          )}
          {moduleVisibility.curriculum && c.assignments.map((a) => (
            <div key={a.plan_id} className="space-y-3 border-t border-slate-100 pt-4">
              <div className="flex flex-wrap justify-between gap-2">
                <h3 className="font-medium">{a.snapshot?.title}</h3>
                <span className="text-sm text-slate-500">{APPROACHES[a.approach]}</span>
              </div>
              {a.snapshot?.goals.length ? (
                <ul className="list-inside list-disc text-sm text-slate-600">
                  {a.snapshot.goals.map((g, i) => (
                    <li key={i}>{g}</li>
                  ))}
                </ul>
              ) : null}
              <ol className="space-y-2 text-sm">
                {a.snapshot?.units.map((u, i) => (
                  <li key={i} className="rounded-lg bg-slate-50 p-3">
                    <details>
                      <summary className="cursor-pointer font-medium">
                        {i + 1}. {u.title}
                      </summary>
                      <div className="mt-2 space-y-2">
                        {u.goals.map((g, j) => (
                          <p key={j} className="text-slate-600">
                            {g}
                          </p>
                        ))}
                        {u.resources.map((r, j) =>
                          safeLink(r.url) ? (
                            <p key={j}>
                              <a
                                href={safeLink(r.url)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="underline underline-offset-4"
                              >
                                {r.title} ↗
                              </a>
                            </p>
                          ) : null,
                        )}
                        {!u.goals.length && !u.resources.length && (
                          <p className="text-slate-500">No materials added yet.</p>
                        )}
                      </div>
                    </details>
                  </li>
                ))}
              </ol>
              {a.overrides.map((o) => {
                const s = students?.find((s) => s.id === o.student_id)
                return (
                  <details className="rounded-lg bg-slate-50 p-3 text-sm" key={o.student_id}>
                    <summary className="cursor-pointer font-medium">
                      {s ? `${s.first_name} ${s.last_name}` : 'Learner'} — individual plan
                    </summary>
                    <div className="mt-3 space-y-2">
                      <p>
                        Starting point:{' '}
                        {o.start_unit === null
                          ? 'Class plan'
                          : a.snapshot?.units[o.start_unit]?.title || 'Not set'}
                      </p>
                      {o.pace && <p>Pace: {o.pace}</p>}
                      {o.notes && <p className="whitespace-pre-wrap">{o.notes}</p>}
                    </div>
                  </details>
                )
              })}
            </div>
          ))}
        </section>
      ))}
    </div>
  )
}
