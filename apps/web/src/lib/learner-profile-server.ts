import 'server-only'
import type { User } from '@supabase/supabase-js'
import { createAdminClient } from '@/lib/supabase/admin'
import { getTeacherWorkspace } from '@/lib/portal-server'
import { getUserRole, isOperatorRole } from '@/lib/auth/roles'
import { getPrimarySchoolIdForUser } from '@/lib/school-context'
import { getSchoolTimeZone } from '@/lib/school-week'
import { ageFromBirthDate, attendanceSummary, isImageArtifact } from '@/lib/learner-profile'
import { todayIn } from '@/lib/week-calendar'
import type { LearnerOverride, SchoolClass } from '@/lib/classes'

export type LearnerArtifact = {
  id: string
  title: string
  url: string
  previewUrl: string
  downloadUrl: string
  fileId?: string
  mediaType?: string
  bytes?: number
  isImage: boolean
  sessionId: string
  sessionTitle: string
  className: string
  date: string
  source: 'student_work' | 'activity'
}

export type LearnerProfile = {
  id: string
  schoolId: string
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
  family: {
    name: string
    email: string
    phone: string | null
    secondaryName?: string | null
    secondaryPhone?: string | null
  } | null
  attendance: ReturnType<typeof attendanceSummary>
  artifacts: LearnerArtifact[]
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
    /** What the student submitted for this session. */
    work: {
      response: string
      resources: Array<{ title: string; url?: string; file_id?: string }>
      submittedAt: string
    } | null
    /** Resources attached to the session activity. */
    activityResources: Array<{ title: string; url?: string; file_id?: string }>
  }>
}

const SESSION_LIMIT = 15

/**
 * What an operator or teacher sees about one learner. Teachers are limited to learners in a class
 * they teach. The family section reads only guardian contact fields.
 */
