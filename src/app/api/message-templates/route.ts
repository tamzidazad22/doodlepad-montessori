import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { requireOperatorSchool, requireTeacherOrOperatorSchool } from '@/lib/auth/operator'
import { getSchoolProfile } from '@/lib/school-profile'
import { isMissingTable, parseTemplate, type TemplateKind } from '@/lib/message-templates'

const COLUMNS = 'id,kind,name,title,body,audience'
const MAX_PER_SCHOOL = 100
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const NOT_READY = 'Saved templates are not available yet. The starter templates still work.'

const fail = (error: string, status: number) => NextResponse.json({ error }, { status })

/** The school's saved templates. While the table is missing this answers with an empty, unavailable list. */
export async function GET() {
  const access = await requireTeacherOrOperatorSchool()
  if ('error' in access) return fail(access.error, access.status)

  const admin = createAdminClient()
  const [{ data, error }, school] = await Promise.all([
    admin.from('message_templates').select(COLUMNS).eq('school_id', access.schoolId).order('name', { ascending: true }).limit(MAX_PER_SCHOOL),
    getSchoolProfile(admin, access.schoolId).catch(() => null),
  ])
  const schoolName = school?.name ?? ''
  if (isMissingTable(error)) return NextResponse.json({ templates: [], available: false, schoolName })
  if (error) return fail('Templates could not be loaded.', 503)
  return NextResponse.json({ templates: data ?? [], available: true, schoolName })
}

export async function POST(req: NextRequest) {
  const access = await requireTeacherOrOperatorSchool()
  if ('error' in access) return fail(access.error, access.status)

  const parsed = parseTemplate(await req.json().catch(() => null))
  if (!parsed.ok) return fail(parsed.error, 400)

  const admin = createAdminClient()
  const { count, error: countError } = await admin
    .from('message_templates')
    .select('id', { count: 'exact', head: true })
    .eq('school_id', access.schoolId)
  if (isMissingTable(countError)) return fail(NOT_READY, 503)
  if ((count ?? 0) >= MAX_PER_SCHOOL) return fail('You have reached the limit of saved templates. Delete one you no longer use.', 400)

  const { data, error } = await admin
    .from('message_templates')
    .insert({ ...parsed.value, school_id: access.schoolId, created_by: access.user.id })
    .select(COLUMNS)
    .single()
  if (isMissingTable(error)) return fail(NOT_READY, 503)
  if (error) return fail('The template could not be saved. Please try again.', 500)
  return NextResponse.json({ template: data })
}

/** Rename or edit a saved template. Its kind cannot change. */
export async function PATCH(req: NextRequest) {
  const access = await requireOperatorSchool()
  if ('error' in access) return fail(access.error, access.status)

  const id = new URL(req.url).searchParams.get('id')
  if (!id || !UUID.test(id)) return fail('Missing template.', 400)

  const admin = createAdminClient()
  const { data: existing, error: findError } = await admin
    .from('message_templates')
    .select('kind')
    .eq('id', id)
    .eq('school_id', access.schoolId)
    .maybeSingle()
  if (isMissingTable(findError)) return fail(NOT_READY, 503)
  if (findError) return fail('The template could not be saved. Please try again.', 500)
  if (!existing) return fail('Template not found.', 404)

  const parsed = parseTemplate(await req.json().catch(() => null), { partial: true, kind: existing.kind as TemplateKind })
  if (!parsed.ok) return fail(parsed.error, 400)
  if (Object.keys(parsed.value).length === 0) return fail('Nothing to change.', 400)

  const { data, error } = await admin
    .from('message_templates')
    .update({ ...parsed.value, updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('school_id', access.schoolId)
    .select(COLUMNS)
    .maybeSingle()
  if (error) return fail('The template could not be saved. Please try again.', 500)
  if (!data) return fail('Template not found.', 404)
  return NextResponse.json({ template: data })
}

export async function DELETE(req: NextRequest) {
  const access = await requireOperatorSchool()
  if ('error' in access) return fail(access.error, access.status)

  const id = new URL(req.url).searchParams.get('id')
  if (!id || !UUID.test(id)) return fail('Missing template.', 400)

  const { error } = await createAdminClient()
    .from('message_templates')
    .delete()
    .eq('id', id)
    .eq('school_id', access.schoolId)
  if (isMissingTable(error)) return fail(NOT_READY, 503)
  if (error) return fail('The template could not be deleted. Please try again.', 500)
  return NextResponse.json({ success: true })
}
