import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getUserRole } from '@/lib/auth/roles'
import { getPrimarySchoolIdForUser, getSchoolIdsForUser } from '@/lib/school-context'

function cleanFields(value: unknown) {
  if (!Array.isArray(value)) return []
  return value.map((field) => String(field).trim()).filter(Boolean)
}

export async function GET() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const role = getUserRole(user)
  if (role !== 'operator' && role !== 'parent') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const admin = createAdminClient()

  if (role === 'operator') {
    const schoolId = await getPrimarySchoolIdForUser(user, role)
    if (!schoolId) return NextResponse.json({ forms: [] })

    const { data, error } = await admin
      .from('forms')
      .select('*, form_responses(*)')
      .eq('school_id', schoolId)
      .order('created_at', { ascending: false })

    if (error) return NextResponse.json({ forms: [] })
    return NextResponse.json({ forms: data || [] })
  }

  const schoolIds = await getSchoolIdsForUser(user, role)
  if (!user.email || schoolIds.length === 0) return NextResponse.json({ forms: [] })

  const { data, error } = await admin
    .from('forms')
    .select('*, form_responses(*)')
    .in('school_id', schoolIds)
    .eq('status', 'published')
    .order('created_at', { ascending: false })

  if (error) return NextResponse.json({ forms: [] })

  const forms = (data || []).map((form) => ({
    ...form,
    form_responses: (form.form_responses || []).filter(
      (response: { parent_email?: string }) =>
        response.parent_email?.toLowerCase() === user.email?.toLowerCase(),
    ),
  }))

  return NextResponse.json({ forms })
}

export async function POST(req: NextRequest) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const role = getUserRole(user)
  const admin = createAdminClient()
  const body = await req.json()

  if (role === 'operator') {
    const schoolId = await getPrimarySchoolIdForUser(user, role)
    if (!schoolId) return NextResponse.json({ error: 'School not linked' }, { status: 400 })

    const title = String(body.title || '').trim()
    if (!title) return NextResponse.json({ error: 'Form title is required.' }, { status: 400 })

    const { data, error } = await admin
      .from('forms')
      .insert({
        school_id: schoolId,
        title,
        description: String(body.description || '').trim() || null,
        fields: cleanFields(body.fields),
        audience: body.audience === 'all' ? 'all' : 'parents',
        status: body.status === 'draft' ? 'draft' : 'published',
        created_by: user.id,
      })
      .select('*, form_responses(*)')
      .single()

    if (error) return NextResponse.json({ error: error.message }, { status: 400 })
    return NextResponse.json({ form: data })
  }

  if (role === 'parent') {
    if (!user.email)
      return NextResponse.json({ error: 'Parent email is required.' }, { status: 400 })

    const formId = String(body.formId || '').trim()
    if (!formId) return NextResponse.json({ error: 'Form is required.' }, { status: 400 })

    const schoolIds = await getSchoolIdsForUser(user, role)
    if (schoolIds.length === 0)
      return NextResponse.json({ error: 'School not linked' }, { status: 400 })

    const { data: form } = await admin
      .from('forms')
      .select('id, school_id, status')
      .eq('id', formId)
      .eq('status', 'published')
      .in('school_id', schoolIds)
      .maybeSingle()

    if (!form) return NextResponse.json({ error: 'Form not found.' }, { status: 404 })

    if (body.studentId) {
      const { data: link } = await admin
        .from('student_guardians')
        .select('student_id')
        .eq('student_id', body.studentId)
        .eq('user_id', user.id)
        .eq('school_id', form.school_id)
        .maybeSingle()
      const { data: child } = link
        ? await admin
            .from('students')
            .select('id')
            .eq('id', body.studentId)
            .eq('status', 'active')
            .maybeSingle()
        : { data: null }
      if (!child)
        return NextResponse.json(
          { error: 'Choose one of your learners in this school.' },
          { status: 403 },
        )
    }
    const { data, error } = await admin
      .from('form_responses')
      .upsert(
        {
          form_id: form.id,
          school_id: form.school_id,
          student_id: body.studentId || null,
          parent_email: user.email,
          answers: body.answers && typeof body.answers === 'object' ? body.answers : {},
        },
        { onConflict: 'form_id,parent_email' },
      )
      .select('*')
      .single()

    if (error) return NextResponse.json({ error: error.message }, { status: 400 })
    return NextResponse.json({ response: data })
  }

  return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
}

export async function DELETE(req: NextRequest) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const role = getUserRole(user)
  if (role !== 'operator') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const schoolId = await getPrimarySchoolIdForUser(user, role)
  if (!schoolId) return NextResponse.json({ error: 'School not linked' }, { status: 400 })

  const { searchParams } = new URL(req.url)
  const id = searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'Missing form id.' }, { status: 400 })

  const { error } = await createAdminClient()
    .from('forms')
    .delete()
    .eq('id', id)
    .eq('school_id', schoolId)

  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  return NextResponse.json({ success: true })
}
