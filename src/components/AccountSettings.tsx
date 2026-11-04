'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { createClient } from '@/lib/supabase/client'

const labelClass = 'mb-1 block text-sm font-medium text-[var(--navy)]'
const MIN_PASSWORD = 8
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

type Notice = { kind: 'ok' | 'error'; text: string } | null

function Message({ notice }: { notice: Notice }) {
  if (!notice) return null
  return (
    <p
      role={notice.kind === 'error' ? 'alert' : 'status'}
      className={`rounded-lg px-4 py-3 text-sm ${notice.kind === 'error' ? 'bg-red-50 text-red-700' : 'bg-[var(--emerald-tint)] text-[var(--emerald-dark)]'}`}
    >
      {notice.text}
    </p>
  )
}

/** Sign-in details for the person using the account: change the password or the email. */
export default function AccountSettings({
  email,
  signInLabel,
  allowEmailChange = true,
}: {
  email: string
  /** What to show as the sign-in name when it is not the email, such as a student's username. */
  signInLabel?: string
  /** Students sign in with a username that has no mailbox, so they cannot change an email. */
  allowEmailChange?: boolean
}) {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [passwordBusy, setPasswordBusy] = useState(false)
  const [passwordNotice, setPasswordNotice] = useState<Notice>(null)

  const [newEmail, setNewEmail] = useState('')
  const [emailBusy, setEmailBusy] = useState(false)
  const [emailNotice, setEmailNotice] = useState<Notice>(null)

  const changePassword = async (event: React.FormEvent) => {
    event.preventDefault()
    setPasswordNotice(null)
    if (next.length < MIN_PASSWORD)
      return setPasswordNotice({ kind: 'error', text: `Use at least ${MIN_PASSWORD} characters.` })
    if (next !== confirm)
      return setPasswordNotice({ kind: 'error', text: 'The new passwords do not match.' })
    if (next === current)
      return setPasswordNotice({ kind: 'error', text: 'Choose a password you have not used here.' })
    setPasswordBusy(true)
    try {
      const supabase = createClient()
      // Check the current password first, so a borrowed open session cannot change it.
      const verified = await supabase.auth.signInWithPassword({ email, password: current })
      if (verified.error)
        return setPasswordNotice({ kind: 'error', text: 'Your current password is not correct.' })
      const updated = await supabase.auth.updateUser({ password: next })
      if (updated.error)
        return setPasswordNotice({
          kind: 'error',
          text: 'The password could not be changed. Try again, or choose a different one.',
        })
      // Sign out everywhere else, so an old session cannot keep going with the old password.
      await supabase.auth.signOut({ scope: 'others' })
      setCurrent('')
      setNext('')
      setConfirm('')
      setPasswordNotice({ kind: 'ok', text: 'Password changed. Other devices were signed out.' })
    } catch {
      setPasswordNotice({
        kind: 'error',
        text: 'The password could not be changed. Check your connection and try again.',
      })
    } finally {
      setPasswordBusy(false)
    }
  }

  const changeEmail = async (event: React.FormEvent) => {
    event.preventDefault()
    setEmailNotice(null)
    const target = newEmail.trim().toLowerCase()
    if (!EMAIL_PATTERN.test(target))
      return setEmailNotice({ kind: 'error', text: 'Enter a valid email address.' })
    if (target === email.toLowerCase())
      return setEmailNotice({ kind: 'error', text: 'That is already your email.' })
    setEmailBusy(true)
    try {
      const { error } = await createClient().auth.updateUser({ email: target })
      if (error)
        return setEmailNotice({
          kind: 'error',
          text: 'Your email could not be changed. It may already be in use.',
        })
      setNewEmail('')
      setEmailNotice({
        kind: 'ok',
        text: `We sent a confirmation link to ${target}. Your sign-in email changes once you open it.`,
      })
    } catch {
      setEmailNotice({
        kind: 'error',
        text: 'Your email could not be changed. Check your connection and try again.',
      })
    } finally {
      setEmailBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="space-y-4 p-6">
          <div>
            <p className={labelClass}>{signInLabel ? 'Username' : 'Sign-in email'}</p>
            <p className="text-sm text-[var(--slate)]">{signInLabel ?? email}</p>
          </div>
          {allowEmailChange && (
          <form onSubmit={changeEmail} className="space-y-3">
            <div className="max-w-sm">
              <label htmlFor="account-new-email" className={labelClass}>
                New email
              </label>
              <Input
                id="account-new-email"
                type="email"
                autoComplete="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
              />
            </div>
            <Message notice={emailNotice} />
            <Button type="submit" variant="outline" disabled={emailBusy || !newEmail.trim()}>
              {emailBusy ? 'Sending…' : 'Change email'}
            </Button>
          </form>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-6">
          <form onSubmit={changePassword} className="space-y-3">
            <p className={labelClass}>Change password</p>
            <div className="grid max-w-sm gap-3">
              <div>
                <label htmlFor="account-current" className="mb-1 block text-xs text-[var(--slate)]">
                  Current password
                </label>
                <Input
                  id="account-current"
                  type="password"
                  autoComplete="current-password"
                  value={current}
                  onChange={(e) => setCurrent(e.target.value)}
                  required
                />
              </div>
              <div>
                <label htmlFor="account-new" className="mb-1 block text-xs text-[var(--slate)]">
                  New password (at least {MIN_PASSWORD} characters)
                </label>
                <Input
                  id="account-new"
                  type="password"
                  autoComplete="new-password"
                  minLength={MIN_PASSWORD}
                  value={next}
                  onChange={(e) => setNext(e.target.value)}
                  required
                />
              </div>
              <div>
                <label htmlFor="account-confirm" className="mb-1 block text-xs text-[var(--slate)]">
                  Repeat new password
                </label>
                <Input
                  id="account-confirm"
                  type="password"
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  required
                />
              </div>
            </div>
            <Message notice={passwordNotice} />
            <Button type="submit" variant="outline" disabled={passwordBusy}>
              {passwordBusy ? 'Changing…' : 'Change password'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
