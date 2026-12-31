// Mastery is scored on a 0–4 rubric. Used by the copilot child report.
export type MasteryLevel = 0 | 1 | 2 | 3 | 4

export type MasteryMilestone = 'Introduced' | 'Practicing' | 'Mastered'

export type MasteryCheckpoint = {
  label: string
  date?: string
  level: MasteryLevel
}

export type MasterySkill = {
  id?: string
  name: string
  level: MasteryLevel
  milestone?: MasteryMilestone
  rationale?: string
  trajectory?: MasteryCheckpoint[]
  artifacts?: Array<{ id?: string; url?: string; caption?: string; kind?: string }>
}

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

export type MasteryObservation = {
  student_id: string
  session_id: string
  completion: string
  understanding: string
  goal_refs: string[] | null
  student_feedback: string | null
}

export function buildMasteryByStudent(
  ids: string[],
  rows: MasteryObservation[],
  sessionInfo: Map<string, { startsAt: string; title: string }>,
  imagesBySession: Map<string, string[]>,
): Record<string, MasterySkill[]> {
  const result: Record<string, MasterySkill[]> = {}
  for (const childId of ids) {
    const childRows = rows.filter((r) => r.student_id === childId)
    // Group every observation by the goal it was recorded against.
    const byGoal = new Map<string, MasteryObservation[]>()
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
