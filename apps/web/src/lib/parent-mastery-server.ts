import 'server-only'
import type { ParentBase } from '@/lib/parent-portal-server'
import type { MasterySkill } from '@/components/mastery/MasteryRubricView'
import { buildMasteryByStudent, type MasteryObservation } from '@/lib/mastery-progress'
import { buildPortfolioItems, type PortfolioItem } from '@/lib/student-portfolio'
import { getInMemoryRevision } from '@/lib/student-work-revisions'

const isImage = (title?: string) =>
  /\.(png|jpe?g|webp|gif|svg)$/i.test(title || '') ||
  /screenshot|photo|drawing/i.test(title || '')

/**
 * Builds the 0–4 mastery skills for each of the family's children from their observed learning
 * records. Each goal the teacher marked becomes a skill, its re-assessments become a date-stamped
 * growth trajectory, and any work photos the child submitted are surfaced as captioned evidence.
 * Everything is scoped to this family's own children, so no other family's records are read.
 */
export async function loadMasteryForChildren(
  base: ParentBase,
): Promise<Record<string, MasterySkill[]>> {
  const ids = base.children.map((c) => c.id)
  if (!ids.length) return {}

  const { data: records, error } = await base.admin
    .from('learning_records')
    .select('student_id,session_id,completion,understanding,goal_refs,student_feedback')
    .in('student_id', ids)
    .limit(3000)
  if (error || !records?.length) return {}
  const rows = records as MasteryObservation[]

  const sessionIds = [...new Set(rows.map((r) => r.session_id))]
  const { data: sessions } = sessionIds.length
    ? await base.admin
        .from('learning_sessions')
        .select('id,starts_at,activity_snapshot')
        .in('id', sessionIds)
    : { data: [] }
  const sessionInfo = new Map(
    (sessions || []).map((s) => [
      s.id as string,
      {
        startsAt: s.starts_at as string,
        title:
          ((s.activity_snapshot as { title?: string } | null)?.title as string) || 'Activity',
      },
    ]),
  )

  // Work photos/screenshots, so each skill can show evidence tiles (captions only — families
  // cannot download raw learning files, so we never point at a URL that would 403 for them).
  const { data: work } = await base.admin
    .from('learning_work')
    .select('student_id,session_id,resources')
    .in('student_id', ids)
    .limit(2000)
  const imagesBySession = new Map<string, string[]>()
  for (const w of work || []) {
    const captions = ((w.resources as { title?: string }[]) || [])
      .filter((r) => isImage(r.title))
      .map((r) => r.title || 'Work sample')
    if (captions.length) {
      const key = `${w.student_id}:${w.session_id}`
      imagesBySession.set(key, [...(imagesBySession.get(key) || []), ...captions])
    }
  }

  return buildMasteryByStudent(ids, rows, sessionInfo, imagesBySession)
}

/**
 * Loads the complete showcase portfolio (completed works, reflections, feedback, and artifacts)
 * for each child of the family.
 */
export async function loadPortfolioForChildren(
  base: ParentBase,
): Promise<Record<string, PortfolioItem[]>> {
  const ids = base.children.map((c) => c.id)
  if (!ids.length) return {}

  const [recordsRes, workRes] = await Promise.all([
    base.admin
      .from('learning_records')
      .select('*')
      .in('student_id', ids)
      .limit(3000),
    base.admin
      .from('learning_work')
      .select('*')
      .in('student_id', ids)
      .limit(3000),
  ])

  const records = (recordsRes.data || []) as Array<{
    student_id: string
    session_id: string
    completion?: string
    understanding?: string
    goal_refs?: string[]
    student_feedback?: string
    family_update?: string
  }>
  const work = (workRes.data || []) as Array<{
    id?: string
    student_id: string
    session_id: string
    response?: string
    resources?: any[]
    submitted_at?: string
    self_reflection?: any
    is_showcase_highlight?: boolean
  }>

  const sessionIds = [
    ...new Set([...records.map((r) => r.session_id), ...work.map((w) => w.session_id)]),
  ]

  const { data: sessions } = sessionIds.length
    ? await base.admin
        .from('learning_sessions')
        .select('id,starts_at,ends_at,status,activity_snapshot')
        .in('id', sessionIds)
    : { data: [] }

  const sessionList = (sessions || []).map((s) => ({
    id: s.id as string,
    starts_at: s.starts_at as string,
    ends_at: s.ends_at as string,
    status: s.status as string,
    activity_snapshot: s.activity_snapshot as any,
  }))

  const result: Record<string, PortfolioItem[]> = {}
  for (const childId of ids) {
    const childRecords = records.filter((r) => r.student_id === childId)
    const childWork = work
      .filter((w) => w.student_id === childId)
      .map((w) => {
        const fallback = getInMemoryRevision(w.session_id, w.student_id)
        return {
          ...w,
          self_reflection: w.self_reflection ?? fallback?.self_reflection ?? {},
        }
      })

    result[childId] = buildPortfolioItems({
      sessions: sessionList,
      records: childRecords,
      work: childWork,
    })
  }

  return result
}
