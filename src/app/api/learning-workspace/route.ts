import { NextRequest, NextResponse } from 'next/server'
import { workflowAccess, checkResourceFiles } from '@/lib/workflow-access'
import {
  safeFamilyUpdate,
  validateActivity,
  validateSession,
  validateRecord,
  version,
  object,
  text,
  resources,
  type LearningSession,
  type FamilyUpdate,
} from '@/lib/learning-workflow'
import { isUuid } from '@/lib/curriculum'
import { loadStudentWorkspace } from '@/lib/student-workspace-server'
import { getSchoolTimeZone } from '@/lib/school-week'
import { DEFAULT_TIME_ZONE } from '@/lib/school-settings'
export async function GET() {
  try {
    const a = await workflowAccess()
    if ('error' in a) return NextResponse.json({ error: a.error }, { status: a.status })
    const { db, role, schoolIds, studentIds, classes } = a
    if (role === 'parent') {
      if (!studentIds.length) return NextResponse.json({ role, children: [], updates: [] })
      const { data, error } = await db
        .from('family_learning_updates')
        .select('*')
        .in('school_id', schoolIds)
        .in('student_id', studentIds)
        .order('published_at', { ascending: false })
      if (error) throw error
      return NextResponse.json({
        role,
        children: 'children' in a ? a.children : [],
        updates: ((data || []) as FamilyUpdate[]).map(safeFamilyUpdate),
      })
    }
    if (role === 'student') return NextResponse.json({ role, ...(await loadStudentWorkspace(db, a.student!)) })
    let sessionQuery = db
      .from('learning_sessions')
      .select('*')
      .in('school_id', schoolIds)
      .order('starts_at')
    if (role === 'teacher_guide')
      sessionQuery = sessionQuery.in(
        'class_id',
        classes.map((c) => c.id),
      )
    const sessionsRes = await sessionQuery
    if (sessionsRes.error) throw sessionsRes.error
    const timeZone = schoolIds[0] ? await getSchoolTimeZone(db, schoolIds[0]) : DEFAULT_TIME_ZONE
    const sessions = (sessionsRes.data || []) as LearningSession[],
      sessionIds = sessions.map((s) => s.id)
    const recordQuery = db
      .from('learning_records')
      .select('*')
      .in('school_id', schoolIds)
      .in('session_id', sessionIds)
    const workQuery = db
      .from('learning_work')
      .select('*')
      .in('school_id', schoolIds)
      .in('session_id', sessionIds)
    const [recordRes, workRes] = await Promise.all([recordQuery, workQuery])
    if (recordRes.error || workRes.error) throw new Error('Learner records could not be loaded.')
    const planIds = [...new Set(classes.flatMap((c) => c.assignments.map((p) => p.plan_id)))]
    let planQuery = db
      .from('curriculum_plans')
      .select('*')
      .in('school_id', schoolIds)
      .order('title')
    let activityQuery = db
      .from('learning_activities')
      .select('*')
      .in('school_id', schoolIds)
      .order('title')
    let studentQuery = db
      .from('students')
      .select('id,first_name,last_name,status')
      .in('school_id', schoolIds)
      .order('last_name')
    if (role === 'teacher_guide') {
      planQuery = planQuery.in('id', planIds)
      activityQuery = activityQuery.in('plan_id', planIds)
      studentQuery = studentQuery.in('id', studentIds)
    }
    const [plans, activities, students, teachers, lessons, courses, files, updates, history] =
      await Promise.all([
        planQuery,
        activityQuery,
        studentQuery,
        db
          .from('staff_members')
          .select('id,name,status')
          .in('school_id', schoolIds)
          .eq('role', 'teacher_guide'),
        db
          .from('lesson_plans')
          .select('id,title,subject,objectives,materials,introduction,main_activity,homework')
          .in('school_id', schoolIds),
        db.from('courses').select('id,title,subject,description').in('school_id', schoolIds),
        db
          .from('learning_files')
          .select('id,name')
          .in('school_id', schoolIds)
          .is('session_id', null)
          .order('created_at', { ascending: false }),
        db
          .from('family_learning_updates')
          .select('*')
          .in('school_id', schoolIds)
          .in('session_id', sessionIds),
        db
          .from('learning_session_history')
          .select('id,session_id,version,state,recorded_at')
          .in('school_id', schoolIds)
          .in('session_id', sessionIds)
          .order('recorded_at', { ascending: false }),
      ])
    for (const result of [
      plans,
      activities,
      students,
      teachers,
      lessons,
      courses,
      files,
      updates,
      history,
    ])
      if (result.error) throw result.error
    return NextResponse.json({
      role,
      timeZone,
      classes,
      plans: plans.data || [],
      activities: activities.data || [],
      students: students.data || [],
      teachers: teachers.data || [],
      lessons: lessons.data || [],
      courses: courses.data || [],
      files: files.data || [],
      sessions,
      records: recordRes.data || [],
      work: workRes.data || [],
      updates: updates.data || [],
      history: history.data || [],
    })
  } catch {
    return NextResponse.json(
      { error: 'Learning workspace could not be loaded. Refresh to try again.' },
      { status: 503 },
    )
  }
}
export async function POST(req: NextRequest) {
  try {
    const a = await workflowAccess()
    if ('error' in a) return NextResponse.json({ error: a.error }, { status: a.status })
    const b = object(await req.json()),
      { db, role, user } = a,
      schoolId = a.schoolIds[0]
    if (role === 'parent')
      return NextResponse.json(
        { error: 'Parents can read published updates only.' },
        { status: 403 },
      )
    if (b.action === 'work') {
      if (role !== 'student' || !isUuid(b.session_id))
        return NextResponse.json({ error: 'Student session required.' }, { status: 403 })
      const links = resources(b.resources)
      await checkResourceFiles(a, links, b.session_id)
      const { data, error } = await db.rpc('submit_learning_work', {
        p_actor: user.id,
        p_school: schoolId,
        p_student: a.student!.id,
        p_session: b.session_id,
        p_version: version(b.version),
        p_response: text(b.response, 10000, true),
        p_resources: links,
      })
      if (error) throw error
      return NextResponse.json({ work: data })
    }
    if (role !== 'operator' && role !== 'teacher_guide')
      return NextResponse.json({ error: 'Teaching access required.' }, { status: 403 })
    if (b.action === 'activity') {
      const payload = validateActivity(b)
      if (
        role === 'teacher_guide' &&
        !a.classes.some((c) => c.assignments.some((p) => p.plan_id === payload.plan_id))
      )
        return NextResponse.json(
          { error: 'Choose a curriculum from your assigned class.' },
          { status: 403 },
        )
      const { data: plan } = await db
        .from('curriculum_plans')
        .select('id,units')
        .eq('id', payload.plan_id)
        .eq('school_id', schoolId)
        .maybeSingle()
      if (!plan?.units?.[payload.unit_index]) throw new Error('Choose an existing curriculum unit.')
      await checkResourceFiles(a, payload.resources)
      let source: Record<string, unknown> = {}
      if (b.legacy_id) {
        if (!isUuid(b.legacy_id) || !['lesson', 'course'].includes(String(b.legacy_type)))
          throw new Error('Choose a valid existing reference.')
        const table = b.legacy_type === 'lesson' ? 'lesson_plans' : 'courses'
        const { data } = await db
          .from(table)
          .select('*')
          .eq('id', b.legacy_id)
          .eq('school_id', schoolId)
          .maybeSingle()
        if (!data) throw new Error('Existing reference not found in your school.')
        source = { legacy_type: b.legacy_type, legacy_id: b.legacy_id, source_snapshot: data }
      }
      let query
      if (b.id) {
        if (!isUuid(b.id)) throw new Error('Choose an activity.')
        const { data: prior } = await db
          .from('learning_activities')
          .select('plan_id,legacy_id,legacy_type,source_snapshot')
          .eq('id', b.id)
          .eq('school_id', schoolId)
          .maybeSingle()
        if (
          !prior ||
          (role === 'teacher_guide' &&
            !a.classes.some((c) => c.assignments.some((p) => p.plan_id === prior.plan_id)))
        )
          return NextResponse.json({ error: 'Activity access denied.' }, { status: 403 })
        if (prior.legacy_id === b.legacy_id && prior.legacy_type === b.legacy_type)
          source = {
            legacy_id: prior.legacy_id,
            legacy_type: prior.legacy_type,
            source_snapshot: prior.source_snapshot,
          }
        query = db
          .from('learning_activities')
          .update({
            ...payload,
            ...source,
            unit_title: plan.units[payload.unit_index].title,
            version: version(b.version) + 1,
            updated_at: new Date().toISOString(),
          })
          .eq('id', b.id)
          .eq('school_id', schoolId)
          .eq('version', version(b.version))
      } else
        query = db.from('learning_activities').insert({
          ...payload,
          ...source,
          school_id: schoolId,
          unit_title: plan.units[payload.unit_index].title,
          created_by: user.id,
        })
      const { data, error } = await query.select('*').maybeSingle()
      if (error) throw error
      if (!data) throw new Error('Activity changed. Refresh before saving.')
      return NextResponse.json({ activity: data })
    }
    if (b.action === 'session') {
      const payload = validateSession(b)
      if (!a.classes.some((c) => c.id === payload.class_id))
        return NextResponse.json({ error: 'Class access denied.' }, { status: 403 })
      if (b.id && !isUuid(b.id)) throw new Error('Choose a session.')
      const { data, error } = await db.rpc('save_learning_session', {
        p_actor: user.id,
        p_school: schoolId,
        p_id: b.id || null,
        p_version: version(b.version),
        p_data: payload,
      })
      if (error) {
        if (!payload.activity_id) {
          const snapshot = {
            id: globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `standalone-${Date.now()}`,
            school_id: schoolId,
            plan_id: null,
            unit_index: null,
            unit_title: null,
            title: payload.title || payload.topic || payload.custom_topic || 'Class Session',
            instructions: '',
            goals: [],
            materials: payload.materials || '',
            resources: [],
            archived: false,
            version: 1,
          }
          if (b.id) {
            const { data: updated, error: updateErr } = await db
              .from('learning_sessions')
              .update({
                starts_at: payload.starts_at,
                ends_at: payload.ends_at,
                timezone: payload.timezone,
                status: payload.status,
                student_ids: payload.student_ids,
                guide_ids: payload.guide_ids,
                private_notes: payload.private_notes || '',
                adaptations: payload.adaptations || {},
                activity_snapshot: snapshot,
                updated_at: new Date().toISOString(),
              })
              .eq('id', b.id)
              .eq('school_id', schoolId)
              .select('*')
              .maybeSingle()
            if (!updateErr && updated) {
              return NextResponse.json({ session: updated })
            }
          } else {
            const sid = globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : undefined
            const insertPayload: Record<string, unknown> = {
              school_id: schoolId,
              class_id: payload.class_id,
              activity_id: null,
              activity_snapshot: snapshot,
              student_ids: payload.student_ids,
              guide_ids: payload.guide_ids,
              adaptations: payload.adaptations || {},
              starts_at: payload.starts_at,
              ends_at: payload.ends_at,
              timezone: payload.timezone,
              status: payload.status,
              private_notes: payload.private_notes || '',
              version: 1,
            }
            if (sid) insertPayload.id = sid
            const { data: inserted, error: insertErr } = await db
              .from('learning_sessions')
              .insert(insertPayload)
              .select('*')
              .maybeSingle()
            if (!insertErr && inserted) {
              return NextResponse.json({ session: inserted })
            }
          }
        }
        throw error
      }
      return NextResponse.json({ session: data })
    }
    if (b.action === 'record') {
      if (!isUuid(b.session_id) || !isUuid(b.student_id))
        throw new Error('Choose a session learner.')
      const { data, error } = await db.rpc('save_learning_record', {
        p_actor: user.id,
        p_school: schoolId,
        p_session: b.session_id,
        p_student: b.student_id,
        p_version: version(b.version),
        p_data: validateRecord(b),
      })
      if (error) throw error
      return NextResponse.json({ record: data })
    }
    if (b.action === 'publish') {
      if (!isUuid(b.record_id) || typeof b.publish !== 'boolean')
        throw new Error('Choose an observation to publish.')
      const { error } = await db.rpc('publish_learning_update', {
        p_actor: user.id,
        p_school: schoolId,
        p_record: b.record_id,
        p_version: version(b.version),
        p_publish: b.publish,
      })
      if (error) throw error
      return NextResponse.json({ saved: true })
    }
    return NextResponse.json({ error: 'Choose a supported action.' }, { status: 400 })
  } catch (error) {
    const e = error as { message?: string; code?: string }
    return NextResponse.json(
      { error: e.message || 'Could not save. Try again.' },
      {
        status:
          e.code === '42501' ? 403 : ['40001', '23P01', '23505'].includes(e.code || '') ? 409 : 400,
      },
    )
  }
}
