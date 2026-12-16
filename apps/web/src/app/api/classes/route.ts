import { NextRequest, NextResponse } from 'next/server'
import { getClassesContext } from '@/lib/classes-server'
import { validateClass } from '@/lib/classes'
import { isUuid } from '@/lib/curriculum'
import { isMissingColumn } from '@/lib/admission-access'

const FULL_COLUMNS =
  'id, name, grouping, grade_notes, archived, student_ids, guide_ids, assignments, custom_subjects, materials, program_id, version, updated_at'
const FALLBACK_COLUMNS =
  'id, name, grouping, grade_notes, archived, student_ids, guide_ids, assignments, version, updated_at'

async function save(req: NextRequest, editing: boolean) {
  const context = await getClassesContext()
  if ('error' in context) return NextResponse.json({ error: context.error }, { status: context.status })
  let body, payload
  try { body = await req.json(); payload = validateClass(body) }
  catch (e) { return NextResponse.json({ error: e instanceof Error ? e.message : 'Check the class form.' }, { status: 400 }) }
  // Children still waiting on their admission fee cannot be placed in a class.
  if (payload.student_ids.length) {
    const { data: waiting } = await context.admin
      .from('students')
      .select('id')
      .eq('school_id', context.schoolId)
      .in('id', payload.student_ids)
      .eq('admission_status', 'pending_payment')
    if (waiting?.length)
      return NextResponse.json({ error: 'Some of these children have not completed admission yet. Remove them from the class, or admit them first.' }, { status: 400 })
  }
  if (editing && (!isUuid(body.id) || !Number.isSafeInteger(body.version) || body.version < 1)) return NextResponse.json({ error: 'Refresh this class before editing.' }, { status: 400 })

  let result = await (editing
    ? context.admin
        .from('school_classes')
        .update(payload)
        .eq('school_id', context.schoolId)
        .eq('id', body.id)
        .eq('version', body.version)
        .select(FULL_COLUMNS)
        .maybeSingle()
    : context.admin
        .from('school_classes')
        .insert({ ...payload, school_id: context.schoolId })
        .select(FULL_COLUMNS)
        .maybeSingle())

  if (result.error && isMissingColumn(result.error)) {
    const { custom_subjects, materials, program_id, ...fallbackPayload } = payload
    result = await (editing
      ? context.admin
          .from('school_classes')
          .update(fallbackPayload)
          .eq('school_id', context.schoolId)
          .eq('id', body.id)
          .eq('version', body.version)
          .select(FALLBACK_COLUMNS)
          .maybeSingle()
      : context.admin
          .from('school_classes')
          .insert({ ...fallbackPayload, school_id: context.schoolId })
          .select(FALLBACK_COLUMNS)
          .maybeSingle())
  }

  const { data, error } = result
  if (error) {
    console.error('[save class error]', error)
    const message = error.code === '23505' ? 'A class with that name already exists. Choose another name.'
      : error.code === '23514' ? 'Check students, teachers and subject assignments. Choose people and curricula from your school, with one curriculum per subject and valid starting units.'
      : ['42P01', 'PGRST205'].includes(error.code) ? 'Classes are not available yet. Please contact your school administrator.' : 'Your class could not be saved. Please try again.'
    return NextResponse.json({ error: message }, { status: error.code === '23505' ? 409 : error.code === '23514' ? 400 : 503 })
  }
  if (!data) return NextResponse.json({ error: 'This class changed in another window. Copy your edits before refreshing.' }, { status: 409 })
  const finalClass = {
    ...data,
    custom_subjects: data.custom_subjects || payload.custom_subjects || [],
    materials: data.materials || payload.materials || [],
  }
  return NextResponse.json({ schoolClass: finalClass }, { status: editing ? 200 : 201 })
}
export const POST = (req: NextRequest) => save(req, false)
export const PATCH = (req: NextRequest) => save(req, true)

