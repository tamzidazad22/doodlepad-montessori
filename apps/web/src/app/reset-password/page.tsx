'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Logo } from '@/components/brand/Logo'
import { createClient } from '@/lib/supabase/client'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

type LinkState = 'checking' | 'ready' | 'expired'

export default function ResetPasswordPage() {
  const router = useRouter()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [linkState, setLinkState] = useState<LinkState>('checking')

  // The reset link signs the browser in with a recovery session. Wait for it, and show a clear
  // message if the link was already used, expired or opened in a different browser.
  useEffect(() => {
    const supabase = createClient()
    const params = new URLSearchParams(window.location.search)
    const code = params.get('code')
    const failed = /error/.test(window.location.hash) || /error/.test(window.location.search)

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session && !failed) setLinkState('ready')
    })
    const timer = setTimeout(() => setLinkState((s) => (s === 'checking' ? 'expired' : s)), 4000)

    async function resolveLink() {
      if (failed) {
        setLinkState('expired')
        return
      }
      const { data } = await supabase.auth.getSession()
      if (data.session) {
        setLinkState('ready')
        return
      }
      // Some reset links (or a direct Supabase redirect) land here with a raw PKCE code and no
      // session yet. Exchange it in the browser as a fallback so the form can still open.
      if (code) {
        const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code)
        if (exchangeError) {
          setError('This reset link could not be verified. Request a new one and open it in the same browser.')
          setLinkState('expired')
        } else {
          setLinkState('ready')
        }
      }
    }
    void resolveLink()

    return () => {
      listener.subscription.unsubscribe()
      clearTimeout(timer)
    }
  }, [])

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault()
    if (password !== confirm) {
      setError('Passwords do not match.')
      return
    }
    setLoading(true)
    setError('')

    const supabase = createClient()
    const { data, error } = await supabase.auth.updateUser({ password })

    if (error) {
      setError(error.message)
      setLoading(false)
    } else {
      router.push(getRoleHomePath(getUserRole(data.user)))
      router.refresh()
    }
  }

  return (
    <div className="min-h-screen bg-[#fbfaf7] flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="inline-flex items-center mb-2">
            <Logo height={40} />
          </div>
          <p className="text-gray-500 text-sm">Operating System for Microschools</p>
        </div>

        <div className="bg-white rounded-2xl p-8 shadow-sm border border-[var(--line)]">
          {linkState === 'checking' && (
            <p role="status" className="text-sm text-gray-500">
              Checking your reset link…
            </p>
          )}

          {linkState === 'expired' && (
            <div role="alert">
              <h1 className="text-xl font-bold text-gray-900 mb-1">This reset link can’t be used</h1>
              <p className="text-sm text-gray-500 mb-6">
                It may have expired, already been used, or been opened in a different browser than
                the one you requested it from. Request a new link and open it in the same browser.
              </p>
              <Link
                href="/forgot-password"
                className="text-[var(--emerald-dark)] text-sm font-medium hover:underline"
              >
                Request a new reset link
              </Link>
            </div>
          )}

          {linkState === 'ready' && (
            <>
              <h1 className="text-xl font-bold text-gray-900 mb-1">Set a new password</h1>
              <p className="text-sm text-gray-500 mb-6">You&apos;ll be logged in automatically after changing your password.</p>

              <form onSubmit={handleReset} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">New password</label>
                  <Input
                    type="password"
                    placeholder="Min. 8 characters"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    minLength={8}
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Confirm password</label>
                  <Input
                    type="password"
                    placeholder="Repeat your password"
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                    minLength={8}
                    required
                  />
                </div>

                {error && (
                  <div className="rounded-lg bg-red-50 border border-red-100 px-4 py-3 text-sm text-red-600">
                    {error}
                  </div>
                )}

                <Button type="submit" className="w-full" disabled={loading}>
                  {loading ? 'Saving...' : 'Update password'}
                </Button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
