import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getUserRole } from '@/lib/auth/roles'

export async function POST(req: NextRequest) {
  const auth = await createClient()
  const {
    data: { user },
  } = await auth.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Sign in to set up classes.' }, { status: 401 })
  if (getUserRole(user) !== 'operator')
    return NextResponse.json({ error: 'Only operators can set up classes.' }, { status: 403 })
  try {
    const body = await req.json()
    if (!Number.isSafeInteger(body.count) || body.count < 1 || body.count > 50)
      return NextResponse.json({ error: 'Choose between 1 and 50 classes.' }, { status: 400 })
    const db = createAdminClient()
    const { data, error } = await db
      .from('schools')
      .update({ setup_class_count: body.count })
      .eq('operator_id', user.id)
      .select('setup_class_count')
      .maybeSingle()
    if (error) throw error
    if (!data) return NextResponse.json({ error: 'Set up your school first.' }, { status: 403 })
    return NextResponse.json({ count: data.setup_class_count })
  } catch {
    return NextResponse.json(
      { error: 'The class count could not be saved. Try again.' },
      { status: 503 },
    )
  }
}
