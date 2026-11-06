'use client'

import { useState, useCallback, useEffect, type FormEvent } from 'react'
import Link from 'next/link'
import { Shield, ArrowLeft, RefreshCw, Users, GraduationCap, UsersRound, LogOut } from 'lucide-react'
import { formatDistanceToNow } from 'date-fns'
import { createClient } from '@/lib/supabase/client'

interface School {
  id: string
  name: string
  philosophy: string | null
  created_at: string
  operator_email: string | null
  students: number
  activeStudents: number
  teachers: number
  families: number
}

export default function SchoolsPage() {
  const [access, setAccess] = useState<'checking' | 'allowed' | 'signin' | 'denied'>('checking')
  const [schools, setSchools] = useState<School[]>([])
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [signingIn, setSigningIn] = useState(false)
  const [signInError, setSignInError] = useState('')

  const applySchools = useCallback((status: number, data: { schools?: School[] }) => {
    if (status === 401) setAccess('signin')
    else if (status === 403) setAccess('denied')
    else {
      setSchools(data.schools || [])
      setAccess('allowed')
    }
  }, [])

  const fetchSchools = useCallback(
    () =>
      fetch('/api/admin/schools').then(async (res) =>
        applySchools(res.status, res.ok ? await res.json() : {}),
      ),
    [applySchools],
  )

  useEffect(() => {
    fetchSchools()
  }, [fetchSchools])

  const handleSignIn = async (e: FormEvent) => {
    e.preventDefault()
    setSigningIn(true)
    setSignInError('')
    const supabase = createClient()
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (error) {
      setSignInError("That email or password didn't work.")
      setSigningIn(false)
      return
    }
    setSigningIn(false)
    setAccess('checking')
    fetchSchools()
  }

  const handleSignOut = async () => {
    const supabase = createClient()
    await supabase.auth.signOut()
    setSchools([])
    setEmail('')
    setPassword('')
    setAccess('signin')
  }

  if (access !== 'allowed') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-[#0F172A] to-[#1B2A4A] p-4">
        <div className="w-full max-w-sm">
          <div className="mb-8 text-center">
            <div className="mb-3 inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-[#10B981]">
              <Shield className="h-7 w-7 text-white" />
            </div>
            <h1 className="text-2xl font-bold text-white">Admin</h1>
            <p className="mt-1 text-sm text-white/50">Internal · company access only</p>
          </div>
          <div className="rounded-2xl bg-white p-8 shadow-2xl">
            {access === 'checking' && (
              <p role="status" className="text-center text-sm text-[#64748B]">Checking access…</p>
            )}
            {access === 'signin' && (
              <form onSubmit={handleSignIn} className="space-y-4">
                <div>
                  <label htmlFor="admin-email" className="block text-sm font-semibold text-[#0F172A]">Email</label>
                  <input id="admin-email" type="email" autoComplete="username" value={email}
                    onChange={(e) => setEmail(e.target.value)} required
                    className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm text-[#0F172A] outline-none focus:border-[#10B981]" />
                </div>
                <div>
                  <label htmlFor="admin-password" className="block text-sm font-semibold text-[#0F172A]">Password</label>
                  <input id="admin-password" type="password" autoComplete="current-password" value={password}
                    onChange={(e) => setPassword(e.target.value)} required
                    className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm text-[#0F172A] outline-none focus:border-[#10B981]" />
                </div>
                {signInError && <p role="alert" className="text-sm text-red-600">{signInError}</p>}
                <button type="submit" disabled={signingIn}
                  className="w-full rounded-lg bg-[#0F172A] py-2.5 text-sm font-bold text-white transition hover:bg-[#1B2A4A] disabled:opacity-60">
                  {signingIn ? 'Signing in…' : 'Sign in'}
                </button>
              </form>
            )}
            {access === 'denied' && (
              <p role="alert" className="text-center text-sm text-[#64748B]">
                This account doesn&rsquo;t have admin access.{' '}
                <Link href="/dashboard" className="font-medium text-[#10B981] hover:underline">Back to the app</Link>
              </p>
            )}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      <header className="bg-[#0F172A] px-6 py-4 sm:px-8">
        <div className="mx-auto flex max-w-6xl items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#10B981]">
              <Shield className="h-4 w-4 text-white" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-white">Schools</h1>
              <p className="text-xs text-white/50">{schools.length} client{schools.length === 1 ? '' : 's'}</p>
            </div>
          </div>
          <div className="flex items-center gap-5">
            <button onClick={fetchSchools} className="flex items-center gap-1.5 text-sm font-semibold text-white/70 hover:text-white">
              <RefreshCw className="h-4 w-4" /> Refresh
            </button>
            <Link href="/admin/pilot-requests" className="text-sm font-semibold text-white/70 hover:text-white">Pilot requests</Link>
            <Link href="/admin" className="flex items-center gap-1.5 text-sm font-semibold text-white/70 hover:text-white">
              <ArrowLeft className="h-4 w-4" /> Users
            </Link>
            <button onClick={handleSignOut} className="flex items-center gap-1.5 text-sm font-semibold text-white/70 hover:text-white">
              <LogOut className="h-4 w-4" /> Sign out
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-6 py-8 sm:px-8">
        {schools.length === 0 ? (
          <div className="rounded-[13px] border border-[#E2E8F0] bg-white p-12 text-center text-sm text-[#64748B]">
            No schools yet.
          </div>
        ) : (
          <div className="divide-y divide-[#E2E8F0] overflow-hidden rounded-[13px] border border-[#E2E8F0] bg-white">
            {schools.map((s) => (
              <article
                key={s.id}
                className="flex flex-col gap-3 px-5 py-4 lg:flex-row lg:items-center lg:justify-between lg:gap-6"
              >
                <div className="min-w-0 lg:flex-1">
                  <div className="flex items-baseline gap-2">
                    <h2 className="truncate text-base font-bold text-[#0F172A]">{s.name}</h2>
                    {s.philosophy && (
                      <span className="shrink-0 text-xs capitalize text-[#94A3B8]">{s.philosophy}</span>
                    )}
                  </div>
                  <p className="mt-0.5 truncate text-sm text-[#64748B]">
                    {s.operator_email ? (
                      <a href={`mailto:${s.operator_email}`} className="text-[#0E9E72] hover:underline">{s.operator_email}</a>
                    ) : (
                      <span className="italic text-[#94A3B8]">unassigned</span>
                    )}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-x-5 gap-y-1 text-sm text-[#64748B]">
                  <span className="inline-flex items-center gap-1.5">
                    <GraduationCap className="h-4 w-4 text-[#94A3B8]" />
                    <strong className="font-semibold text-[#0F172A]">{s.activeStudents}</strong>
                    {s.students > s.activeStudents ? `/${s.students}` : ''} students
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Users className="h-4 w-4 text-[#94A3B8]" />
                    <strong className="font-semibold text-[#0F172A]">{s.teachers}</strong> teachers
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <UsersRound className="h-4 w-4 text-[#94A3B8]" />
                    <strong className="font-semibold text-[#0F172A]">{s.families}</strong> families
                  </span>
                  <span className="w-28 shrink-0 text-right text-xs text-[#94A3B8]">
                    {formatDistanceToNow(new Date(s.created_at), { addSuffix: true })}
                  </span>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
