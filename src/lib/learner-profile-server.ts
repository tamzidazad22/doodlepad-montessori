import 'server-only'
import type { User } from '@supabase/supabase-js'
import { createAdminClient } from '@/lib/supabase/admin'
import { getTeacherWorkspace } from '@/lib/portal-server'
import { getSchoolTimeZone } from '@/lib/school-week'
import { ageFromBirthDate, attendanceSummary } from '@/lib/learner-profile'
import { todayIn } from '@/lib/week-calendar'
import type { LearnerOverride } from '@/lib/classes'

export type LearnerProfile = {
  id: string
  name: string
  firstName: string
  gradeLevel: string | null
  age: number | null
  timeZone: string
  classes: Array<{
    id: string
    name: string
    plans: Array<{ title: string; approach: string; override: LearnerOverride | null; unitTitle: string | null }>
  }>
  family: { name: string; email: string } | null
  attendance: ReturnType<typeof attendanceSummary>
  sessions: Array<{
    id: string
    title: string
    className: string
    startsAt: string
    attendance: string
    completion: string
    understanding: string
    privateNote: string
    /** What the teacher wrote for the student to read. */
    studentFeedback: string
    /** The update the teacher published to the family, or null if none has been shared. */
    sharedWithFamily: { title: string; body: string; publishedAt: string } | null
  }>
}

const SESSION_LIMIT = 15

/**
 * What a teacher sees about one learner: only learners in a class they teach, and only a family
 * name and email. Phone numbers and the school's general notes are never read. Returns null when
 * the learner is not one of this teacher's.
 */
export async function loadLearnerProfile(user: User | null, studentId: string): Promise<LearnerProfile | null> {
  const workspace = await getTeacherWorkspace(user)
  if (!workspace.schoolId || !workspace.studentIds.includes(studentId)) return null
  const schoolId = workspace.schoolId
  const admin = createAdminClient()

  const { data: student } = await admin
    .from('students')
    .select('id,first_name,last_name,grade_level,date_of_birth,family_id,parent_name,parent_email')
    .eq('id', studentId)
    .eq('school_id', schoolId)
    .eq('status', 'active')
    .maybeSingle()
  if (!student) return null

  const classes = workspace.classes.filter((c) => c.student_ids.includes(studentId))
  const classIds = classes.map((c) => c.id)
  const [timeZone, familyRes, sessionsRes] = await Promise.all([
    getSchoolTimeZone(admin, schoolId),
    student.family_id
      ? admin
          .from('families')
          .select('name,email')
          .eq('id', student.family_id)
          .eq('school_id', schoolId)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    admin
      .from('learning_sessions')
      .select('id,class_id,activity_snapshot,starts_at,status')
      .eq('school_id', schoolId)
      .in('class_id', classIds)
      .contains('student_ids', [studentId])
      .neq('status', 'cancelled')
      .order('starts_at', { ascending: false })
      .limit(200),
  ])
  const sessions = sessionsRes.data ?? []
  const sessionIds = sessions.map((s) => s.id as string)
  const [{ data: records }, { data: updates }] = sessions.length
    ? await Promise.all([
        admin
          .from('learning_records')
          .select('session_id,attendance,completion,understanding,private_note,student_feedback')
          .eq('school_id', schoolId)
          .eq('student_id', studentId)
          .in('session_id', sessionIds),
        admin
          .from('family_learning_updates')
          .select('session_id,title,body,published_at')
          .eq('school_id', schoolId)
          .eq('student_id', studentId)
          .in('session_id', sessionIds),
      ])
    : [{ data: [] }, { data: [] }]
  const recordOf = new Map((records ?? []).map((r) => [r.session_id as string, r]))
  const updateOf = new Map((updates ?? []).map((u) => [u.session_id as string, u]))
  const className = new Map(classes.map((c) => [c.id, c.name]))

  const family = familyRes.data
    ? { name: String(familyRes.data.name), email: String(familyRes.data.email) }
    : student.parent_email
      ? { name: String(student.parent_name || 'Parent or guardian'), email: String(student.parent_email) }
      : null

  return {
    id: student.id as string,
    name: `${student.first_name} ${student.last_name}`.trim(),
    firstName: String(student.first_name),
    gradeLevel: (student.grade_level as string | null) ?? null,
    age: ageFromBirthDate(student.date_of_birth as string | null, todayIn(timeZone)),
    timeZone,
    classes: classes.map((c) => ({
      id: c.id,
      name: c.name,
      plans: c.assignments.map((a) => {
        const override = a.overrides.find((o) => o.student_id === studentId) ?? null
        return {
          title: a.snapshot?.title ?? 'Subject',
          approach: a.approach,
          override,
          unitTitle:
            override && override.start_unit !== null ? (a.snapshot?.units[override.start_unit]?.title ?? null) : null,
        }
      }),
    })),
    family,
    attendance: attendanceSummary(
      (records ?? []).map((r) => ({ attendance: r.attendance as 'unknown' | 'present' | 'absent' | 'late' | 'excused' })),
    ),
    sessions: sessions.slice(0, SESSION_LIMIT).map((s) => {
      const r = recordOf.get(s.id as string)
      const u = updateOf.get(s.id as string)
      return {
        id: s.id as string,
        title: ((s.activity_snapshot as { title?: string } | null)?.title as string) || 'Session',
        className: className.get(s.class_id as string) ?? 'Class',
        startsAt: s.starts_at as string,
        attendance: (r?.attendance as string) ?? 'unknown',
        completion: (r?.completion as string) ?? 'not_started',
        understanding: (r?.understanding as string) ?? 'not_observed',
        privateNote: (r?.private_note as string) ?? '',
        studentFeedback: (r?.student_feedback as string) ?? '',
        sharedWithFamily: u
          ? {
              title: String(u.title),
              body: String(u.body),
              publishedAt: String(u.published_at),
            }
          : null,
      }
    }),
  }
}
