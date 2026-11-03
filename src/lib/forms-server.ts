import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { SchoolForm } from '@/lib/forms'
import { attachResponders } from '@/lib/forms'

/** A school's forms with every response, who gave it, and which families have not answered yet. */
export async function loadSchoolForms(admin: SupabaseClient, schoolId: string) {
  const [formsRes, familiesRes] = await Promise.all([
    admin
      .from('forms')
      .select('*, form_responses(*)')
      .eq('school_id', schoolId)
      .order('created_at', { ascending: false }),
    admin.from('families').select('name,email').eq('school_id', schoolId).eq('status', 'active'),
  ])
  if (formsRes.error) return [] as SchoolForm[]
  return attachResponders((formsRes.data || []) as SchoolForm[], familiesRes.data || [])
}
