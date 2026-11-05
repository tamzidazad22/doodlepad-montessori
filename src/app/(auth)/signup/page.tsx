'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Logo } from '@/components/brand/Logo'

export default function SignupPage() {
  const router = useRouter()
  const [schoolName, setSchoolName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [confirmationSent, setConfirmationSent] = useState(false)

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')

    const supabase = createClient()

    const { data, error: signupError } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { school_name: schoolName, role: 'operator' },
        emailRedirectTo: window.location.origin + '/auth/callback',
      },
    })

    if (signupError) {
      setError(signupError.message)
      setLoading(false)
      return
    }

    if (data.session) {
      router.push('/getting-started')
      router.refresh()
    } else {
      setConfirmationSent(true)
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#fbfaf7] flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="inline-flex items-center mb-2">
            <Logo height={40} />
          </div>
          <p className="text-[var(--slate)] text-sm">Set up your Doodlepad Microschool</p>
        </div>

        <div className="bg-white rounded-2xl p-8 shadow-sm border border-[var(--line)]">
          <div className="mb-6">
            <div className="inline-flex items-center gap-2 bg-[var(--emerald-tint)] text-[var(--emerald-dark)] text-xs font-semibold px-3 py-1 rounded-full mb-3">
              Your whole school, in one place
            </div>
            <h1 className="text-xl font-bold text-gray-900 mb-1">Create your account</h1>
            <p className="text-sm text-gray-500">Create your account, then set up your school. <Link href="/pricing" className="underline">View pricing</Link></p>
          </div>

          {confirmationSent && (
            <p role="status" className="mb-5 rounded-lg bg-emerald-50 p-4 text-sm text-emerald-900">
              Check your email to confirm your account, then sign in to set up your school. If you
              already have an account, sign in instead.
            </p>
          )}
          <form onSubmit={handleSignup} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                School / Microschool Name
              </label>
              <Input
                type="text"
                placeholder="e.g. Dawahnet Microschool"
                value={schoolName}
                onChange={(e) => setSchoolName(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
              <Input
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Password</label>
              <Input
                type="password"
                placeholder="Min. 8 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={8}
                required
              />
            </div>

            {error && (
              <div className="rounded-lg bg-red-50 border border-red-100 px-4 py-3 text-sm text-red-600">
                {error}
              </div>
            )}

            <Button type="submit" className="w-full" size="lg" disabled={loading}>
              {loading ? 'Setting up your school...' : 'Create school account'}
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-gray-500">
            Already have an account?{' '}
            <Link href="/login" className="text-[var(--emerald-dark)] font-medium hover:underline">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  )
}
