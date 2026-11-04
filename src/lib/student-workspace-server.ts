import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import {
  safeStudentSession,
  studentRecord,
  type LearningRecord,
  type LearningSession,
  type LearningWork,
} from '@/lib/learning-workflow'
import { getSchoolTimeZone } from '@/lib/school-week'

/** A student's own sessions, teacher records and submitted work. Only this student's rows are read. */
export async function loadStudentWorkspace(
  db: SupabaseClient,
  student: { id: string; school_id: string },
) {
  const sessionsRes = await db
    .from('learning_sessions')
    .select('*')
    .eq('school_id', student.school_id)
    .contains('student_ids', [student.id])
    .order('starts_at')
  if (sessionsRes.error) throw sessionsRes.error
  const sessions = (sessionsRes.data || []) as LearningSession[]
  const sessionIds = sessions.map((s) => s.id)
  const [records, work, timeZone] = await Promise.all([
    db
      .from('learning_records')
      .select('*')
      .eq('school_id', student.school_id)
      .in('session_id', sessionIds)
      .eq('student_id', student.id),
    db
      .from('learning_work')
      .select('*')
      .eq('school_id', student.school_id)
      .in('session_id', sessionIds)
      .eq('student_id', student.id),
    getSchoolTimeZone(db, student.school_id),
  ])
  if (records.error || work.error) throw new Error('Learner records could not be loaded.')
  return {
    timeZone,
    sessions: sessions.map(safeStudentSession),
    records: ((records.data || []) as LearningRecord[]).map(studentRecord),
    work: (work.data || []) as LearningWork[],
  }
}
