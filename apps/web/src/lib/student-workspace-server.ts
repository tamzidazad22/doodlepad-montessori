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
import { getInMemoryRevision } from '@/lib/student-work-revisions'
import { extractLinkedSessionIds } from '@/lib/assignments-server'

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
    .neq('status', 'cancelled')
    .order('starts_at')
  if (sessionsRes.error) throw sessionsRes.error
  const sessions = (sessionsRes.data || []) as LearningSession[]
  const sessionIds = sessions.map((s) => s.id)
  const [records, work, timeZone, assignmentsRes] = await Promise.all([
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
    sessionIds.length
      ? db
          .from('assignments')
          .select('id, title, session_id, quiz_data')
          .eq('school_id', student.school_id)
          .neq('status', 'draft')
          .neq('status', 'archived')
      : Promise.resolve({ data: [], error: null }),
  ])
  if (records.error || work.error) throw new Error('Learner records could not be loaded.')
  return {
    timeZone,
    sessions: sessions.map(safeStudentSession),
    records: ((records.data || []) as LearningRecord[]).map(studentRecord),
    assignments: ((assignmentsRes.data || []) as any[])
      .map((a) => ({
        id: a.id as string,
        title: a.title as string,
        session_id: a.session_id as string,
        session_ids: extractLinkedSessionIds(a.quiz_data, a.session_id),
      }))
      .filter(
        (a) =>
          (a.session_id && sessionIds.includes(a.session_id)) ||
          (Array.isArray(a.session_ids) && a.session_ids.some((sid: string) => sessionIds.includes(sid))),
      ),
    work: ((work.data || []) as LearningWork[]).map((w) => {
      const fallback = getInMemoryRevision(w.session_id, w.student_id)
      return {
        ...w,
        status: w.status ?? fallback?.status ?? 'submitted',
        revision_note: w.revision_note ?? fallback?.revision_note ?? null,
        revision_requested_at: w.revision_requested_at ?? fallback?.revision_requested_at ?? null,
        revision_history: w.revision_history ?? fallback?.revision_history ?? [],
        self_reflection: w.self_reflection ?? fallback?.self_reflection ?? {},
      }
    }),
  }
}
