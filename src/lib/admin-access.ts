import 'server-only'
import { createClient } from '@/lib/supabase/server'
import { ADMIN_EMAILS } from '@/lib/supabase/admin'

// Comma-separated list in ADMIN_EMAILS overrides the built-in platform admins.
export function platformAdminEmails() {
  const configured = process.env.ADMIN_EMAILS
  const list = configured ? configured.split(',') : ADMIN_EMAILS
  return list.map((email) => email.trim().toLowerCase()).filter(Boolean)
}

export async function requirePlatformAdmin() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Sign in to continue.', status: 401 } as const
  if (
    !user.email ||
    !user.email_confirmed_at ||
    !platformAdminEmails().includes(user.email.toLowerCase())
  )
    return { error: 'Forbidden', status: 403 } as const
  return { user } as const
}
