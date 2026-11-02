'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import Image from 'next/image'
import { BookOpen, CheckCircle2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

type Invite = {
  id: string
  name: string | null
  email: string
  status: 'invited' | 'active'
  schoolName: string
}

export default function GuideSignupClient({ inviteId }: { inviteId: string | null }) {
  const router = useRouter()
  const [invite, setInvite] = useState<Invite | null>(null)
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [confirmationSent, setConfirmationSent] = useState(false)

  useEffect(() => {
    const loadInvite = async () => {
      if (!inviteId) {
        setError('This invite link is missing its invite code.')
        setLoading(false)
        return
      }

      const res = await fetch(`/api/guide-signup?invite=${inviteId}`)
      const data = await res.json()
      if (!res.ok) {
        setError(data.error || 'This invite link is not valid.')
        setLoading(false)
        return
      }

      setInvite(data.invite)
      setLoading(false)
    }

    loadInvite()
  }, [inviteId])

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!invite || !inviteId) return

    setSubmitting(true)
    setError('')

    const supabase = createClient()
    const { data: signup, error: signupError } = await supabase.auth.signUp({
      email: invite.email,
      password,
      options: {
        data: {
          role: 'teacher_guide',
          staff_invite_id: invite.id,
        },
        emailRedirectTo: window.location.origin + '/auth/callback',
      },
    })

    if (signupError) {
      setError(signupError.message)
      setSubmitting(false)
      return
    }

    // With email confirmation on there is no session yet. The confirmation link returns to
    // /auth/callback, which connects this account to the school and opens the guide home.
    if (!signup.session) {
      setConfirmationSent(true)
      setSubmitting(false)
      return
    }

    const { error: loginError } = await supabase.auth.signInWithPassword({ email: invite.email, password })
    if (loginError) {
      setError('Account created, but sign-in failed. Please sign in from the login page.')
      setSubmitting(false)
      return
    }

    const linkRes = await fetch('/api/guide-signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ inviteId }),
    })
    const linkData = await linkRes.json()

    if (!linkRes.ok) {
      setError(linkData.error || 'Account created, but the school link could not be completed.')
      setSubmitting(false)
      return
    }

    router.push('/guide-home')
    router.refresh()
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#fbfaf7] p-4">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <div className="mb-2 inline-flex items-center">
            <Image src="/logo.png" alt="Doodlepad" width={180} height={52} />
          </div>
          <p className="text-sm text-[var(--slate)]">Teacher / guide invitation</p>
        </div>

        <div className="rounded-2xl border border-[var(--line)] bg-white p-8 shadow-sm">
          {loading ? (
            <div className="space-y-3">
              <div className="h-6 w-40 animate-pulse rounded bg-[var(--bg-soft)]" />
              <div className="h-10 animate-pulse rounded bg-[var(--bg-soft)]" />
              <div className="h-10 animate-pulse rounded bg-[var(--bg-soft)]" />
            </div>
          ) : error && !invite ? (
            <div>
              <h1 className="text-xl font-bold text-[var(--navy)]">Invite unavailable</h1>
              <p className="mt-2 text-sm leading-6 text-[var(--slate)]">{error}</p>
              <Link href="/login" className="mt-5 inline-block text-sm font-semibold text-[var(--emerald-dark)] hover:underline">Go to sign in</Link>
            </div>
          ) : confirmationSent && invite ? (
            <div role="status">
              <h1 className="text-xl font-bold text-[var(--navy)]">Check your email</h1>
              <p className="mt-2 text-sm leading-6 text-[var(--slate)]">
                We sent a confirmation link to{' '}
                <span className="font-semibold text-[var(--navy)]">{invite.email}</span>. Open it in
                this browser to finish joining {invite.schoolName}.
              </p>
              <Link href="/login" className="mt-5 inline-block text-sm font-semibold text-[var(--emerald-dark)] hover:underline">Go to sign in</Link>
            </div>
          ) : invite ? (
            <>
              <div className="mb-6">
                <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--emerald-tint)] text-[var(--emerald-dark)]">
                  {invite.status === 'active' ? <CheckCircle2 className="h-5 w-5" /> : <BookOpen className="h-5 w-5" />}
                </div>
                <h1 className="text-xl font-bold text-[var(--navy)]">Join {invite.schoolName}</h1>
                <p className="mt-2 text-sm leading-6 text-[var(--slate)]">
                  Create your guide account for <span className="font-semibold text-[var(--navy)]">{invite.email}</span>.
                </p>
              </div>

              <form onSubmit={handleSignup} className="space-y-4">
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">Email</label>
                  <Input value={invite.email} disabled />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">Password</label>
                  <Input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    minLength={8}
                    placeholder="Min. 8 characters"
                    required
                  />
                </div>

                {error && <div className="rounded-lg border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-600">{error}</div>}

                <Button type="submit" className="w-full" size="lg" disabled={submitting}>
                  {submitting ? 'Creating account...' : 'Create guide account'}
                </Button>
              </form>

              <p className="mt-6 text-center text-sm text-gray-500">
                Already have an account?{' '}
                <Link href="/login" className="font-medium text-[var(--emerald-dark)] hover:underline">Sign in</Link>
              </p>
            </>
          ) : null}
        </div>
      </div>
    </div>
  )
}
