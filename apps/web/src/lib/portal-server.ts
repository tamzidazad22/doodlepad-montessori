import 'server-only'
import type { User } from '@supabase/supabase-js'
import { createAdminClient } from '@/lib/supabase/admin'
import { getUserRole } from '@/lib/auth/roles'
import { getSchoolIdForTeachingUser } from '@/lib/staff'
import { getStudentProfile } from '@/lib/student-portal'
import type { SchoolClass } from '@/lib/classes'
import {
  teacherLearnerIds,
  studentClassView,
  type WeeklyThemeLike,
  type GradebookSkillLike,
  type GradebookScoreLike,
} from '@/lib/portal-model'

export async function getTeacherWorkspace(user: User | null) {
  if (!user || getUserRole(user) !== 'teacher_guide') throw new Error('Teacher account required.')
  const schoolId = await getSchoolIdForTeachingUser(user, 'teacher_guide')
  if (!schoolId) return { schoolId: null, classes: [] as SchoolClass[], studentIds: [] as string[] }
  const db = createAdminClient()
  const { data: staff, error: staffError } = await db
    .from('staff_members')
    .select('id')
    .eq('school_id', schoolId)
    .eq('user_id', user.id)
    .neq('status', 'inactive')
    .eq('role', 'teacher_guide')
    .maybeSingle()
  if (staffError) throw new Error('We could not load your staff record. Try again.')
  if (!staff) return { schoolId, classes: [] as SchoolClass[], studentIds: [] as string[] }
  const { data, error } = await db
    .from('school_classes')
    .select(
      'id,name,grouping,grade_notes,archived,student_ids,guide_ids,assignments,version,updated_at',
    )
    .eq('school_id', schoolId)
    .eq('archived', false)
    .contains('guide_ids', [staff.id])
    .order('name')
  if (error) throw new Error('We could not load your classes. Try again.')
  const classes = (data || []) as SchoolClass[]
  return { schoolId, classes, studentIds: teacherLearnerIds(classes) }
}

export async function getTeachingLearnerIds(user: User | null): Promise<string[] | null> {
  if (!user) return []
  if (getUserRole(user) === 'operator') return null
  if (getUserRole(user) !== 'teacher_guide') return []
  return (await getTeacherWorkspace(user)).studentIds
}

export async function getStudentClassWorkspace(user: User | null) {
  if (!user || getUserRole(user) !== 'student') throw new Error('Student account required.')
  const student = await getStudentProfile(user.id)
  if (!student) return { student: null, classes: [] }
  const db = createAdminClient()
  const { data, error } = await db
    .from('school_classes')
    .select('id,name,archived,student_ids,assignments')
    .eq('school_id', student.school_id)
    .eq('archived', false)
    .contains('student_ids', [student.id])
    .order('name')
  if (error) throw new Error('We could not load your subjects. Try again.')

  // Query optional weekly_themes, gradebook_skills, and gradebook_scores with graceful fallback
  let themes: WeeklyThemeLike[] = []
  try {
    const { data: themeData, error: themeError } = await db
      .from('weekly_themes')
      .select('id,school_id,class_id,week_start,question,summary,subject_focus')
      .eq('school_id', student.school_id)
      .order('week_start', { ascending: false })
      .limit(20)
    if (!themeError && Array.isArray(themeData)) {
      themes = themeData as WeeklyThemeLike[]
    }
  } catch {
    themes = []
  }

  let skills: GradebookSkillLike[] = []
  try {
    const { data: skillData, error: skillError } = await db
      .from('gradebook_skills')
      .select('id,school_id,class_id,subject,name,description,source_goal,archived,sort_order')
      .eq('school_id', student.school_id)
      .eq('archived', false)
      .limit(500)
    if (!skillError && Array.isArray(skillData)) {
      skills = skillData as GradebookSkillLike[]
    }
  } catch {
    skills = []
  }

  let scores: GradebookScoreLike[] = []
  try {
    const { data: scoreData, error: scoreError } = await db
      .from('gradebook_scores')
      .select('id,school_id,student_id,skill_id,class_id,level,attempt,assessed_on')
      .eq('school_id', student.school_id)
      .eq('student_id', student.id)
      .limit(1000)
    if (!scoreError && Array.isArray(scoreData)) {
      scores = scoreData as GradebookScoreLike[]
    }
  } catch {
    scores = []
  }

  return {
    student,
    classes: ((data || []) as SchoolClass[]).flatMap((c) => {
      const view = studentClassView(c, student.id, { themes, skills, scores })
      return view ? [view] : []
    }),
  }
}
