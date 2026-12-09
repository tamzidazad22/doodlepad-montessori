import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'

export async function loadCreditAccounts(admin: SupabaseClient, familyIds: string[]) {
  if (!familyIds.length) return { accounts: [], error: null }
  const { data, error } = await admin
    .from('family_credit_accounts')
    .select('family_id,school_id,currency,credit_balance,holding_balance,advance_balance')
    .in('family_id', familyIds)
    .order('currency')
  return { accounts: data ?? [], error }
}
