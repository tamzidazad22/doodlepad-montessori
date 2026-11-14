import 'server-only'
import type { ParentBase } from '@/lib/parent-portal-server'
import type {
  MasteryLevel,
  MasteryMilestone,
  MasterySkill,
} from '@/components/mastery/MasteryRubricView'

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
