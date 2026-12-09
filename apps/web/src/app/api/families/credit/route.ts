import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getUserRole } from '@/lib/auth/roles'
import { getParentFamilyIds } from '@/lib/families-server'
import { loadCreditAccounts } from '@/lib/family-credit-server'

export async function GET() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Sign in to continue.' }, { status: 401 })
  if (getUserRole(user) !== 'parent')
    return NextResponse.json({ error: 'Only parents can view these balances.' }, { status: 403 })

  const admin = createAdminClient()
  try {
    const familyIds = await getParentFamilyIds(admin, user.id)
    const { accounts, error } = await loadCreditAccounts(admin, familyIds)
    if (error) throw error
    return NextResponse.json({ accounts })
  } catch {
    return NextResponse.json({ error: 'The credit balance could not be loaded.' }, { status: 503 })
  }
}
