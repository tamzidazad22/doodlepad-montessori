import { NextResponse } from 'next/server'
import { getUserRole, isOperatorRole } from '@/lib/auth/roles'
import {
  mergeProgramFormConfig,
  normalizeProgramFormConfig,
  programFormConfigUpdateSchema,
} from '@/lib/program-form-builder'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'

type Context = { params: Promise<{ id: string }> }

const fail = (error: string, status: number) => NextResponse.json({ error }, { status })
const notFound = () => fail('Program not found.', 404)

export async function GET(_request: Request, { params }: Context) {
  try {
    const { id } = await params
    const admin = createAdminClient()
    const { data: program, error } = await admin
      .from('programs')
      .select('form_config')
      .eq('id', id)
      .eq('archived', false)
      .maybeSingle()

    if (error || !program) {
      return NextResponse.json({ form_config: normalizeProgramFormConfig(null) })
    }

    return NextResponse.json({ form_config: normalizeProgramFormConfig(program.form_config) })
  } catch {
    return NextResponse.json({ form_config: normalizeProgramFormConfig(null) })
  }
}

export async function PATCH(request: Request, { params }: Context) {
  const db = await createClient()
  const { data: { user } } = await db.auth.getUser()
  if (!user) return fail('Sign in to continue.', 401)

  const role = getUserRole(user)
  if (!isOperatorRole(role) && role !== 'teacher_guide') return notFound()

  const { id } = await params
  const admin = createAdminClient()
  const { data: program, error } = await admin
    .from('programs')
    .select('id, school_id, form_config, updated_at')
    .eq('id', id)
    .eq('archived', false)
    .maybeSingle()

  if (error && error.code !== '22P02') return fail('The form could not be loaded.', 500)
  if (!program) return notFound()

  const membership = await Promise.all([
    admin.from('schools')
      .select('id')
      .eq('id', program.school_id)
      .eq('operator_id', user.id)
      .maybeSingle(),
    admin.from('school_operators')
      .select('id')
      .eq('school_id', program.school_id)
      .eq('user_id', user.id)
      .eq('status', 'active')
      .limit(1)
      .maybeSingle(),
    admin.from('staff_members')
      .select('id')
      .eq('school_id', program.school_id)
      .eq('user_id', user.id)
      .eq('status', 'active')
      .limit(1)
      .maybeSingle(),
  ])
  if (!membership.some(({ data }) => data)) {
    if (membership.some(({ error }) => error)) return fail('School access could not be verified.', 503)
    return notFound()
  }

  const body = await request.json().catch(() => null)
  const input = body && typeof body === 'object' && 'form_config' in body ? body.form_config : body
  const parsed = programFormConfigUpdateSchema.safeParse(input)
  if (!parsed.success) return fail(parsed.error.issues[0].message, 400)

  const formConfig = mergeProgramFormConfig(normalizeProgramFormConfig(program.form_config), parsed.data)
  if (formConfig.deposit.enabled && formConfig.deposit.amount <= 0) {
    return fail('Enter a deposit amount greater than zero.', 400)
  }

  const { data: updated, error: updateError } = await admin
    .from('programs')
    .update({ form_config: formConfig, updated_at: new Date().toISOString() })
    .eq('id', program.id)
    .eq('school_id', program.school_id)
    .eq('archived', false)
    .eq('updated_at', program.updated_at)
    .select('form_config')
    .maybeSingle()

  if (updateError) return fail('The form could not be saved.', 500)
  if (!updated) return fail('This form has changed. Reload it before saving again.', 409)

  return NextResponse.json({ form_config: normalizeProgramFormConfig(updated.form_config) })
}

export const POST = PATCH
