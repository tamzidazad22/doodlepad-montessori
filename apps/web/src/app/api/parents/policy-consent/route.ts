import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { getUserRole } from '@/lib/auth/roles'
import { getParentFamilyIds } from '@/lib/families-server'

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}))
  const policyVersion = typeof body.policy_version === 'string' ? body.policy_version : 'v1'

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (getUserRole(user) !== 'parent') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const admin = createAdminClient()
  const familyIds = await getParentFamilyIds(admin, user.id)
  if (!familyIds.length) return NextResponse.json({ error: 'No family found' }, { status: 404 })

  const now = new Date().toISOString()
  const { error } = await admin
    .from('families')
    .update({
      policies_consented_at: now,
      policies_consented_by: user.email ?? user.id,
      policies_consent_details: {
        policy_version: policyVersion,
        ip: req.headers.get('x-forwarded-for') ?? null,
      },
    })
    .in('id', familyIds)

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true, consented_at: now })
}
