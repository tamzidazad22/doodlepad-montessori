import { NextRequest, NextResponse } from 'next/server'
import { getCurriculumContext, curriculumDatabaseError } from '@/lib/curriculum-server'
import { isUuid, validateSubject } from '@/lib/curriculum'

async function save(req: NextRequest, editing: boolean) {
  const context = await getCurriculumContext()
  if ('error' in context) return NextResponse.json({ error: context.error }, { status: context.status })
  let body, payload
  try { body = await req.json(); payload = validateSubject(body) }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : 'Check the subject name.' }, { status: 400 }) }
  if (editing && !isUuid(body.id)) return NextResponse.json({ error: 'Choose a valid subject.' }, { status: 400 })
  const query = editing
    ? context.db.from('curriculum_subjects').update(payload).eq('id', body.id).eq('school_id', context.schoolId)
    : context.db.from('curriculum_subjects').insert({ ...payload, school_id: context.schoolId })
  const { data, error } = await query.select('id, name').maybeSingle()
  if (error) { const failure = curriculumDatabaseError(error); return NextResponse.json({ error: failure.error }, { status: failure.status }) }
  if (!data) return NextResponse.json({ error: 'This subject is no longer available. Refresh and try again.' }, { status: 404 })
  return NextResponse.json({ subject: data }, { status: editing ? 200 : 201 })
}
export const POST = (req: NextRequest) => save(req, false)
export const PATCH = (req: NextRequest) => save(req, true)
