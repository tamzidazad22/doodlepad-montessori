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
  generateClassScheduleDrafts,
  generateSubjectSeriesDrafts,
  mondayOf,
  addDays,
  zonedInput,
  zonedIso,
  type LearningSession,
  type FamilyUpdate,
} from '@/lib/learning-workflow'
import { isUuid } from '@/lib/curriculum'
import { loadStudentWorkspace } from '@/lib/student-workspace-server'
import { getSchoolTimeZone } from '@/lib/school-week'
import { DEFAULT_TIME_ZONE } from '@/lib/school-settings'
import { STARTER_ACTIVITY_PRESETS } from '@/lib/starter-activities'
import { extractLinkedSessionIds } from '@/lib/assignments-server'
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
    const [sessionsRes, classLinksRes] = await Promise.all([
      sessionQuery,
      role === 'teacher_guide' && classes.length
        ? db.from('school_classes').select('id,meet_url').in('school_id', schoolIds).in('id', classes.map((c) => c.id))
        : null,
    ])
    if (sessionsRes.error) throw sessionsRes.error
    // The class meeting link column is optional in older installations.
    const classMeetUrls = new Map(classLinksRes?.data?.map((c) => [c.id, c.meet_url]))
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
    const assignmentsRes = await db
      .from('assignments')
      .select('id, title, session_id, class_id, status, quiz_data')
      .in('school_id', schoolIds)
      .neq('status', 'archived')
    const parsedAssignments = ((assignmentsRes.data || []) as any[])
      .map((a) => {
        const session_ids = extractLinkedSessionIds(a.quiz_data, a.session_id)
        return {
          id: a.id,
          title: a.title,
          session_id: a.session_id,
          class_id: a.class_id,
          status: a.status,
          session_ids,
        }
      })
      .filter(
        (a) =>
          (a.session_id && sessionIds.includes(a.session_id)) ||
          (Array.isArray(a.session_ids) && a.session_ids.some((sid: string) => sessionIds.includes(sid))),
      )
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
      classes: classes.map((c) => classMeetUrls.has(c.id) ? { ...c, meet_url: classMeetUrls.get(c.id) } : c),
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
      assignments: parsedAssignments,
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
    const context = { admin: db, schoolId }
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
    if (b.action === 'delete_session') {
      if (!b.id || typeof b.id !== 'string') {
        return NextResponse.json({ error: 'Valid session ID required.' }, { status: 400 })
      }
      // Verify ownership within school
      const { data: session, error: sessionErr } = await context.admin
        .from('learning_sessions')
        .select('id, school_id')
        .eq('id', b.id)
        .eq('school_id', context.schoolId)
        .maybeSingle()

      if (sessionErr || !session) {
        return NextResponse.json({ error: 'Session not found or unauthorized.' }, { status: 404 })
      }

      // Cascade delete child records and unlink foreign keys
      await context.admin.from('gradebook_scores').update({ session_id: null }).eq('session_id', b.id)
      await context.admin.from('assignments').update({ session_id: null }).eq('session_id', b.id)
      await context.admin.from('learning_session_history').delete().eq('session_id', b.id)
      await context.admin.from('learning_work').delete().eq('session_id', b.id)
      await context.admin.from('learning_records').delete().eq('session_id', b.id)
      await context.admin.from('family_learning_updates').delete().eq('session_id', b.id)
      await context.admin.from('learning_files').delete().eq('session_id', b.id)

      const { error: delErr } = await context.admin
        .from('learning_sessions')
        .delete()
        .eq('id', b.id)
        .eq('school_id', context.schoolId)
      if (delErr) {
        console.error('Failed to delete learning_session:', delErr)
        return NextResponse.json({ error: delErr.message || 'Could not delete session.' }, { status: 500 })
      }

      return NextResponse.json({ ok: true, deleted_id: b.id })
    }
    if (b.action === 'student_work') {
      const sessionId = String(b.session_id || '')
      const studentId = String(b.student_id || '')
      if (!isUuid(sessionId) || !isUuid(studentId)) {
        return NextResponse.json({ error: 'Valid session_id and student_id required.' }, { status: 400 })
      }
      const { data: session, error: sessErr } = await db
        .from('learning_sessions')
        .select('id,class_id,school_id,student_ids,activity_snapshot,version')
        .eq('id', sessionId)
        .in('school_id', a.schoolIds)
        .maybeSingle()
      if (sessErr || !session) return NextResponse.json({ error: 'Session not found.' }, { status: 404 })
      if (role === 'teacher_guide' && !a.classes.some((c) => c.id === session.class_id)) {
        return NextResponse.json({ error: 'Class access denied.' }, { status: 403 })
      }
      if (!session.student_ids.includes(studentId)) {
        return NextResponse.json({ error: 'Student is not enrolled in this session.' }, { status: 400 })
      }

      const links = resources(b.resources)
      await checkResourceFiles(a, links, sessionId)

      const { data: existing } = await db
        .from('learning_work')
        .select('*')
        .eq('session_id', sessionId)
        .eq('student_id', studentId)
        .maybeSingle()

      let savedWork = null
      if (existing) {
        const { data: updated, error: updateErr } = await db
          .from('learning_work')
          .update({
            resources: links,
            response: b.response ? text(b.response, 10000, true) : (existing.response || 'Student work sample'),
            version: Number(existing.version || 1) + 1,
            submitted_at: new Date().toISOString(),
          })
          .eq('session_id', sessionId)
          .eq('student_id', studentId)
          .select('*')
          .maybeSingle()
        if (updateErr) throw updateErr
        savedWork = updated
      } else {
        const { data: inserted, error: insertErr } = await db
          .from('learning_work')
          .insert({
            school_id: session.school_id,
            session_id: sessionId,
            student_id: studentId,
            response: b.response ? text(b.response, 10000, true) : 'Student work sample uploaded by teacher',
            resources: links,
            version: 1,
            submitted_at: new Date().toISOString(),
          })
          .select('*')
          .maybeSingle()
        if (insertErr) throw insertErr
        savedWork = inserted
      }

      if (b.add_to_snapshot && Array.isArray(b.new_files)) {
        const snap = { ...((session.activity_snapshot as Record<string, unknown>) || {}) }
        const existingWb = Array.isArray(snap.whiteboard_work) ? [...snap.whiteboard_work] : []
        const nowIso = new Date().toISOString()
        for (const nf of b.new_files as { file_id: string; title: string }[]) {
          if (nf.file_id && !existingWb.some((w: any) => w.file_id === nf.file_id)) {
            existingWb.push({
              saved_at: nowIso,
              student_id: studentId,
              file_id: nf.file_id,
              title: nf.title || 'Student Work',
            })
          }
        }
        snap.whiteboard_work = existingWb.slice(-200)
        await db
          .from('learning_sessions')
          .update({
            activity_snapshot: snap,
            version: Number(session.version || 1) + 1,
            updated_at: nowIso,
            updated_by: user.id,
          })
          .eq('id', session.id)
      }

      return NextResponse.json({ ok: true, work: savedWork })
    }
    if (b.action === 'starter_pack') {
      let planId: string | null = null
      let unitTitles: string[] = [
        'Unit 1: Community, Literacy & Daily Rhythm',
        'Unit 2: Hands-on Mathematics & Logic',
        'Unit 3: Practical Life, Sensorial & Independence',
        'Unit 4: Nature Study, Botany & Scientific Inquiry',
      ]

      const { data: existingPlans } = await db
        .from('curriculum_plans')
        .select('id, units')
        .eq('school_id', schoolId)
        .order('created_at', { ascending: true })

      if (
        existingPlans &&
        existingPlans.length > 0 &&
        Array.isArray(existingPlans[0].units) &&
        existingPlans[0].units.length > 0
      ) {
        planId = existingPlans[0].id
        unitTitles = existingPlans[0].units.map((u: { title?: string }) => u.title || 'Unit')
      } else {
        let subjectId = ''
        const { data: existingSubject } = await db
          .from('curriculum_subjects')
          .select('id')
          .eq('school_id', schoolId)
          .eq('name', 'Microschool Core')
          .maybeSingle()

        if (existingSubject) {
          subjectId = existingSubject.id
        } else {
          const { data: newSubject, error: subErr } = await db
            .from('curriculum_subjects')
            .insert({ school_id: schoolId, name: 'Microschool Core' })
            .select('id')
            .maybeSingle()
          if (subErr || !newSubject) throw new Error('Could not create starter subject.')
          subjectId = newSubject.id
        }

        const units = unitTitles.map((title) => ({
          title,
          goals: ['Develop foundational understanding', 'Reflect and articulate learning findings'],
          resources: [{ title: 'Overview & Guide', url: 'https://docs.doodlepad.ai' }],
        }))

        const { data: newPlan, error: planErr } = await db
          .from('curriculum_plans')
          .insert({
            school_id: schoolId,
            subject_id: subjectId,
            title: 'Microschool Foundational Curriculum',
            source_type: 'school_created',
            source_name: 'Microschool Core',
            source_url: '',
            overview:
              'Integrated curriculum units designed for multi-age microschool studios and cohorts.',
            goals: [
              'Empower inquiry and self-direction',
              'Mastery learning and hands-on discovery',
            ],
            units,
            version: 1,
          })
          .select('id, units')
          .maybeSingle()

        if (planErr || !newPlan) throw new Error('Could not create starter curriculum plan.')
        planId = newPlan.id
      }

      const presetsToInsert = b.presetId
        ? STARTER_ACTIVITY_PRESETS.filter((p) => p.id === b.presetId)
        : STARTER_ACTIVITY_PRESETS

      const inserted = []
      for (const preset of presetsToInsert) {
        const { data: existingAct } = await db
          .from('learning_activities')
          .select('id')
          .eq('school_id', schoolId)
          .eq('title', preset.title)
          .eq('archived', false)
          .maybeSingle()

        if (!existingAct) {
          let unitIndex = 0
          let unitTitle = unitTitles[0] || 'Unit 1: Foundations'
          const lowerPresetTitle = preset.title.toLowerCase()
          const matchingUnitIdx = unitTitles.findIndex((t) =>
            lowerPresetTitle.includes('math')
              ? t.toLowerCase().includes('math')
              : lowerPresetTitle.includes('circle')
                ? t.toLowerCase().includes('community') || t.toLowerCase().includes('literacy')
                : lowerPresetTitle.includes('practical')
                  ? t.toLowerCase().includes('practical') || t.toLowerCase().includes('sensorial')
                  : lowerPresetTitle.includes('outdoor') || lowerPresetTitle.includes('nature')
                    ? t.toLowerCase().includes('nature') || t.toLowerCase().includes('botany')
                    : false,
          )
          if (matchingUnitIdx >= 0) {
            unitIndex = matchingUnitIdx
            unitTitle = unitTitles[matchingUnitIdx]
          }

          const goalsWithTags = [
            `Subject: ${preset.subject}`,
            `Age group: ${preset.ageGroup}`,
            `Learning focus: ${preset.learningFocus}`,
            ...preset.goals,
          ]

          const { data: newAct, error: actErr } = await db
            .from('learning_activities')
            .insert({
              school_id: schoolId,
              plan_id: planId,
              unit_index: unitIndex,
              unit_title: unitTitle,
              title: preset.title,
              instructions: preset.instructions,
              goals: goalsWithTags,
              materials: preset.materials,
              resources: [],
              created_by: user.id,
              archived: false,
              version: 1,
            })
            .select('*')
            .maybeSingle()

          if (!actErr && newAct) {
            inserted.push(newAct)
          }
        }
      }

      return NextResponse.json({ ok: true, createdCount: inserted.length, activities: inserted })
    }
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
    if (b.action === 'generate_class_schedule') {
      const classId = b.class_id
      if (!isUuid(classId)) throw new Error('Choose a class.')
      if (role === 'teacher_guide' && !a.classes.some((c) => c.id === classId))
        return NextResponse.json({ error: 'Class access denied.' }, { status: 403 })

      const localCls = a.classes.find((c) => c.id === classId)
      let clsData: any = localCls
      if (!clsData || !clsData.custom_subjects) {
        const { data: fetched, error: clsErr } = await db
          .from('school_classes')
          .select('id, name, school_id, student_ids, guide_ids, custom_subjects')
          .eq('id', classId)
          .maybeSingle()
        if (fetched) clsData = fetched
      }

      if (!clsData) throw new Error('Class not found.')

      const studentIds = clsData.student_ids || []
      const guideIds = clsData.guide_ids || []
      if (!studentIds.length) {
        throw new Error('Class must have at least one enrolled student to generate calendar sessions.')
      }
      if (!guideIds.length) {
        throw new Error('Class must have at least one educator assigned to generate calendar sessions.')
      }

      const timeZone: string =
        typeof b.timezone === 'string' && b.timezone.trim()
          ? b.timezone.trim()
          : typeof b.timeZone === 'string' && b.timeZone.trim()
          ? b.timeZone.trim()
          : await getSchoolTimeZone(db, schoolId)
      const rawWeek =
        b.week_of || b.week_start || b.week_monday || b.target_date || b.weekDate
      const weekParam =
        typeof rawWeek === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawWeek)
          ? rawWeek
          : zonedInput(new Date().toISOString(), timeZone).slice(0, 10)
      const monday = mondayOf(weekParam)
      const sunday = addDays(monday, 6)
      const weekStartIso = zonedIso(`${monday}T00:00`, timeZone)
      const weekEndIso = zonedIso(`${sunday}T23:59`, timeZone)

      const { data: existingSessions, error: existErr } = await db
        .from('learning_sessions')
        .select('id, class_id, starts_at, ends_at, activity_snapshot')
        .eq('school_id', schoolId)
        .eq('class_id', classId)
        .gte('starts_at', weekStartIso)
        .lte('starts_at', weekEndIso)

      if (existErr) throw existErr

      const drafts = generateClassScheduleDrafts({
        classItem: {
          id: clsData.id,
          name: clsData.name,
          student_ids: studentIds,
          guide_ids: guideIds,
          custom_subjects: clsData.custom_subjects || [],
        },
        weekOf: monday,
        timeZone,
        existingSessions: existingSessions || [],
      })

      if (!drafts.length) {
        return NextResponse.json({
          ok: true,
          generated: 0,
          createdCount: 0,
          message: 'All scheduled sessions for this week already exist or no cadence configured.',
          sessions: [],
        })
      }

      const toInsert = drafts.map((d) => {
        const sid = globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : undefined
        const row: Record<string, unknown> = {
          school_id: schoolId,
          class_id: d.class_id,
          activity_id: null,
          activity_snapshot: {
            ...d.activity_snapshot,
            title: d.activity_snapshot?.title || d.title || 'Class Session',
            school_id: schoolId,
          },
          student_ids: d.student_ids,
          guide_ids: d.guide_ids,
          adaptations: d.adaptations || {},
          starts_at: d.starts_at,
          ends_at: d.ends_at,
          timezone: d.timezone,
          status: d.status,
          private_notes: d.private_notes || '',
          version: 1,
          updated_by: user.id,
        }
        if (sid) row.id = sid
        return row
      })

      const { data: inserted, error: insertErr } = await db
        .from('learning_sessions')
        .insert(toInsert)
        .select('*')

      if (insertErr) throw insertErr

      return NextResponse.json({
        ok: true,
        generated: (inserted || []).length,
        createdCount: (inserted || []).length,
        sessions: inserted || [],
      })
    }
    if (b.action === 'batch_sessions' || b.action === 'generate_sessions') {
      const classId = b.class_id
      if (!isUuid(classId)) throw new Error('Choose a class.')
      if (role === 'teacher_guide' && !a.classes.some((c) => c.id === classId))
        return NextResponse.json({ error: 'Class access denied.' }, { status: 403 })

      let clsData: any = a.classes.find((c) => c.id === classId)
      if (!clsData) {
        const { data: fetched } = await db
          .from('school_classes')
          .select('id, name, school_id, student_ids, guide_ids')
          .eq('id', classId)
          .maybeSingle()
        if (fetched) clsData = fetched
      }
      if (!clsData) throw new Error('Class not found.')
      if (clsData.school_id && clsData.school_id !== schoolId)
        return NextResponse.json({ error: 'Class access denied.' }, { status: 403 })

      let rawSessions = Array.isArray(b.sessions) ? b.sessions : []
      if (!rawSessions.length && (b.series || b.title || b.daysOfWeek || b.days_of_week)) {
        const seriesOpts = (b.series && typeof b.series === 'object' ? b.series : b) as Record<string, unknown>
        const studentIds = clsData.student_ids || []
        const guideIds = clsData.guide_ids || []
        const timeZone =
          (typeof seriesOpts.timeZone === 'string' && seriesOpts.timeZone) ||
          (typeof seriesOpts.timezone === 'string' && seriesOpts.timezone) ||
          (await getSchoolTimeZone(db, schoolId))
        const drafts = generateSubjectSeriesDrafts({
          cls: { id: classId, name: clsData.name || 'Class', student_ids: studentIds, guide_ids: guideIds },
          title: String(seriesOpts.title || 'Course Series'),
          startDate: String(
            seriesOpts.startDate ||
              seriesOpts.start_date ||
              zonedInput(new Date().toISOString(), timeZone).slice(0, 10),
          ),
          daysOfWeek: (seriesOpts.daysOfWeek || seriesOpts.days_of_week || ['monday']) as any,
          time: String(seriesOpts.time || '09:00'),
          durationMinutes: Number(seriesOpts.durationMinutes || seriesOpts.duration_minutes || 60),
          totalSessions:
            seriesOpts.totalSessions || seriesOpts.total_sessions
              ? Number(seriesOpts.totalSessions || seriesOpts.total_sessions)
              : undefined,
          endDate: seriesOpts.endDate || seriesOpts.end_date ? String(seriesOpts.endDate || seriesOpts.end_date) : undefined,
          timeZone,
        })
        const customNotes =
          seriesOpts.privateNotes || seriesOpts.private_notes
            ? String(seriesOpts.privateNotes || seriesOpts.private_notes)
            : ''
        rawSessions = drafts.map((d) => ({
          class_id: d.class_id,
          activity_id: null,
          title: d.title,
          topic: d.topic,
          custom_topic: d.custom_topic,
          student_ids: d.student_ids,
          guide_ids: d.guide_ids,
          starts_at: d.starts_at,
          ends_at: d.ends_at,
          timezone: d.timezone,
          status: 'planned' as const,
          private_notes: customNotes || d.private_notes || '',
          adaptations: {},
        }))
      }
      if (!rawSessions.length) throw new Error('Add at least one session to schedule.')
      if (rawSessions.length > 200) throw new Error('Schedule at most 200 sessions at once.')

      const timeZoneFallback = await getSchoolTimeZone(db, schoolId)

      const toInsert = rawSessions.map((raw: unknown) => {
        const payload = validateSession(raw)
        if (payload.class_id !== classId)
          throw new Error('All sessions must belong to the selected class.')
        const title = payload.title || payload.topic || payload.custom_topic || 'Class Session'
        const sid = globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : undefined
        const row: Record<string, unknown> = {
          school_id: schoolId,
          class_id: classId,
          activity_id: payload.activity_id || null,
          activity_snapshot: {
            id: globalThis.crypto?.randomUUID
              ? globalThis.crypto.randomUUID()
              : `standalone-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            school_id: schoolId,
            plan_id: null,
            unit_index: null,
            unit_title: null,
            title,
            instructions: '',
            goals: [],
            materials: payload.materials || '',
            resources: payload.resources || [],
            archived: false,
            version: 1,
          },
          student_ids: payload.student_ids,
          guide_ids: payload.guide_ids,
          adaptations: payload.adaptations || {},
          starts_at: payload.starts_at,
          ends_at: payload.ends_at,
          timezone: payload.timezone || timeZoneFallback,
          status: payload.status,
          private_notes: payload.private_notes || '',
          version: 1,
          updated_by: user.id,
        }
        if (sid) row.id = sid
        return row
      })

      const { data: inserted, error: insertErr } = await db
        .from('learning_sessions')
        .insert(toInsert)
        .select('*')

      if (insertErr) throw insertErr

      return NextResponse.json({
        ok: true,
        generated: (inserted || []).length,
        createdCount: (inserted || []).length,
        sessions: inserted || [],
      })
    }
    if (b.action === 'session' || b.action === 'create_session') {
      const payload = validateSession(b)
      if (!a.classes.some((c) => c.id === payload.class_id))
        return NextResponse.json({ error: 'Class access denied.' }, { status: 403 })
      if (b.id && !isUuid(b.id)) throw new Error('Choose a session.')
      let rpcResult: { data: any; error: any } = { data: null, error: null }
      try {
        if (typeof db.rpc === 'function') {
          rpcResult = await db.rpc('save_learning_session', {
            p_actor: user.id,
            p_school: schoolId,
            p_id: b.id || null,
            p_version: version(b.version),
            p_data: payload,
          })
        } else {
          rpcResult = { data: null, error: new Error('RPC not available') }
        }
      } catch (rpcErr) {
        rpcResult = { data: null, error: rpcErr }
      }
      const { data, error } = rpcResult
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
            resources: payload.resources || [],
            archived: false,
            version: 1,
          }
          if (b.id) {
            const { data: updated, error: updateErr } = await db
              .from('learning_sessions')
              .update({
                activity_id: null,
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
                updated_by: user.id,
              })
              .eq('id', b.id)
              .eq('school_id', schoolId)
              .select('*')
              .maybeSingle()
            if (!updateErr && updated) {
              return NextResponse.json({ session: updated })
            }
          } else {
            const sid =
              (globalThis.crypto?.randomUUID && globalThis.crypto.randomUUID()) ||
              `session-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
            const insertPayload: Record<string, unknown> = {
              id: sid,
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
              updated_by: user.id,
            }
            const { data: inserted, error: insertErr } = await db
              .from('learning_sessions')
              .insert(insertPayload)
              .select('*')
              .eq('id', sid)
              .maybeSingle()
            if (!insertErr && inserted) {
              return NextResponse.json({ session: inserted })
            }
          }
        } else {
          // Late-binding curriculum activity attachment fallback
          const { data: act } = await db
            .from('learning_activities')
            .select('*')
            .eq('id', payload.activity_id)
            .eq('school_id', schoolId)
            .maybeSingle()
          if (act) {
            const snapshot = {
              id: act.id,
              school_id: schoolId,
              plan_id: act.plan_id,
              unit_index: act.unit_index,
              unit_title: act.unit_title,
              title: act.title,
              instructions: act.instructions || '',
              goals: act.goals || [],
              materials: act.materials || '',
              resources: act.resources || [],
              archived: act.archived || false,
              version: act.version || 1,
            }
            if (b.id) {
              const { data: updated, error: updateErr } = await db
                .from('learning_sessions')
                .update({
                  activity_id: act.id,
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
                  updated_by: user.id,
                })
                .eq('id', b.id)
                .eq('school_id', schoolId)
                .select('*')
                .maybeSingle()
              if (!updateErr && updated) {
                return NextResponse.json({ session: updated })
              }
            } else {
              const sid =
                (globalThis.crypto?.randomUUID && globalThis.crypto.randomUUID()) ||
                `session-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
              const insertPayload: Record<string, unknown> = {
                id: sid,
                school_id: schoolId,
                class_id: payload.class_id,
                activity_id: act.id,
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
                updated_by: user.id,
              }
              const { data: inserted, error: insertErr } = await db
                .from('learning_sessions')
                .insert(insertPayload)
                .select('*')
                .eq('id', sid)
                .maybeSingle()
              if (!insertErr && inserted) {
                return NextResponse.json({ session: inserted })
              }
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
    if (b.action === 'session_material') {
      if (!isUuid(b.session_id)) throw new Error('Choose a session.')
      if (!b.resource || typeof b.resource !== 'object') throw new Error('Provide resource details.')
      const { data: sess, error: sessErr } = await db
        .from('learning_sessions')
        .select('id, school_id, activity_snapshot, class_id')
        .eq('id', b.session_id)
        .eq('school_id', schoolId)
        .maybeSingle()
      if (sessErr) throw sessErr
      if (!sess) return NextResponse.json({ error: 'Session not found.' }, { status: 404 })
      if (role === 'teacher_guide' && !a.classes.some((c: { id: string }) => c.id === sess.class_id))
        return NextResponse.json({ error: 'Session access denied.' }, { status: 403 })
      const snapshot = (sess.activity_snapshot || {}) as Record<string, unknown>
      const existing = (snapshot.resources || []) as Array<{ title?: string; file_id?: string; url?: string }>
      const newResource = b.resource as { title?: string; file_id?: string; url?: string }
      const resources = [...existing, newResource]
      const { error: upErr } = await db
        .from('learning_sessions')
        .update({ activity_snapshot: { ...snapshot, resources }, updated_at: new Date().toISOString() })
        .eq('id', b.session_id)
        .eq('school_id', schoolId)
      if (upErr) throw upErr
      return NextResponse.json({ success: true, resources })
    }
    if (b.action === 'remove_session_material') {
      if (!isUuid(b.session_id)) throw new Error('Choose a session.')
      const { data: sess, error: sessErr } = await db
        .from('learning_sessions')
        .select('id, school_id, activity_snapshot, class_id')
        .eq('id', b.session_id)
        .eq('school_id', schoolId)
        .maybeSingle()
      if (sessErr) throw sessErr
      if (!sess) return NextResponse.json({ error: 'Session not found.' }, { status: 404 })
      if (role === 'teacher_guide' && !a.classes.some((c: { id: string }) => c.id === sess.class_id))
        return NextResponse.json({ error: 'Session access denied.' }, { status: 403 })
      const snapshot = (sess.activity_snapshot || {}) as Record<string, unknown>
      const existing = (snapshot.resources || []) as Array<{ title?: string; file_id?: string; url?: string }>
      let resources: Array<{ title?: string; file_id?: string; url?: string }>
      if (typeof b.index === 'number' && b.index >= 0 && b.index < existing.length) {
        resources = existing.filter((_, idx) => idx !== b.index)
      } else if (b.file_id || b.url) {
        resources = existing.filter((r) => (b.file_id ? r.file_id !== b.file_id : true) && (b.url ? r.url !== b.url : true))
      } else {
        throw new Error('Provide resource index or identifier to remove.')
      }
      const { error: upErr } = await db
        .from('learning_sessions')
        .update({ activity_snapshot: { ...snapshot, resources }, updated_at: new Date().toISOString() })
        .eq('id', b.session_id)
        .eq('school_id', schoolId)
      if (upErr) throw upErr
      return NextResponse.json({ success: true, resources })
    }
    return NextResponse.json({ error: 'Choose a supported action.' }, { status: 400 })
  } catch (error) {
    const e = error as { message?: string; code?: string }
    return NextResponse.json(
      { error: e.message || 'Could not save. Try again.' },
      {
        status:
          e.code === '42501' ? 403 : ['PT409', '40001', '23P01', '23505'].includes(e.code || '') ? 409 : 400,
      },
    )
  }
}