export async function loadLearnerProfile(user: User | null, studentId: string): Promise<LearnerProfile | null> {
  if (!user) return null

  const role = getUserRole(user)
  const admin = createAdminClient()
  let schoolId: string
  let classes: SchoolClass[]

  if (isOperatorRole(role)) {
    const operatorSchoolId = await getPrimarySchoolIdForUser(user, role)
    if (!operatorSchoolId) return null
    schoolId = operatorSchoolId

    const { data } = await admin
      .from('school_classes')
      .select('id,name,grouping,grade_notes,archived,student_ids,guide_ids,assignments,version,updated_at')
      .eq('school_id', schoolId)
      .eq('archived', false)
      .contains('student_ids', [studentId])
      .order('name')
    classes = (data || []) as SchoolClass[]
  } else if (role === 'teacher_guide') {
    const workspace = await getTeacherWorkspace(user)
    if (!workspace.schoolId || !workspace.studentIds.includes(studentId)) return null
    schoolId = workspace.schoolId
    classes = workspace.classes.filter((c) => c.student_ids.includes(studentId))
  } else {
    return null
  }

  const { data: student } = await admin
    .from('students')
    .select('id,first_name,last_name,grade_level,date_of_birth,family_id,parent_name,parent_email,parent_phone')
    .eq('id', studentId)
    .eq('school_id', schoolId)
    .eq('status', 'active')
    .maybeSingle()
  if (!student) return null

  const classIds = classes.map((c) => c.id)
  const [timeZone, familyRes, sessionsRes] = await Promise.all([
    getSchoolTimeZone(admin, schoolId),
    student.family_id
      ? admin
          .from('families')
          .select('name,email,phone,secondary_parent_name,secondary_parent_phone')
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
  const [{ data: records }, { data: updates }, { data: studentWork }] = sessions.length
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
        admin
          .from('learning_work')
          .select('id,session_id,response,resources,submitted_at')
          .eq('school_id', schoolId)
          .eq('student_id', studentId)
          .in('session_id', sessionIds),
      ])
    : [{ data: [] }, { data: [] }, { data: [] }]
  const recordOf = new Map((records ?? []).map((r) => [r.session_id as string, r]))
  const updateOf = new Map((updates ?? []).map((u) => [u.session_id as string, u]))
  const workOf = new Map((studentWork ?? []).map((w) => [w.session_id as string, w]))
  const sessionMap = new Map(sessions.map((s) => [s.id as string, s]))
  const className = new Map(classes.map((c) => [c.id, c.name]))

  // Resolve file metadata for attached file_ids across student work and session activities
  const fileIds = new Set<string>()
  for (const w of studentWork ?? []) {
    if (Array.isArray(w.resources)) {
      for (const r of w.resources) {
        if (r && typeof r === 'object' && r.file_id) {
          fileIds.add(String(r.file_id))
        }
      }
    }
  }
  for (const s of sessions) {
    const act = s.activity_snapshot as { resources?: Array<{ file_id?: string }> } | null
    if (Array.isArray(act?.resources)) {
      for (const r of act.resources) {
        if (r && typeof r === 'object' && r.file_id) {
          fileIds.add(String(r.file_id))
        }
      }
    }
  }

  const fileMap = new Map<string, { id: string; name: string; media_type: string | null; bytes: number | null }>()
  if (fileIds.size > 0) {
    const { data: files } = await admin
      .from('learning_files')
      .select('id,name,media_type,bytes')
      .eq('school_id', schoolId)
      .in('id', Array.from(fileIds))
    if (files) {
      for (const f of files) {
        fileMap.set(f.id as string, {
          id: f.id as string,
          name: String(f.name ?? 'File'),
          media_type: (f.media_type as string | null) ?? null,
          bytes: typeof f.bytes === 'number' ? f.bytes : null,
        })
      }
    }
  }

  // Build aggregate portfolio artifacts across student submissions and session activities
  const artifacts: LearnerArtifact[] = []
  const seenKeys = new Set<string>()

  for (const w of studentWork ?? []) {
    const s = sessionMap.get(w.session_id as string)
    const sessionTitle = ((s?.activity_snapshot as { title?: string } | null)?.title as string) || 'Session'
    const cName = s ? (className.get(s.class_id as string) ?? 'Class') : 'Class'
    const date = (w.submitted_at as string) || (s?.starts_at as string) || ''

    if (Array.isArray(w.resources)) {
      for (const r of w.resources) {
        if (!r || typeof r !== 'object') continue
        const file = r.file_id ? fileMap.get(r.file_id) : null
        const title = String(r.title || file?.name || 'Student artifact')
        const fileId = r.file_id ? String(r.file_id) : undefined
        const previewUrl = fileId ? `/api/learning-files/${fileId}?preview=1` : String(r.url || '')
        const downloadUrl = fileId ? `/api/learning-files/${fileId}` : String(r.url || '#')
        const mediaType = file?.media_type ?? undefined
        const bytes = typeof file?.bytes === 'number' ? file.bytes : undefined
        const isImg = isImageArtifact(title, mediaType)
        const dedupeKey = `${w.session_id}:${fileId || r.url || title}`
        if (seenKeys.has(dedupeKey)) continue
        seenKeys.add(dedupeKey)

        artifacts.push({
          id: `${w.id}-${artifacts.length}`,
          title,
          url: previewUrl,
          previewUrl,
          downloadUrl,
          fileId,
          mediaType,
          bytes,
          isImage: isImg,
          sessionId: w.session_id as string,
          sessionTitle,
          className: cName,
          date,
          source: 'student_work',
        })
      }
    }
  }

  for (const s of sessions) {
    const snap = s.activity_snapshot as {
      title?: string
      resources?: Array<{ title?: string; url?: string; file_id?: string }>
    } | null
    const sessionTitle = snap?.title || 'Session'
    const cName = className.get(s.class_id as string) ?? 'Class'
    const date = s.starts_at as string

    if (Array.isArray(snap?.resources)) {
      for (const r of snap.resources) {
        if (!r || typeof r !== 'object') continue
        const file = r.file_id ? fileMap.get(r.file_id) : null
        const title = String(r.title || file?.name || 'Class activity resource')
        const fileId = r.file_id ? String(r.file_id) : undefined
        const previewUrl = fileId ? `/api/learning-files/${fileId}?preview=1` : String(r.url || '')
        const downloadUrl = fileId ? `/api/learning-files/${fileId}` : String(r.url || '#')
        const mediaType = file?.media_type ?? undefined
        const bytes = typeof file?.bytes === 'number' ? file.bytes : undefined
        const isImg = isImageArtifact(title, mediaType)
        const dedupeKey = `${s.id}:${fileId || r.url || title}`
        if (seenKeys.has(dedupeKey)) continue
        seenKeys.add(dedupeKey)

        artifacts.push({
          id: `activity-${s.id}-${artifacts.length}`,
          title,
          url: previewUrl,
          previewUrl,
          downloadUrl,
          fileId,
          mediaType,
          bytes,
          isImage: isImg,
          sessionId: s.id as string,
          sessionTitle,
          className: cName,
          date,
          source: 'activity',
        })
      }
    }
  }

  artifacts.sort((a, b) => (b.date > a.date ? 1 : b.date < a.date ? -1 : 0))

  const phone = familyRes.data?.phone
    ? String(familyRes.data.phone)
    : student.parent_phone
      ? String(student.parent_phone)
      : null
  const secondaryName = familyRes.data?.secondary_parent_name ? String(familyRes.data.secondary_parent_name) : null
  const secondaryPhone = familyRes.data?.secondary_parent_phone ? String(familyRes.data.secondary_parent_phone) : null
  const family = familyRes.data || student.parent_email || phone
    ? {
        name: String(familyRes.data?.name || student.parent_name || 'Parent or guardian'),
        email: String(familyRes.data?.email ?? student.parent_email ?? ''),
        phone,
        secondaryName,
        secondaryPhone,
      }
    : null

  return {
    id: student.id as string,
    schoolId,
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
    artifacts,
    sessions: sessions.slice(0, SESSION_LIMIT).map((s) => {
      const r = recordOf.get(s.id as string)
      const u = updateOf.get(s.id as string)
      const w = workOf.get(s.id as string)
      const snap = s.activity_snapshot as {
        title?: string
        resources?: Array<{ title: string; url?: string; file_id?: string }>
      } | null
      return {
        id: s.id as string,
        title: snap?.title || 'Session',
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
        work: w
          ? {
              response: String(w.response ?? ''),
              resources: Array.isArray(w.resources) ? w.resources : [],
              submittedAt: String(w.submitted_at ?? ''),
            }
          : null,
        activityResources: Array.isArray(snap?.resources) ? snap.resources : [],
      }
    }),
  }
}

