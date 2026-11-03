'use client'

import { Suspense, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import Image from 'next/image'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import { loginIdentifierToEmail } from '@/lib/auth/student-login'

// One-click demo sign-in is opt-in per deployment: set NEXT_PUBLIC_DEMO_LOGIN=true and
// NEXT_PUBLIC_DEMO_PASSWORD. Both are inlined at build time, so redeploy after changing them.
const DEMO_PASSWORD = process.env.NEXT_PUBLIC_DEMO_PASSWORD

const DEMO_ACCOUNTS = [
  { label: 'Operator', email: 'operator@doodlepad.demo', accent: 'var(--role-operator)' },
  { label: 'Guide', email: 'guide@doodlepad.demo', accent: 'var(--role-guide)' },
  { label: 'Parent', email: 'parent@doodlepad.demo', accent: 'var(--role-parent)' },
  { label: 'Student', email: 'student@doodlepad.demo', accent: 'var(--role-student)' },
]

function LoginContent() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [demoPending, setDemoPending] = useState('')
  const params = useSearchParams()
  const showDemo = process.env.NEXT_PUBLIC_DEMO_LOGIN === 'true' && Boolean(DEMO_PASSWORD)
  const confirmationFailed = params.get('confirmation') === 'failed'
  // Only follow same-site paths, so a crafted link cannot send people elsewhere after sign-in.
  const nextParam = params.get('next')
  const next = nextParam && /^\/(?![/\\])/.test(nextParam) ? nextParam : null

  const signInAs = async (demoEmail: string) => {
    if (!DEMO_PASSWORD) return
    setDemoPending(demoEmail)
    setError('')

    const supabase = createClient()
    const { data, error } = await supabase.auth.signInWithPassword({
      email: demoEmail,
      password: DEMO_PASSWORD,
    })

    if (error) {
      setError(error.message)
      setDemoPending('')
      return
    }

    router.push(getRoleHomePath(getUserRole(data.user)))
    router.refresh()
  }

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')

    const supabase = createClient()
    const { data, error } = await supabase.auth.signInWithPassword({
      email: loginIdentifierToEmail(email),
      password,
    })

    if (error) {
      setError(error.message)
      setLoading(false)
    } else {
      router.push(next ?? getRoleHomePath(getUserRole(data.user)))
      router.refresh()
    }
  }

  return (
    <div className="min-h-screen bg-[#fbfaf7] flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center mb-2">
            <Image src="/logo.png" alt="Doodlepad" width={200} height={58} />
          </div>
          <p className="text-gray-500 text-sm">Operating System for Microschools</p>
        </div>

        {/* Card */}
        <div className="bg-white rounded-2xl p-8 shadow-sm border border-[var(--line)]">
          <h1 className="text-xl font-bold text-gray-900 mb-1">Welcome back</h1>
          <p className="text-sm text-gray-500 mb-6">Sign in to your Doodlepad account</p>

          {confirmationFailed && (
            <p role="alert" className="mb-4 rounded-lg bg-amber-50 p-3 text-sm">
              Your confirmation link could not be completed. Open it in the browser where you signed
              up, or sign in if your email is already verified.
            </p>
          )}
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Email or username
              </label>
              <Input
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-sm font-medium text-gray-700">Password</label>
                <Link
                  href="/forgot-password"
                  className="text-xs text-[var(--emerald-dark)] hover:underline"
                >
                  Forgot password?
                </Link>
              </div>
              <Input
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>

            {error && (
              <div className="rounded-lg bg-red-50 border border-red-100 px-4 py-3 text-sm text-red-600">
                {error}
              </div>
            )}

            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? 'Signing in...' : 'Sign In'}
            </Button>
          </form>

          {showDemo && (
            <div className="mt-6 pt-6 border-t border-[var(--line)]">
              <p className="text-xs font-medium text-gray-500 mb-3">
                Sign in to the demo school as
              </p>
              <div className="grid grid-cols-2 gap-2">
                {DEMO_ACCOUNTS.map((account) => (
                  <button
                    key={account.email}
                    type="button"
                    onClick={() => signInAs(account.email)}
                    disabled={Boolean(demoPending) || loading}
                    className="flex items-center gap-2 rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm font-medium text-gray-700 transition-colors hover:bg-[var(--bg-soft)] disabled:opacity-50"
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: account.accent }}
                      aria-hidden
                    />
                    {demoPending === account.email ? 'Signing in...' : account.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <p className="mt-6 text-center text-sm text-gray-500">
            Don&apos;t have an account?{' '}
            <Link href="/signup" className="text-[var(--emerald-dark)] font-medium hover:underline">
              Start your free pilot
            </Link>
          </p>
          <p className="mt-4 text-center text-sm text-slate-500">
            Parent or student?{' '}
            <Link className="underline" href="/join">
              Join your school
            </Link>
          </p>
        </div>
      </div>
    </div>
  )
}

export default function LoginPage() {
  return (
    <Suspense fallback={<p className="p-8 text-sm text-slate-500">Loading sign in…</p>}>
      <LoginContent />
    </Suspense>
  )
}
