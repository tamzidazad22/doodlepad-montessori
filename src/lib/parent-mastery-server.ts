import 'server-only'
import type { ParentBase } from '@/lib/parent-portal-server'
import type {
  MasteryLevel,
  MasteryMilestone,
  MasterySkill,
} from '@/components/mastery/MasteryRubricView'
import { buildPortfolioItems, type PortfolioItem } from '@/lib/student-portfolio'
import { getInMemoryRevision } from '@/lib/student-work-revisions'

// Doodlepad records "understanding" on a four-word scale. The parent mastery portal maps that,
// plus whether the activity was completed, onto the 0–4 rubric families see. There is no separate
// mastery column in the schema, so this derivation is the single source for the parent view.
function toLevel(understanding: string, completion: string): MasteryLevel {
  switch (understanding) {
    case 'secure':
      return completion === 'completed' ? 4 : 3
    case 'developing':
      return 2
    case 'emerging':
      return 1
    default:
      return 0
  }
}

function toMilestone(level: MasteryLevel): MasteryMilestone {
  if (level >= 4) return 'Mastered'
  if (level >= 2) return 'Practicing'
  return 'Introduced'
}

type RecordRow = {
  student_id: string
  session_id: string
  completion: string
  understanding: string
  goal_refs: string[] | null
  student_feedback: string | null
}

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
  const rows = records as RecordRow[]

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

  const result: Record<string, MasterySkill[]> = {}
  for (const childId of ids) {
    const childRows = rows.filter((r) => r.student_id === childId)
    // Group every observation by the goal it was recorded against.
    const byGoal = new Map<string, RecordRow[]>()
    for (const r of childRows) {
      const goals = (r.goal_refs || []).filter(Boolean)
      const keys = goals.length ? goals : [sessionInfo.get(r.session_id)?.title || 'General progress']
      for (const g of keys) byGoal.set(g, [...(byGoal.get(g) || []), r])
    }

    const skills: MasterySkill[] = []
    for (const [goal, goalRows] of byGoal) {
      const ordered = [...goalRows].sort(
        (a, b) =>
          Date.parse(sessionInfo.get(a.session_id)?.startsAt || '') -
          Date.parse(sessionInfo.get(b.session_id)?.startsAt || ''),
      )
      const checkpoints = ordered.map((r, i) => ({
        label: i === 0 ? 'Initial' : i === ordered.length - 1 ? 'Re-assessed' : `Attempt ${i + 1}`,
        date: sessionInfo.get(r.session_id)?.startsAt,
        level: toLevel(r.understanding, r.completion),
      }))
      const latest = ordered[ordered.length - 1]
      const level = toLevel(latest.understanding, latest.completion)
      const rationale = [...ordered].reverse().find((r) => r.student_feedback?.trim())
        ?.student_feedback?.trim()
      const captions = [
        ...new Set(
          ordered.flatMap((r) => imagesBySession.get(`${childId}:${r.session_id}`) || []),
        ),
      ].slice(0, 6)

      skills.push({
        name: goal,
        level,
        milestone: toMilestone(level),
        rationale: rationale || undefined,
        trajectory: checkpoints.length > 1 ? checkpoints : undefined,
        artifacts: captions.length
          ? captions.map((caption) => ({
              caption,
              kind: /screenshot/i.test(caption) ? 'screenshot' : 'photo',
            }))
          : undefined,
      })
    }

    // Most-advanced skills first, then alphabetical, capped so the report stays one glance.
    skills.sort((a, b) => b.level - a.level || a.name.localeCompare(b.name))
    if (skills.length) result[childId] = skills.slice(0, 40)
  }

  return result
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
