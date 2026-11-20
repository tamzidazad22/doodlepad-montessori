'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { getRoleHomePath } from '@/lib/auth/roles'

type Props = {
  token: string
  email: string
  role: 'teacher_guide' | 'parent' | 'operator'
  schoolName: string
  signedInEmail: string | null
  hasAccount?: boolean
}

export default function JoinForm({ token, email, role, schoolName, signedInEmail, hasAccount = false }: Props) {
  const router = useRouter()
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const roleLabel = role === 'teacher_guide'
    ? 'a teacher'
    : role === 'parent'
      ? 'a parent'
      : 'a school operator'
  const signedInAsInvitee = signedInEmail?.toLowerCase() === email.toLowerCase()
  const signedInAsSomeoneElse = Boolean(signedInEmail) && !signedInAsInvitee
  const isExistingAccount = Boolean(hasAccount) && !signedInAsInvitee

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      if (signedInAsInvitee) {
        const res = await fetch('/api/invitations/accept', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token }),
        })
        const data = await res.json().catch(() => ({}))
        if (!res.ok) {
          setError(data.error || 'We could not accept this invitation. Please try again.')
          return
        }
        router.push(data.redirect || getRoleHomePath(data.role || role))
        router.refresh()
        return
      }

      const res = await fetch('/api/invitations/accept', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error || 'We could not accept this invitation. Please try again.')
        return
      }

      // Sync browser client session
      await createClient()
        .auth.signInWithPassword({
          email,
          password,
        })
        .catch(() => {})

      router.push(data.redirect || getRoleHomePath(data.role || role))
      router.refresh()
    } catch {
      setError('We could not accept this invitation. Check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  const signOut = async () => {
    await createClient().auth.signOut()
    window.location.assign('/login')
  }

  return (
    <>
      <h1 className="text-xl font-bold text-[var(--navy)]">Join {schoolName}</h1>
      <p className="mt-2 text-sm leading-6 text-[var(--slate)]">
        {isExistingAccount ? (
          'If you already have a Doodlepad account with this email, enter your existing password to join this school.'
        ) : (
          <>
            You have been invited as {roleLabel}. This invitation is for <strong>{email}</strong>.
          </>
        )}
      </p>

      {signedInAsSomeoneElse ? (
        <div className="mt-6 space-y-3">
          <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm">
            You are signed in as {signedInEmail}. Sign out to join with {email}.
          </p>
          <Button className="w-full" onClick={signOut}>
            Sign out
          </Button>
        </div>
      ) : (
        <form onSubmit={submit} className="mt-6 space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700" htmlFor="join-email">
              Email
            </label>
            <Input id="join-email" type="email" value={email} readOnly disabled />
          </div>
          {!signedInAsInvitee && (
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700" htmlFor="join-password">
                {isExistingAccount ? 'Password' : 'Choose a password'}
              </label>
              <Input
                id="join-password"
                type="password"
                minLength={isExistingAccount ? undefined : 8}
                autoComplete={isExistingAccount ? 'current-password' : 'new-password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              {!isExistingAccount && (
                <p className="mt-1 text-xs text-[var(--slate)]">At least 8 characters.</p>
              )}
            </div>
          )}
          {error && (
            <div role="alert" className="rounded-lg border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-600">
              <p>
                {error}
                {error.toLowerCase().includes('reset your password') && (
                  <>
                    {' '}
                    <Link
                      className="font-medium underline hover:text-red-700"
                      href={`/forgot-password?email=${encodeURIComponent(email)}`}
                    >
                      Reset password
                    </Link>
                  </>
                )}
              </p>
            </div>
          )}
          <Button className="w-full" type="submit" disabled={busy}>
            {busy ? 'Joining…' : 'Join school'}
          </Button>
        </form>
      )}
    </>
  )
}
