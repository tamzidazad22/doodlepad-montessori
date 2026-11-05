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

function LoginContent() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const params = useSearchParams()
  const confirmationFailed = params.get('confirmation') === 'failed'
  // Only follow same-site paths, so a crafted link cannot send people elsewhere after sign-in.
  const nextParam = params.get('next')
  const next = nextParam && /^\/(?![/\\])/.test(nextParam) ? nextParam : null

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
                placeholder="Email or username"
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

          <p className="mt-6 text-center text-sm text-gray-500">
            Don&apos;t have an account?{' '}
            <Link href="/signup" className="text-[var(--emerald-dark)] font-medium hover:underline">
              Start your free pilot
            </Link>
          </p>
          <p className="mt-4 text-center text-sm text-slate-500">
            Teachers and parents join with the link their school sends them. Students sign in with the
            username a parent or the school set up.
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
