import { NextRequest, NextResponse } from 'next/server'
import { getClassesContext } from '@/lib/classes-server'
import { validateClass } from '@/lib/classes'
import { isUuid } from '@/lib/curriculum'
import { isMissingColumn } from '@/lib/admission-access'

const FULL_COLUMNS =
  'id, name, grouping, grade_notes, archived, student_ids, guide_ids, assignments, custom_subjects, materials, program_id, version, updated_at'
const FALLBACK_COLUMNS =
  'id, name, grouping, grade_notes, archived, student_ids, guide_ids, assignments, version, updated_at'

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const context = await getClassesContext()
  if ('error' in context) return NextResponse.json({ error: context.error }, { status: context.status })
  const { id } = await params
  if (!isUuid(id)) return NextResponse.json({ error: 'Valid class ID is required.' }, { status: 400 })

  let res = await context.admin
    .from('school_classes')
    .select(FULL_COLUMNS)
    .eq('school_id', context.schoolId)
    .eq('id', id)
    .maybeSingle()

  if (res.error && isMissingColumn(res.error)) {
    res = await context.admin
      .from('school_classes')
      .select(FALLBACK_COLUMNS)
      .eq('school_id', context.schoolId)
      .eq('id', id)
      .maybeSingle()
  }

  if (res.error) return NextResponse.json({ error: 'Failed to load class.' }, { status: 500 })
  if (!res.data) return NextResponse.json({ error: 'Class not found.' }, { status: 404 })

  return NextResponse.json({ schoolClass: res.data })
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const context = await getClassesContext()
  if ('error' in context) return NextResponse.json({ error: context.error }, { status: context.status })
  const { id } = await params
  if (!isUuid(id)) return NextResponse.json({ error: 'Valid class ID is required.' }, { status: 400 })

  let body: any
  let payload: any
  try {
    body = await req.json()
    payload = validateClass({ ...body, id })
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'Check the class form.' },
      { status: 400 },
    )
  }

  if (payload.student_ids && payload.student_ids.length > 0) {
    const { data: waiting } = await context.admin
      .from('students')
      .select('id')
      .eq('school_id', context.schoolId)
      .in('id', payload.student_ids)
      .eq('admission_status', 'pending_payment')
    if (waiting?.length) {
      return NextResponse.json(
        {
          error:
            'Some of these children have not completed admission yet. Remove them from the class, or admit them first.',
        },
        { status: 400 },
      )
    }
  }

  const version = typeof body.version === 'number' ? body.version : undefined
  let query = context.admin
    .from('school_classes')
    .update(payload)
    .eq('school_id', context.schoolId)
    .eq('id', id)

  if (version !== undefined && Number.isSafeInteger(version) && version >= 1) {
    query = query.eq('version', version)
  }

  let result = await query.select(FULL_COLUMNS).maybeSingle()

  if (result.error && isMissingColumn(result.error)) {
    const { custom_subjects, materials, program_id, ...fallbackPayload } = payload
    let fallbackQuery = context.admin
      .from('school_classes')
      .update(fallbackPayload)
      .eq('school_id', context.schoolId)
      .eq('id', id)
    if (version !== undefined && Number.isSafeInteger(version) && version >= 1) {
      fallbackQuery = fallbackQuery.eq('version', version)
    }
    result = await fallbackQuery.select(FALLBACK_COLUMNS).maybeSingle()
  }

  const { data, error } = result
  if (error) {
    console.error('[patch class error]', error)
    const message =
      error.code === '23505'
        ? 'A class with that name already exists. Choose another name.'
        : error.code === '23514'
          ? 'Check students, teachers and subject assignments. Choose people and curricula from your school, with one curriculum per subject and valid starting units.'
          : ['42P01', 'PGRST205'].includes(error.code)
            ? 'Classes are not available yet. Please contact your school administrator.'
            : 'Your class could not be saved. Please try again.'
    return NextResponse.json(
      { error: message },
      { status: error.code === '23505' ? 409 : error.code === '23514' ? 400 : 503 },
    )
  }

  if (!data) {
    return NextResponse.json(
      { error: 'This class changed in another window. Copy your edits before refreshing.' },
      { status: 409 },
    )
  }

  const finalClass = {
    ...data,
    custom_subjects: data.custom_subjects || payload.custom_subjects || [],
    materials: data.materials || payload.materials || [],
  }

  return NextResponse.json({ schoolClass: finalClass }, { status: 200 })
}