export async function DELETE(req: NextRequest) {
  const context = await getClassesContext()
  if ('error' in context) return NextResponse.json({ error: context.error }, { status: context.status })

  if (!context.isOperator && !context.isSuperAdmin) {
    return NextResponse.json(
      { error: 'Only school operators can delete classes.' },
      { status: 403 }
    )
  }

  if (!context.isOperator && !context.isSuperAdmin) {
    return NextResponse.json({ error: 'Only school operators can delete classes.' }, { status: 403 })
  }

  let id = req.nextUrl.searchParams.get('id')
  if (!id) {
    try {
      const body = await req.json()
      if (body && typeof body.id === 'string') id = body.id
    } catch {
      // Body empty or not JSON
    }
  }

  if (!id || !isUuid(id)) {
    return NextResponse.json({ error: 'Valid class ID is required.' }, { status: 400 })
  }

  const { data: targetClass, error: findError } = await context.admin
    .from('school_classes')
    .select('id, name')
    .eq('school_id', context.schoolId)
    .eq('id', id)
    .maybeSingle()

  if (findError) {
    return NextResponse.json({ error: 'Failed to find class.' }, { status: 500 })
  }
  if (!targetClass) {
    return NextResponse.json({ error: 'Class not found' }, { status: 404 })
  }

  // 1. Find all learning_sessions for this class
  const { data: sessions } = await context.admin
    .from('learning_sessions')
    .select('id')
    .eq('school_id', context.schoolId)
    .eq('class_id', id)
  const sessionIds = (sessions || []).map((s: { id: string }) => s.id)

  // 2. Find all gradebook_skills for this class
  const { data: skills } = await context.admin
    .from('gradebook_skills')
    .select('id')
    .eq('school_id', context.schoolId)
    .eq('class_id', id)
  const skillIds = (skills || []).map((s: { id: string }) => s.id)

  // 3. Cascading delete from gradebook_scores FIRST
  if (sessionIds.length > 0) {
    await context.admin
      .from('gradebook_scores')
      .delete()
      .in('session_id', sessionIds)
  }
  if (skillIds.length > 0) {
    await context.admin
      .from('gradebook_scores')
      .delete()
      .eq('school_id', context.schoolId)
      .in('skill_id', skillIds)
  }
  await context.admin
    .from('gradebook_scores')
    .delete()
    .eq('school_id', context.schoolId)
    .eq('class_id', id)

  // 4. Delete from gradebook_skills
  const { error: skillsDeleteError } = await context.admin
    .from('gradebook_skills')
    .delete()
    .eq('school_id', context.schoolId)
    .eq('class_id', id)
  if (skillsDeleteError) {
    console.warn('[delete class] Failed to delete gradebook_skills:', skillsDeleteError)
  }

  // 5. If sessionIds.length > 0, delete learning session children and sessions
  if (sessionIds.length > 0) {
    await context.admin.from('learning_session_history').delete().in('session_id', sessionIds)
    await context.admin.from('learning_work').delete().in('session_id', sessionIds)
    await context.admin.from('learning_records').delete().in('session_id', sessionIds)
    await context.admin.from('family_learning_updates').delete().in('session_id', sessionIds)
    await context.admin.from('learning_files').delete().in('session_id', sessionIds)
    await context.admin.from('assignments').update({ session_id: null }).in('session_id', sessionIds)
    await context.admin.from('learning_sessions').delete().in('id', sessionIds).eq('school_id', context.schoolId)
  }

  // 6. Clean up other dependent class records
  await context.admin.from('school_class_history').delete().eq('school_id', context.schoolId).eq('class_id', id)
  await context.admin.from('class_materials').delete().eq('class_id', id)
  await context.admin.from('weekly_themes').delete().eq('school_id', context.schoolId).eq('class_id', id)
  await context.admin.from('whiteboard_boards').delete().eq('school_id', context.schoolId).eq('class_id', id)
  await context.admin.from('newsletters').delete().eq('school_id', context.schoolId).eq('class_id', id)
  await context.admin.from('announcements').delete().eq('class_id', id)
  await context.admin.from('daily_feed').delete().eq('class_id', id)
  await context.admin.from('assignments').update({ class_id: null }).eq('class_id', id)
  await context.admin.from('messages').update({ class_id: null }).eq('class_id', id)

  // 7. Delete the class from school_classes
  const { error: deleteError } = await context.admin
    .from('school_classes')
    .delete()
    .eq('school_id', context.schoolId)
    .eq('id', id)

  if (deleteError) {
    console.error('[delete class] Failed to delete school_classes:', deleteError)
    return NextResponse.json(
      { error: deleteError.message || 'Failed to delete class.' },
      { status: 500 }
    )
  }

  return NextResponse.json({ success: true, deletedId: id }, { status: 200 })
}
