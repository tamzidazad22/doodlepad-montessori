import 'server-only'
import { cookies } from 'next/headers'
import { createClient as createSupabaseClient } from '@supabase/supabase-js'
import { ADMIN_EMAILS } from '@/lib/auth/constants'
import { createClient as createServerClient } from '@/lib/supabase/server'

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

type AdminCandidate = {
  email?: string | null
  email_confirmed_at?: string | null
  app_metadata?: Record<string, unknown>
}

// Env-listed admin emails only count once the address is confirmed; otherwise anyone who
// registers an unconfirmed account with that address would be treated as an admin.
function confirmedEmail(user: AdminCandidate): string {
  const confirmed = user.email_confirmed_at ?? (user as { confirmed_at?: unknown }).confirmed_at
  return confirmed ? (user.email || '').trim().toLowerCase() : ''
}

/** Email-only check for the login school picker. Never use it to grant access. */
export function isSuperAdminEmail(email: string | null | undefined): boolean {
  const value = (email || '').trim().toLowerCase()
  return Boolean(value) && superAdminEmails().includes(value)
}

/** Email-only check for the login school picker. Never use it to grant access. */
export function isPlatformAdminEmail(email: string | null | undefined): boolean {
  const value = (email || '').trim().toLowerCase()
  return Boolean(value) && (isSuperAdminEmail(value) || platformAdminEmails().includes(value))
}

export function isSuperAdmin(user: AdminCandidate): boolean {
  if (user.app_metadata?.role === 'super_admin') return true
  const email = confirmedEmail(user)
  return Boolean(email) && superAdminEmails().includes(email)
}

export function isPlatformAdmin(user: AdminCandidate): boolean {
  if (isSuperAdmin(user)) return true
  if (user.app_metadata?.role === 'admin') return true
  const email = confirmedEmail(user)
  return Boolean(email) && platformAdminEmails().includes(email)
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

async function getUserFromSession() {
  try {
    const supabase = await createServerClient()
    const { data, error } = await supabase.auth.getUser()
    if (error || !data.user) return null
    return data.user
  } catch {
    return null
  }
}

export async function requirePlatformAdmin() {
  const cookieStore = await cookies()
  const adminToken = cookieStore.get('dp_admin_token')?.value

  // Admins who signed in through /login have a regular Supabase session but no dp_admin_token.
  const user = adminToken
    ? await getUserFromAdminToken(adminToken)
    : await getUserFromSession()
  if (!user || !user.email || !user.email_confirmed_at) {
    return { error: 'Admin sign in required.', status: 401 } as const
  }
  if (!isPlatformAdmin(user)) {
    return { error: 'Forbidden', status: 403 } as const
  }

  const isSuper = isSuperAdmin(user)
  return {
    user,
    isSuperAdmin: isSuper,
    role: isSuper ? ('super_admin' as const) : ('admin' as const),
  } as const
}
