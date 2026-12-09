import 'server-only'
import type { User } from '@supabase/supabase-js'
import { createAdminClient } from '@/lib/supabase/admin'
import { getTeacherWorkspace } from '@/lib/portal-server'
import { getSchoolTimeZone } from '@/lib/school-week'
import {
  summarizeLearner,
  type LearnerProgress,
  type ProgressRecord,
  type ProgressSession,
} from '@/lib/learner-progress'

export type ClassProgress = {
  id: string
  name: string
  learners: Array<{ id: string; name: string; progress: LearnerProgress }>
}

const SESSION_LIMIT = 500

/**
 * Progress for each class a teacher teaches: one row per learner, from the sessions and records of
 * those classes only. Learners with a missing record simply show as not marked.
 */
export async function loadClassProgress(user: User | null) {
  const workspace = await getTeacherWorkspace(user)
  if (!workspace.schoolId || !workspace.classes.length)
    return { classes: [] as ClassProgress[], timeZone: 'UTC', failed: false }
  const schoolId = workspace.schoolId
  const admin = createAdminClient()
  const classIds = workspace.classes.map((c) => c.id)
  const studentIds = workspace.studentIds

  const [timeZone, sessionsRes, studentsRes] = await Promise.all([
    getSchoolTimeZone(admin, schoolId),
    admin
      .from('learning_sessions')
      .select('id,class_id,student_ids,starts_at')
      .eq('school_id', schoolId)
      .in('class_id', classIds)
      .neq('status', 'cancelled')
      .order('starts_at', { ascending: false })
      .limit(SESSION_LIMIT),
    admin
      .from('students')
      .select('id,first_name,last_name')
      .eq('school_id', schoolId)
      .eq('status', 'active')
      .in('id', studentIds),
  ])
  const sessions = (sessionsRes.data ?? []) as Array<ProgressSession & { class_id: string }>
  const { data: recordRows, error: recordError } = sessions.length
    ? await admin
        .from('learning_records')
        .select('session_id,student_id,attendance,completion,understanding')
        .eq('school_id', schoolId)
        .in('session_id', sessions.map((s) => s.id))
    : { data: [], error: null }
  const records = (recordRows ?? []) as ProgressRecord[]
  const names = new Map(
    (studentsRes.data ?? []).map((s) => [s.id as string, `${s.first_name} ${s.last_name}`.trim()]),
  )

  const classes: ClassProgress[] = workspace.classes.map((c) => {
    const classSessions = sessions.filter((s) => s.class_id === c.id)
    const sessionIds = new Set(classSessions.map((s) => s.id))
    const classRecords = records.filter((r) => sessionIds.has(r.session_id))
    return {
      id: c.id,
      name: c.name,
      learners: c.student_ids
        .filter((id) => names.has(id))
        .map((id) => ({
          id,
          name: names.get(id) as string,
          progress: summarizeLearner(id, classSessions, classRecords),
        }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    }
  })
  return {
    classes,
    timeZone,
    failed: Boolean(sessionsRes.error || studentsRes.error || recordError),
  }
}
