import 'server-only'
import type { ParentBase } from '@/lib/parent-portal-server'
import { gradebookEnabled } from '@/lib/gradebook'
import { loadStudentAssignmentStats } from '@/lib/assignment-tracking-server'
import {
  buildParentGradebook,
  shouldUseRealGradebook,
  type ParentAssignmentSummary,
  type ParentGradebook,
  type ParentScoreRow,
  type ParentSkillRow,
  visibleParentScores,
} from '@/lib/parent-gradebook'

const SCORE_LIMIT = 3000

/**
 * Real teacher-entered 0-4 scores for the family's own children (GB-5). Returns an entry only for
 * children who should see the real view; every other child falls back to the derived mastery.
 *
 * Scope: children come from ParentBase (linked, admitted). Every query filters by school_id and
 * the children's ids. Only the parent-facing columns are selected, never private teacher notes.
 */
export async function loadGradebookForChildren(base: ParentBase): Promise<Record<string, ParentGradebook>> {
  const out: Record<string, ParentGradebook> = {}
  if (!base.children.length || !gradebookEnabled(base.moduleVisibility)) return out

  const schools = new Map<string, string[]>()
  for (const child of base.children) schools.set(child.school_id, [...(schools.get(child.school_id) ?? []), child.id])

  for (const [schoolId, studentIds] of schools) {
    const { data: scoreData, error } = await base.admin
      .from('gradebook_scores')
      .select('student_id,skill_id,level,attempt,assessed_on,note,evidence')
      .eq('school_id', schoolId)
      .in('student_id', studentIds)
      .limit(SCORE_LIMIT)
    if (error || !scoreData?.length) continue
    const scores = scoreData as ParentScoreRow[]

    const skillIds = [...new Set(scores.map((s) => s.skill_id))]
    const { data: skillData, error: skillError } = await base.admin
      .from('gradebook_skills')
      .select('id,name,subject,sort_order,archived')
      .eq('school_id', schoolId)
      .in('id', skillIds)
      .limit(1000)
    if (skillError || !skillData?.length) continue
    const skills = skillData as ParentSkillRow[]

    const now = Date.now()
    for (const studentId of studentIds) {
      // Only scores on non-archived skills count: a child with only archived-skill scores falls back.
      const mine = visibleParentScores(skills, scores.filter((s) => s.student_id === studentId))
      if (!shouldUseRealGradebook(base.moduleVisibility, mine.length)) continue
      let assignments: ParentAssignmentSummary | null = null
      try {
        const stats = await loadStudentAssignmentStats(schoolId, studentId)
        if (stats)
          assignments = {
            assigned: stats.assigned,
            submitted: stats.submitted,
            onTime: stats.onTime,
            late: stats.late,
            missing: stats.missing,
          }
      } catch {
        assignments = null // the summary is optional; scores still show
      }
      out[studentId] = buildParentGradebook({ studentId, skills, scores: mine, assignments, now })
    }
  }
  return out
}
