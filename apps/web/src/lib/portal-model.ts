import type { SchoolClass } from './classes'
import { milestoneForLevel } from './gradebook'

export function teacherLearnerIds(classes: Pick<SchoolClass, 'student_ids' | 'archived'>[]) {
  return [...new Set(classes.filter((c) => !c.archived).flatMap((c) => c.student_ids))]
}

export type LearningResource = { title: string; url?: string; file_id?: string; kind?: string; type?: string }

export type StudentSkillStatus = 'Mastered' | 'Practicing' | 'Introduced' | 'In progress' | 'Goal'

export type StudentSkillView = {
  id: string
  name: string
  description?: string
  status?: StudentSkillStatus | null
  level?: number | null
}

export type StudentSubjectView = {
  id: string
  title: string
  approach: string
  goals: string[]
  units: Array<{ title: string; resources: LearningResource[] }>
  startUnit: number | null
  pace: string
  currentTheme?: { question: string; summary?: string; weekStart?: string } | null
  skills?: StudentSkillView[]
}

export type WeeklyThemeLike = {
  id?: string
  school_id?: string
  class_id?: string | null
  week_start?: string
  question: string
  summary?: string
  subject_focus?: Array<{
    subject: string
    focus?: string
    skills?: string[]
  }> | null
}

export type GradebookSkillLike = {
  id: string
  school_id?: string
  class_id?: string | null
  subject: string
  name: string
  description?: string
  source_goal?: string | null
  archived?: boolean
  sort_order?: number
}

export type GradebookScoreLike = {
  student_id: string
  skill_id: string
  level: number
  attempt?: number
  assessed_on?: string
}

export type ThematicPortalData = {
  themes?: WeeklyThemeLike[] | null
  skills?: GradebookSkillLike[] | null
  scores?: GradebookScoreLike[] | null
}

