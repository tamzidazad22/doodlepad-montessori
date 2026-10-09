'use client'
import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
export default function JoinPage() {
  const [role, setRole] = useState<'parent' | 'student'>('parent'),
    [email, setEmail] = useState(''),
    [password, setPassword] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [sent, setSent] = useState(false)
  const router = useRouter()
  return (
    <main className="flex min-h-screen items-center justify-center bg-[var(--bg)] p-5">
      <section className="w-full max-w-md rounded-[13px] border border-[var(--line)] bg-white p-7">
        <Link className="text-lg font-semibold text-[var(--navy)]" href="/">
          Doodlepad
        </Link>
        <h1 className="mt-6 text-2xl font-semibold">Join your school</h1>
        <p className="mt-3 text-sm leading-6 text-slate-500">
          Use the email your school has recorded for you. Your school controls which student records
          and learning updates you can see.
        </p>
        {sent ? (
          <div role="status" className="mt-6 space-y-4">
            <p className="text-sm leading-6">
              Check your email to confirm your account, then sign in. If you already have an
              account, sign in or reset your password.
            </p>
            <Link className="underline" href="/login">
              Go to sign in →
            </Link>
          </div>
        ) : (
          <form
            className="mt-6 space-y-4"
            onSubmit={async (e) => {
              e.preventDefault()
              setBusy(true)
              setError('')
              try {
                const db = createClient()
                const { data, error } = await db.auth.signUp({
                  email: email.trim().toLowerCase(),
                  password,
                  options: {
                    data: { role },
                    emailRedirectTo: window.location.origin + '/auth/callback',
                  },
                })
                if (error) throw error
                if (data.session) {
                  router.push(role === 'parent' ? '/parents' : '/student-home')
                  router.refresh()
                } else setSent(true)
              } catch (e) {
                setError(
                  e instanceof Error
                    ? e.message
                    : 'Your account could not be created. Please try again.',
                )
              } finally {
                setBusy(false)
              }
            }}
          >
            <label className="block text-sm font-medium" htmlFor="join-role">
              I am a
            </label>
            <select
              id="join-role"
              className="w-full rounded-lg border border-[var(--line)] p-2.5 text-sm"
              value={role}
              onChange={(e) => setRole(e.target.value as 'parent' | 'student')}
            >
              <option value="parent">Parent or guardian</option>
              <option value="student">Student</option>
            </select>
            <label className="block text-sm font-medium" htmlFor="join-email">
              Email
            </label>
            <Input
              id="join-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <label className="block text-sm font-medium" htmlFor="join-password">
              Password
            </label>
            <Input
              id="join-password"
              type="password"
              minLength={8}
              autoComplete="new-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            {error && (
              <p role="alert" className="text-sm text-red-700">
                {error}
              </p>
            )}
            <Button className="w-full" type="submit" disabled={busy}>
              {busy ? 'Creating account…' : 'Create account'}
            </Button>
          </form>
        )}
        <p className="mt-6 text-sm text-slate-500">
          Already registered?{' '}
          <Link className="underline" href="/login">
            Sign in
          </Link>
        </p>
        <p className="mt-3 text-sm text-slate-500">
          Guides use their school invitation.{' '}
          <Link className="underline" href="/signup">
            School operators start here
          </Link>
          .
        </p>
      </section>
    </main>
  )
}
