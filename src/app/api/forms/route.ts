import { getParentChildIds } from '@/lib/families-server'
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getUserRole } from '@/lib/auth/roles'
import { loadSchoolForms } from '@/lib/forms-server'
import { getPrimarySchoolIdForUser, getSchoolIdsForUser } from '@/lib/school-context'
import { applyMissingInfoSubmission } from '@/lib/missing-information-server'

function cleanFields(value: unknown) {
  if (!Array.isArray(value)) return []
  return value
    .map((field) => {
      if (typeof field === 'string') {
        const trimmed = field.trim()
        return trimmed || null
      }
      if (field && typeof field === 'object' && 'label' in field) {
        const item = field as {
          id?: unknown
          label?: unknown
          type?: unknown
          required?: unknown
          options?: unknown
        }
        const label = String(item.label || '').trim()
        if (!label) return null
        return {
          id: typeof item.id === 'string' && item.id.trim() ? item.id.trim() : undefined,
          label,
          type: typeof item.type === 'string' && item.type.trim() ? item.type.trim() : 'text',
          required: item.required !== false,
          options: Array.isArray(item.options)
            ? item.options.map((opt) => String(opt).trim()).filter(Boolean)
            : undefined,
        }
      }
      return null
    })
    .filter(Boolean)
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

    return NextResponse.json({ forms: await loadSchoolForms(admin, schoolId) })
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
      // Only the family's admitted children: one still waiting on the admission fee is not a learner yet.
      const childIds = await getParentChildIds(admin, user.id)
      const { data: child } = childIds.includes(body.studentId)
        ? await admin
            .from('students')
            .select('id')
            .eq('id', body.studentId)
            .eq('school_id', form.school_id)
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

    if (body.studentId && body.answers && typeof body.answers === 'object') {
      try {
        await applyMissingInfoSubmission(
          admin,
          form.school_id,
          body.studentId,
          body.answers as Record<string, unknown>,
        )
      } catch (applyErr) {
        console.error('Failed to auto-populate missing information:', applyErr)
      }
    }

    return NextResponse.json({ response: data })
  }

  return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
}

export async function PATCH(req: NextRequest) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const role = getUserRole(user)
  if (role !== 'operator') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const admin = createAdminClient()
  const schoolId = await getPrimarySchoolIdForUser(user, role)
  if (!schoolId) return NextResponse.json({ error: 'School not linked' }, { status: 400 })

  const body = await req.json()
  const formId = String(body.id || body.formId || '').trim()
  if (!formId) return NextResponse.json({ error: 'Form ID is required.' }, { status: 400 })

  const title = String(body.title || '').trim()
  if (!title) return NextResponse.json({ error: 'Form title is required.' }, { status: 400 })

  const fields = cleanFields(body.fields)

  const { data, error } = await admin
    .from('forms')
    .update({
      title,
      description: String(body.description || '').trim() || null,
      fields,
      audience: body.audience === 'all' ? 'all' : 'parents',
      status: body.status === 'draft' ? 'draft' : 'published',
      updated_at: new Date().toISOString(),
    })
    .eq('id', formId)
    .eq('school_id', schoolId)
    .select('*, form_responses(*)')
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  return NextResponse.json({ form: data })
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
