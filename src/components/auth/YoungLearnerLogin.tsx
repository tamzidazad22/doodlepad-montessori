'use client'

import { useState, useRef, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { Backpack, Delete, X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { getRoleHomePath } from '@/lib/auth/roles'

const PIN_LENGTH = 6

export default function YoungLearnerLogin({
  initialOpen = false,
  initialLearner = '',
}: {
  initialOpen?: boolean
  initialLearner?: string
} = {}) {
  const router = useRouter()
  const [open, setOpen] = useState(initialOpen || Boolean(initialLearner.trim()))
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  // Fallback: manual username + PIN for edge cases; kiosk card pre-fills the username
  const [showManual, setShowManual] = useState(false)
  const [manualUsername, setManualUsername] = useState(initialLearner)
  const inputRef = useRef<HTMLInputElement>(null)

  const pinRef = useRef(pin)
  pinRef.current = pin
  const loadingRef = useRef(loading)
  loadingRef.current = loading
  const showManualRef = useRef(showManual)
  showManualRef.current = showManual
  const manualUsernameRef = useRef(manualUsername)
  manualUsernameRef.current = manualUsername

  function reset() {
    setPin('')
    setError('')
    setLoading(false)
    setShowManual(false)
    setManualUsername('')
  }

  function close() {
    setOpen(false)
    reset()
  }

  async function signInByCode(code: string) {
    setLoading(true)
    setError('')
    try {
      const res = await fetch('/api/auth/student-code-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
      })
      const data = await res.json()
      if (!res.ok || !data.ok) {
        setError(data.error ?? "That code didn't work. Try your 6 numbers again.")
        setPin('')
        setLoading(false)
        setTimeout(() => inputRef.current?.focus(), 50)
        return
      }
      const supabase = createClient()
      if (data.session?.access_token && data.session?.refresh_token) {
        const { error: sessionError } = await supabase.auth.setSession({
          access_token: data.session.access_token,
          refresh_token: data.session.refresh_token,
        })
        if (sessionError) {
          setError("That code didn't work. Try your 6 numbers again.")
          setPin('')
          setLoading(false)
          setTimeout(() => inputRef.current?.focus(), 50)
          return
        }
      }
      router.push(getRoleHomePath('student'))
      router.refresh()
    } catch {
      setError('Something went wrong. Ask your teacher for help.')
      setPin('')
      setLoading(false)
      setTimeout(() => inputRef.current?.focus(), 50)
    }
  }

  async function signInManual(username: string, code: string) {
    setLoading(true)
    setError('')
    try {
      const { loginIdentifierToEmail, studentSecretToPassword } = await import('@/lib/auth/student-login')
      const supabase = createClient()
      const { error: authError, data: session } = await supabase.auth.signInWithPassword({
        email: loginIdentifierToEmail(username.trim()),
        password: studentSecretToPassword(code),
      })
      if (authError || !session?.user) {
        setError("That code didn't work. Try your 6 numbers again.")
        setPin('')
        setLoading(false)
        setTimeout(() => inputRef.current?.focus(), 50)
        return
      }
      router.push(getRoleHomePath('student'))
      router.refresh()
    } catch {
      setError('Something went wrong. Ask your teacher for help.')
      setPin('')
      setLoading(false)
      setTimeout(() => inputRef.current?.focus(), 50)
    }
  }

  function submitCode(code: string) {
    if (loadingRef.current) return
    if (showManualRef.current && manualUsernameRef.current.trim()) {
      void signInManual(manualUsernameRef.current, code)
    } else {
      void signInByCode(code)
    }
  }

  function press(digit: string) {
    if (loadingRef.current || pinRef.current.length >= PIN_LENGTH) return
    const next = (pinRef.current + digit).slice(0, PIN_LENGTH)
    setPin(next)
    setError('')
    if (next.length === PIN_LENGTH) {
      submitCode(next)
    }
  }

  function handleInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    if (loading) return
    const cleaned = e.target.value.replace(/\D/g, '').slice(0, PIN_LENGTH)
    setPin(cleaned)
    setError('')
    if (cleaned.length === PIN_LENGTH) {
      submitCode(cleaned)
    }
  }

  function handleInputKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      e.preventDefault()
      if (pin.length >= 4 && !loading) {
        submitCode(pin)
      }
    } else if (e.key === 'Escape') {
      e.preventDefault()
      close()
    }
  }

  useEffect(() => {
    if (!open) return

    const timer = setTimeout(() => {
      inputRef.current?.focus()
    }, 50)

    function handleGlobalKeyDown(e: KeyboardEvent) {
      if (loadingRef.current) return
      if (e.key === 'Escape') {
        e.preventDefault()
        close()
        return
      }

      const target = e.target as HTMLElement | null
      if (target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA') {
        return
      }

      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault()
        press(e.key)
      } else if (e.key === 'Backspace') {
        e.preventDefault()
        setPin((p) => p.slice(0, -1))
        setError('')
      } else if (e.key === 'Enter') {
        e.preventDefault()
        if (pinRef.current.length >= 4) {
          submitCode(pinRef.current)
        }
      }
    }

    window.addEventListener('keydown', handleGlobalKeyDown)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('keydown', handleGlobalKeyDown)
    }
  }, [open])

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--line)] bg-white py-3 text-sm font-semibold text-[var(--navy)] transition-colors hover:bg-[var(--bg-soft)]"
      >
        <Backpack className="h-4 w-4 text-[var(--emerald-dark)]" />
        I'm a young learner
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Young learner sign in"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          onClick={close}
        >
          <div
            className="relative w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={close}
              aria-label="Close"
              className="absolute right-4 top-4 rounded-full p-1.5 text-[var(--slate)] hover:bg-[var(--bg-soft)]"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="space-y-5">
              <div className="text-center">
                <div className="mx-auto mb-2 flex h-16 w-16 items-center justify-center rounded-full bg-[var(--emerald-tint)] text-3xl">
                  🎒
                </div>
                <h2 className="text-lg font-bold text-[var(--navy)]">Enter your secret code</h2>
                <p className="text-sm text-[var(--slate)]">Type or tap your 6 numbers to open your work.</p>
              </div>

              {showManual && (
                <label className="block">
                  <span className="mb-1 block text-center text-sm font-semibold text-[var(--slate)]">
                    Your username
                  </span>
                  <input
                    value={manualUsername}
                    onChange={(e) => setManualUsername(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        inputRef.current?.focus()
                      }
                    }}
                    autoCapitalize="none"
                    autoComplete="username"
                    placeholder="username"
                    className="w-full rounded-2xl border-2 border-[var(--line)] px-4 py-3 text-center text-xl font-bold text-[var(--navy)] outline-none focus:border-[var(--emerald)]"
                  />
                </label>
              )}

              {/* Direct Code Input Field */}
              <div>
                <label className="block">
                  <span className="mb-1.5 block text-center text-xs font-semibold uppercase tracking-wider text-[var(--slate)]">
                    Enter your 6-digit code
                  </span>
                  <input
                    ref={inputRef}
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    autoFocus
                    value={pin}
                    onChange={handleInputChange}
                    onKeyDown={handleInputKeyDown}
                    placeholder="e.g. 21 - 3864"
                    aria-label="Secret code"
                    disabled={loading}
                    className="w-full rounded-2xl border-2 border-[var(--line)] bg-[var(--bg-soft)]/50 px-4 py-3 text-center text-2xl font-bold tracking-widest text-[var(--navy)] placeholder:text-base placeholder:font-normal placeholder:tracking-normal placeholder:text-[var(--slate-light)] outline-none transition-colors focus:border-[var(--emerald)] focus:bg-white disabled:opacity-50"
                  />
                </label>
              </div>

              {/* PIN progress dots */}
              <div className="flex items-center justify-center gap-3" aria-hidden="true">
                <div className="flex gap-2">
                  {Array.from({ length: 2 }).map((_, i) => (
                    <span
                      key={i}
                      className={`h-4 w-4 rounded-full border-2 ${
                        i < pin.length
                          ? 'border-[var(--emerald)] bg-[var(--emerald)]'
                          : 'border-[var(--slate-light)]'
                      }`}
                    />
                  ))}
                </div>
                <span className="text-sm font-bold text-[var(--slate-light)]">-</span>
                <div className="flex gap-2">
                  {Array.from({ length: 4 }).map((_, i) => {
                    const idx = i + 2
                    return (
                      <span
                        key={idx}
                        className={`h-4 w-4 rounded-full border-2 ${
                          idx < pin.length
                            ? 'border-[var(--emerald)] bg-[var(--emerald)]'
                            : 'border-[var(--slate-light)]'
                        }`}
                      />
                    )
                  })}
                </div>
              </div>
              <p className="sr-only" aria-live="polite">
                {pin.length} of {PIN_LENGTH} numbers entered
              </p>

              {error && (
                <p role="alert" className="text-center text-sm font-semibold text-red-600">
                  {error}
                </p>
              )}

              {/* Number pad */}
              <div className="grid grid-cols-3 gap-2.5">
                {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => press(d)}
                    disabled={loading}
                    className="rounded-2xl bg-[var(--bg-soft)] py-4 text-2xl font-bold text-[var(--navy)] transition-colors hover:bg-[var(--line)] active:bg-[var(--emerald-tint)] disabled:opacity-50"
                  >
                    {d}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setPin('')
                    setError('')
                    if (!loading) close()
                  }}
                  className="rounded-2xl py-4 text-sm font-semibold text-[var(--slate)] hover:bg-[var(--bg-soft)]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => press('0')}
                  disabled={loading}
                  className="rounded-2xl bg-[var(--bg-soft)] py-4 text-2xl font-bold text-[var(--navy)] transition-colors hover:bg-[var(--line)] active:bg-[var(--emerald-tint)] disabled:opacity-50"
                >
                  0
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPin((p) => p.slice(0, -1))
                    setError('')
                  }}
                  disabled={loading || !pin.length}
                  aria-label="Delete last number"
                  className="flex items-center justify-center rounded-2xl py-4 text-[var(--slate)] hover:bg-[var(--bg-soft)] disabled:opacity-40"
                >
                  <Delete className="h-6 w-6" />
                </button>
              </div>

              {loading && (
                <p className="text-center text-sm font-semibold text-[var(--emerald-dark)]">
                  Opening your work…
                </p>
              )}

              <button
                type="button"
                onClick={() => {
                  setShowManual((v) => !v)
                  setPin('')
                  setError('')
                }}
                className="mx-auto block text-xs text-[var(--slate)] underline underline-offset-2 hover:text-[var(--navy)]"
              >
                {showManual ? 'Sign in by code instead' : 'Sign in with username instead'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
