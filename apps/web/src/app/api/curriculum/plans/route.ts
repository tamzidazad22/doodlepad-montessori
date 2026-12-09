import { NextRequest, NextResponse } from 'next/server'
import { getCurriculumContext, curriculumDatabaseError } from '@/lib/curriculum-server'
import { isUuid, validateCurriculum } from '@/lib/curriculum'

async function save(req: NextRequest, editing: boolean) {
  const context = await getCurriculumContext()
  if ('error' in context) return NextResponse.json({ error: context.error }, { status: context.status })
  let body, payload
  try { body = await req.json(); payload = validateCurriculum(body) }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : 'Check the curriculum form.' }, { status: 400 }) }
  if (editing && (!isUuid(body.id) || !Number.isSafeInteger(body.version) || body.version < 1)) return NextResponse.json({ error: 'Refresh this curriculum before editing.' }, { status: 400 })
  const { data: subject, error: subjectError } = await context.db.from('curriculum_subjects').select('id').eq('id', payload.subject_id).eq('school_id', context.schoolId).maybeSingle()
  if (subjectError) return NextResponse.json({ error: 'We could not check this subject. Try again.' }, { status: 503 })
  if (!subject) return NextResponse.json({ error: 'Choose a subject from your school.' }, { status: 400 })
  const query = editing
    ? context.db.from('curriculum_plans').update(payload).eq('id', body.id).eq('school_id', context.schoolId).eq('version', body.version)
    : context.db.from('curriculum_plans').insert({ ...payload, school_id: context.schoolId })
  const { data, error } = await query.select('id, subject_id, title, source_type, source_name, source_url, overview, goals, units, version, updated_at').maybeSingle()
  if (error) { const failure = curriculumDatabaseError(error); return NextResponse.json({ error: failure.error }, { status: failure.status }) }
  if (!data) return NextResponse.json({ error: 'This plan changed in another window or is no longer available. Copy your edits before refreshing.' }, { status: 409 })
  return NextResponse.json({ plan: data }, { status: editing ? 200 : 201 })
}
export const POST = (req: NextRequest) => save(req, false)
export const PATCH = (req: NextRequest) => save(req, true)
