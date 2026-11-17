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
import type { SchoolClass } from '@/lib/classes'
import { ClassBlockList, type ClassBlock, type BlockStatus } from '@/components/teacher/ClassBlockList'

function safeLink(url: string) {
  try {
    return safeResourceUrl(url)
  } catch {
    return ''
  }
}
type Assignment = SchoolClass['assignments'][number]
type Progress = Map<string, { total: number; done: number; started: boolean }>

// Real data only: activities planned per block, and sessions held for them.
async function loadBlockProgress(schoolId: string | null, c?: SchoolClass): Promise<Progress | null> {
  if (!schoolId || !c || !c.assignments.length) return null
  const db = createAdminClient()
  const planIds = c.assignments.map((a) => a.plan_id)
  const [acts, sessions] = await Promise.all([
    db.from('learning_activities').select('id,plan_id,unit_index').eq('school_id', schoolId).eq('archived', false).in('plan_id', planIds),
    db.from('learning_sessions').select('activity_id,status').eq('school_id', schoolId).eq('class_id', c.id).neq('status', 'cancelled'),
  ])
  if (acts.error || sessions.error) return null
  const map: Progress = new Map()
  const byActivity = new Map<string, string>()
  for (const act of acts.data || []) {
    const key = `${act.plan_id}:${act.unit_index}`
    byActivity.set(act.id, key)
    const e = map.get(key) || { total: 0, done: 0, started: false }
    e.total += 1
    map.set(key, e)
  }
  const doneActs = new Set<string>()
  for (const s of sessions.data || []) {
    const key = byActivity.get(s.activity_id)
    if (!key) continue
    map.get(key)!.started = true
    if (s.status === 'completed') doneActs.add(s.activity_id)
  }
  for (const id of doneActs) map.get(byActivity.get(id)!)!.done += 1
  return map
}

function buildBlocks(a: Assignment, learners: number, progress: Progress | null): ClassBlock[] {
  const units = a.snapshot?.units || []
  const statuses: (BlockStatus | null)[] = units.map((_, i) => {
    const p = progress?.get(`${a.plan_id}:${i}`)
    if (!p || !p.total) return null
    if (p.done >= p.total) return 'done'
    return p.started ? 'in_progress' : 'not_started'
  })
  let current = statuses.findIndex((s) => s === 'in_progress')
  if (current < 0) current = statuses.findIndex((s) => s === 'not_started')
  return units.map((u, i) => {
    const p = progress?.get(`${a.plan_id}:${i}`)
    const starting = a.overrides.filter((o) => o.start_unit === i).length
    return {
      title: u.title,
      goals: u.goals,
      resources: u.resources.flatMap((r) => {
        const url = safeLink(r.url)
        return url ? [{ title: r.title, url }] : []
      }),
      status: statuses[i],
      done: p?.done ?? 0,
      total: p?.total ?? 0,
      learnerLabel: `${learners} ${learners === 1 ? 'learner' : 'learners'}${starting ? ` · ${starting} starting here` : ''}`,
      isCurrent: i === current,
    }
  })
}

function currentBlock(a: Assignment, progress: Progress | null) {
  const blocks = buildBlocks(a, 0, progress)
  const i = blocks.findIndex((b) => b.isCurrent)
  return i < 0 ? null : { index: i, block: blocks[i] }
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
  const progress = await loadBlockProgress(w.schoolId, selected)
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
          {moduleVisibility.curriculum && c.assignments.some((a) => currentBlock(a, progress)) && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm">
              <p className="text-xs font-semibold uppercase tracking-wide text-emerald-800">Current block</p>
              <ul className="mt-1 space-y-1">
                {c.assignments.map((a) => {
                  const cur = currentBlock(a, progress)
                  if (!cur) return null
                  const verb = cur.block.status === 'not_started' ? 'Up next' : 'In progress'
                  return (
                    <li key={a.plan_id} className="font-medium text-[var(--navy)]">
                      {a.snapshot?.title}: {cur.index + 1}. {cur.block.title}
                      <span className="ml-2 font-normal text-slate-600">
                        {verb}
                        {cur.block.total ? ` · ${cur.block.done} of ${cur.block.total} activities taught` : ''}
                      </span>
                    </li>
                  )
                })}
              </ul>
            </div>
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
              {a.snapshot?.units.length ? (
                <ClassBlockList blocks={buildBlocks(a, selected.student_ids.length, progress)} />
              ) : null}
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
