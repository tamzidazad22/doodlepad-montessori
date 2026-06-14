import { createClient } from '@supabase/supabase-js'

// Admin client using service role key — bypasses RLS, has full access
export function createAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  )
}

// Only these emails can access the admin panel
export const ADMIN_EMAILS = ['tamzidazad1@gmail.com', 'tazad22@gmail.com']
