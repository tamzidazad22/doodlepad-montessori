import 'server-only'
import { cookies } from 'next/headers'
import { createClient as createSupabaseClient } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { ADMIN_EMAILS } from '@/lib/supabase/admin'

export const PRIMARY_SUPER_ADMIN_EMAIL = 'tamzidazad1@gmail.com'

export function superAdminEmails(): string[] {
  const configured = process.env.SUPER_ADMIN_EMAILS
  const list = configured ? configured.split(',') : [PRIMARY_SUPER_ADMIN_EMAIL]
  return list.map((email) => email.trim().toLowerCase()).filter(Boolean)
}

export function platformAdminEmails(): string[] {
  const configured = process.env.ADMIN_EMAILS
  const list = configured ? configured.split(',') : ADMIN_EMAILS
  return list.map((email) => email.trim().toLowerCase()).filter(Boolean)
}

export function isSuperAdmin(user: {
  email?: string | null
  app_metadata?: Record<string, unknown>
}): boolean {
  const email = (user.email || '').toLowerCase()
  if (superAdminEmails().includes(email)) return true
  if (user.app_metadata?.role === 'super_admin') return true
  return false
}

export function isPlatformAdmin(user: {
  email?: string | null
  app_metadata?: Record<string, unknown>
}): boolean {
  if (isSuperAdmin(user)) return true
  const email = (user.email || '').toLowerCase()
  if (platformAdminEmails().includes(email)) return true
  if (user.app_metadata?.role === 'admin') return true
  return false
}

async function getUserFromAdminToken(token: string) {
  const supabase = createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${token}` } },
    },
  )
  const { data, error } = await supabase.auth.getUser()
  if (error || !data.user) return null
  return data.user
}

export async function requirePlatformAdmin() {
  // Try isolated admin cookie first
  const cookieStore = await cookies()
  const adminToken = cookieStore.get('dp_admin_token')?.value

  if (adminToken) {
    const user = await getUserFromAdminToken(adminToken)
    if (user && user.email && user.email_confirmed_at && isPlatformAdmin(user)) {
      const isSuper = isSuperAdmin(user)
      return {
        user,
        isSuperAdmin: isSuper,
        role: isSuper ? ('super_admin' as const) : ('admin' as const),
      } as const
    }
    // Invalid or expired token — fall through to standard session check
  }

  // Fallback: check standard session (supports backward compat during transition)
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Sign in to continue.', status: 401 } as const
  if (!user.email || !user.email_confirmed_at || !isPlatformAdmin(user))
    return { error: 'Forbidden', status: 403 } as const

  const isSuper = isSuperAdmin(user)
  return {
    user,
    isSuperAdmin: isSuper,
    role: isSuper ? ('super_admin' as const) : ('admin' as const),
  } as const
}
