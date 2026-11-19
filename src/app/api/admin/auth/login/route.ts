import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { isPlatformAdmin } from '@/lib/admin-access'

export async function POST(req: NextRequest) {
  const { email, password } = await req.json()
  if (!email || !password) {
    return NextResponse.json({ error: 'Email and password are required.' }, { status: 400 })
  }

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  )

  const { data, error } = await supabase.auth.signInWithPassword({ email, password })
  if (error || !data.user || !data.session) {
    return NextResponse.json({ error: "That email or password didn't work." }, { status: 401 })
  }

  if (!isPlatformAdmin(data.user)) {
    return NextResponse.json({ error: 'This account does not have admin access.' }, { status: 403 })
  }

  const isSuper =
    data.user.app_metadata?.role === 'super_admin' ||
    (process.env.SUPER_ADMIN_EMAILS ?? 'tamzidazad1@gmail.com')
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .includes((data.user.email ?? '').toLowerCase())

  const res = NextResponse.json({
    success: true,
    role: isSuper ? 'super_admin' : 'admin',
    email: data.user.email,
  })

  // Store access_token in isolated cookie — never touches sb-* cookies
  res.cookies.set('dp_admin_token', data.session.access_token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60, // 1 hour
  })

  return res
}
