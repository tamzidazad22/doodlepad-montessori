import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { schoolLogoUrl } from '@/lib/school-settings'

export type SchoolProfile = {
  name: string
  contactEmail: string | null
  phone: string | null
  address: string | null
  website: string | null
  logoUrl: string | null
  paymentInstructions: string | null
}

const str = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim() : null)

/**
 * What families and emails should show about a school. Reads the newest columns first and falls
 * back to older ones, so pages keep working until the settings migrations have been applied.
 */
export async function getSchoolProfile(admin: SupabaseClient, schoolId: string): Promise<SchoolProfile> {
  const tiers = [
    'name,contact_email,phone,address,website,logo_path,payment_instructions',
    'name,payment_instructions',
    'name',
  ]
  let row: Record<string, unknown> = {}
  for (const columns of schoolId ? tiers : []) {
    const { data, error } = await admin.from('schools').select(columns).eq('id', schoolId).maybeSingle()
    if (!error) {
      row = (data ?? {}) as unknown as Record<string, unknown>
      break
    }
  }
  return {
    name: str(row.name) ?? '',
    contactEmail: str(row.contact_email),
    phone: str(row.phone),
    address: str(row.address),
    website: str(row.website),
    logoUrl: schoolLogoUrl(str(row.logo_path)),
    paymentInstructions: str(row.payment_instructions),
  }
}
