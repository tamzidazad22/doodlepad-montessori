import { NextRequest, NextResponse } from 'next/server'
import { getClassesContext } from '@/lib/classes-server'
import { validateClass } from '@/lib/classes'
import { isUuid } from '@/lib/curriculum'
import { isMissingColumn } from '@/lib/admission-access'

const FULL_COLUMNS =
  'id, name, grouping, grade_notes, archived, student_ids, guide_ids, assignments, custom_subjects, materials, version, updated_at'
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
    const { custom_subjects, materials, ...fallbackPayload } = payload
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
