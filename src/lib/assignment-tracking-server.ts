import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createAdminClient } from '@/lib/supabase/admin'
import {
  classAssignmentStats,
  studentAssignmentStats,
  type AssignmentStats,
  type DateRange,
  type TrackedSession,
  type TrackedWork,
} from '@/lib/assignment-tracking'

const SESSION_LIMIT = 1000
const WORK_CHUNK = 100

type SessionRow = TrackedSession & { id: string }

async function loadSessions(
  db: SupabaseClient,
  schoolId: string,
  scope: { studentId: string } | { classId: string },
  range?: DateRange,
): Promise<SessionRow[]> {
  let q = db
    .from('learning_sessions')
    .select('id,status,ends_at,student_ids')
    .eq('school_id', schoolId)
    .neq('status', 'cancelled')
  q = 'studentId' in scope ? q.contains('student_ids', [scope.studentId]) : q.eq('class_id', scope.classId)
  if (range?.from) q = q.gte('ends_at', range.from)
  if (range?.to) q = q.lte('ends_at', range.to)
  const { data, error } = await q.order('ends_at', { ascending: false }).limit(SESSION_LIMIT)
  if (error) throw new Error('Assignments could not be loaded.')
  return (data ?? []) as SessionRow[]
}

async function loadWork(
  db: SupabaseClient,
  schoolId: string,
  sessionIds: string[],
  studentIds: string[],
): Promise<TrackedWork[]> {
  if (!sessionIds.length || !studentIds.length) return []
  const chunks: string[][] = []
  for (let i = 0; i < sessionIds.length; i += WORK_CHUNK) chunks.push(sessionIds.slice(i, i + WORK_CHUNK))
  const results = await Promise.all(
    chunks.map((ids) =>
      db
        .from('learning_work')
        .select('session_id,student_id,submitted_at,revision_history')
        .eq('school_id', schoolId)
        .in('session_id', ids)
        .in('student_id', studentIds)
        .limit(5000),
    ),
  )
  const rows: TrackedWork[] = []
  for (const r of results) {
    if (r.error) throw new Error('Assignments could not be loaded.')
    rows.push(...((r.data ?? []) as TrackedWork[]))
  }
  return rows
}

/** Submitted vs on-time counts for one learner, or null when the learner is not in this school. */
export async function loadStudentAssignmentStats(
  schoolId: string,
  studentId: string,
  range?: DateRange,
  db: SupabaseClient = createAdminClient(),
): Promise<AssignmentStats | null> {
  const { data: student, error } = await db
    .from('students')
    .select('id')
    .eq('id', studentId)
    .eq('school_id', schoolId)
    .maybeSingle()
  if (error) throw new Error('Assignments could not be loaded.')
  if (!student) return null
  const sessions = await loadSessions(db, schoolId, { studentId }, range)
  const work = await loadWork(db, schoolId, sessions.map((s) => s.id), [studentId])
  return studentAssignmentStats(sessions, work, studentId, Date.now(), range)
}

/** Per-learner counts for a class roster, or null when the class is not in this school. */
export async function loadClassAssignmentStats(
  schoolId: string,
  classId: string,
  range?: DateRange,
  db: SupabaseClient = createAdminClient(),
): Promise<Record<string, AssignmentStats> | null> {
  const { data: cls, error } = await db
    .from('school_classes')
    .select('id,student_ids')
    .eq('id', classId)
    .eq('school_id', schoolId)
    .maybeSingle()
  if (error) throw new Error('Assignments could not be loaded.')
  if (!cls) return null
  const roster = ((cls.student_ids as string[] | null) ?? []).filter(Boolean)
  const sessions = await loadSessions(db, schoolId, { classId }, range)
  const work = await loadWork(db, schoolId, sessions.map((s) => s.id), roster)
  return classAssignmentStats(sessions, work, roster, Date.now(), range)
}