export function studentClassViewWithThematic(
  c: SchoolClass,
  studentId: string,
  data?: ThematicPortalData | null,
): StudentClassView | null {
  if (c.archived || !c.student_ids.includes(studentId)) return null

  // 1. Traditional curriculum assignments
  const subjects: StudentSubjectView[] = (c.assignments || []).flatMap((a) => {
    if (!a.snapshot) return []
    const own = a.overrides.find((o) => o.student_id === studentId)
    return [
      {
        id: a.plan_id,
        title: a.snapshot.title,
        approach: a.approach,
        goals: [...(a.snapshot.goals || [])],
        units: (a.snapshot.units || []).map((u) => ({
          title: u.title,
          resources: (u.resources || []).map((r) => ({ title: r.title, url: r.url })),
        })),
        startUnit: own?.start_unit ?? null,
        pace: own?.pace || '',
        currentTheme: null,
        skills: [],
      },
    ]
  })

  // If no thematic/gradebook data provided, return existing curriculum subjects
  if (!data || (!data.themes?.length && !data.skills?.length)) {
    return {
      id: c.id,
      name: c.name,
      subjects,
    }
  }

  // Filter themes applicable to this class (school-wide or class-specific)
  const classThemes = (data.themes || [])
    .filter((t) => !t.class_id || t.class_id === c.id)
    .sort((a, b) => (b.week_start || '').localeCompare(a.week_start || ''))

  // Filter skills applicable to this class (school-wide or class-specific, unarchived)
  const classSkills = (data.skills || []).filter(
    (s) => !s.archived && (!s.class_id || s.class_id === c.id),
  )

  // Map student's latest score per skill (highest attempt wins)
  const scoresBySkill = new Map<string, GradebookScoreLike>()
  for (const sc of data.scores || []) {
    if (sc.student_id !== studentId) continue
    const prev = scoresBySkill.get(sc.skill_id)
    if (!prev || (sc.attempt ?? 0) >= (prev.attempt ?? 0)) {
      scoresBySkill.set(sc.skill_id, sc)
    }
  }

  const addGoal = (goalsList: string[], text?: string | null) => {
    if (!text) return
    const trimmed = text.trim()
    if (!trimmed) return
    if (!goalsList.some((g) => g.trim().toLowerCase() === trimmed.toLowerCase())) {
      goalsList.push(trimmed)
    }
  }

  const addSkill = (
    skillsList: StudentSkillView[],
    skill: StudentSkillView,
  ) => {
    const trimmedName = skill.name.trim()
    if (!trimmedName) return
    const existing = skillsList.find(
      (s) => s.id === skill.id || s.name.trim().toLowerCase() === trimmedName.toLowerCase(),
    )
    if (existing) {
      if ((!existing.status || existing.status === 'Goal') && skill.status && skill.status !== 'Goal') {
        existing.status = skill.status
        existing.level = skill.level
      }
      if (!existing.description && skill.description) {
        existing.description = skill.description
      }
      return
    }
    skillsList.push({
      id: skill.id,
      name: trimmedName,
      description: skill.description || '',
      status: skill.status ?? 'Goal',
      level: skill.level ?? null,
    })
  }

  // Find all unique subjects from themes and skills
  const subjectNamesMap = new Map<string, string>() // lower -> display

  for (const t of classThemes) {
    for (const sf of t.subject_focus || []) {
      const name = sf.subject?.trim()
      if (name && !subjectNamesMap.has(name.toLowerCase())) {
        subjectNamesMap.set(name.toLowerCase(), name)
      }
    }
  }

  for (const s of classSkills) {
    const name = s.subject?.trim() || 'General'
    if (name && !subjectNamesMap.has(name.toLowerCase())) {
      subjectNamesMap.set(name.toLowerCase(), name)
    }
  }

  // For each unique subject, assemble theme focus, goals, skills
  for (const [lowerSubject, displayName] of subjectNamesMap.entries()) {
    // Check if there is an existing curriculum subject
    let target = subjects.find(
      (s) => s.title.trim().toLowerCase() === lowerSubject,
    )

    // Find the latest theme that covers this subject
    const matchingTheme = classThemes.find((t) =>
      (t.subject_focus || []).some(
        (sf) => sf.subject?.trim().toLowerCase() === lowerSubject,
      ),
    )

    // Match subject_focus across all themes
    const matchingFocuses = classThemes.flatMap((t) =>
      (t.subject_focus || []).filter(
        (sf) => sf.subject?.trim().toLowerCase() === lowerSubject,
      ),
    )

    // Match gradebook skills for this subject
    const matchingSkills = classSkills.filter(
      (s) => (s.subject?.trim() || 'General').toLowerCase() === lowerSubject,
    )

    if (!target) {
      target = {
        id: `thematic-${encodeURIComponent(lowerSubject.replace(/\s+/g, '-'))}`,
        title: displayName,
        approach: matchingTheme ? 'thematic' : 'competency',
        goals: [],
        units: [],
        startUnit: null,
        pace: '',
        currentTheme: null,
        skills: [],
      }
      subjects.push(target)
    }

    // Set currentTheme if not already set
    if (!target.currentTheme && matchingTheme) {
      const primaryFocus = (matchingTheme.subject_focus || []).find(
        (sf) => sf.subject?.trim().toLowerCase() === lowerSubject,
      )
      target.currentTheme = {
        question: matchingTheme.question,
        summary: matchingTheme.summary || primaryFocus?.focus || undefined,
        weekStart: matchingTheme.week_start,
      }
    }

    // Merge goals from theme focus
    for (const mf of matchingFocuses) {
      addGoal(target.goals, mf.focus)
    }

    // Merge goals from skill source_goal
    for (const sk of matchingSkills) {
      addGoal(target.goals, sk.source_goal)
    }

    if (!target.skills) {
      target.skills = []
    }

    // Add skills from gradebook_skills
    for (const sk of matchingSkills) {
      const score = scoresBySkill.get(sk.id)
      let status: StudentSkillStatus = 'Goal'
      let level: number | null = null
      if (score !== undefined && score.level !== null && score.level !== undefined) {
        level = score.level
        status = milestoneForLevel(score.level) as StudentSkillStatus
      }
      addSkill(target.skills, {
        id: sk.id,
        name: sk.name,
        description: sk.description,
        status,
        level,
      })
    }

    // Add any skills declared in weekly theme subject_focus.skills that weren't in gradebook_skills
    for (const mf of matchingFocuses) {
      for (const rawSkill of mf.skills || []) {
        if (!rawSkill?.trim()) continue
        addSkill(target.skills, {
          id: `theme-skill-${encodeURIComponent(rawSkill.trim().toLowerCase())}`,
          name: rawSkill.trim(),
          description: '',
          status: 'Goal',
          level: null,
        })
      }
    }
  }

  return {
    id: c.id,
    name: c.name,
    subjects,
  }
}

export function studentClassView(
  c: SchoolClass,
  studentId: string,
  data?: ThematicPortalData | null,
): StudentClassView | null {
  return studentClassViewWithThematic(c, studentId, data)
}

export type StudentClassView = {
  id: string
  name: string
  subjects: StudentSubjectView[]
}
