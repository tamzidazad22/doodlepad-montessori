'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Backpack, Delete, X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { loginIdentifierToEmail, studentSecretToPassword } from '@/lib/auth/student-login'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'

// A gentle sign-in for ages 3–6 who cannot type a long password: they find their name, pick a
// picture, then tap a 4-digit secret code on a big number pad. It signs in through the same
// Supabase flow as the grown-up form, using the code as the password.
const AVATARS = ['🦊', '🐸', '🐥', '🦋', '🐙', '🦕', '🌟', '🌈']
const PIN_LENGTH = 4

export default function YoungLearnerLogin({
  initialOpen = false,
  initialLearner = '',
}: {
  initialOpen?: boolean
  initialLearner?: string
} = {}) {
  const router = useRouter()
  // A kiosk card's tap-to-open link pre-fills the learner and jumps straight to the keypad.
  const hasInitialLearner = Boolean(initialLearner.trim())
  const [open, setOpen] = useState(initialOpen || hasInitialLearner)
  const [step, setStep] = useState<'who' | 'pin'>(hasInitialLearner ? 'pin' : 'who')
  const [username, setUsername] = useState(initialLearner)
  const [avatar, setAvatar] = useState(AVATARS[0])
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  function reset() {
    setStep(hasInitialLearner ? 'pin' : 'who')
    setUsername(hasInitialLearner ? initialLearner : '')
    setPin('')
    setError('')
    setLoading(false)
  }

  function close() {
    setOpen(false)
    reset()
  }

  async function signIn(code: string) {
    setLoading(true)
    setError('')
    try {
      const supabase = createClient()
      const { data, error } = await supabase.auth.signInWithPassword({
        email: loginIdentifierToEmail(username.trim()),
        password: studentSecretToPassword(code),
      })
      if (error) {
        setError('That code didn’t work. Try your 4 numbers again.')
        setPin('')
        setLoading(false)
        return
      }
      router.push(getRoleHomePath(getUserRole(data.user)))
      router.refresh()
    } catch {
      setError('Something went wrong. Ask your teacher for help.')
      setPin('')
      setLoading(false)
    }
  }

  function press(digit: string) {
    if (loading || pin.length >= PIN_LENGTH) return
    const next = pin + digit
    setPin(next)
    setError('')
    if (next.length === PIN_LENGTH) void signIn(next)
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--line)] bg-white py-3 text-sm font-semibold text-[var(--navy)] transition-colors hover:bg-[var(--bg-soft)]"
      >
        <Backpack className="h-4 w-4 text-[var(--emerald-dark)]" />
        I’m a young learner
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

            {step === 'who' ? (
              <div className="space-y-5">
                <div className="text-center">
                  <div className="mx-auto mb-2 flex h-16 w-16 items-center justify-center rounded-full bg-[var(--emerald-tint)] text-4xl">
                    {avatar}
                  </div>
                  <h2 className="text-lg font-bold text-[var(--navy)]">Hi there! Who are you?</h2>
                </div>

                <label className="block">
                  <span className="mb-1 block text-center text-sm font-semibold text-[var(--slate)]">
                    Type your name
                  </span>
                  <input
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    autoCapitalize="none"
                    autoComplete="username"
                    placeholder="your name"
                    className="w-full rounded-2xl border-2 border-[var(--line)] px-4 py-3 text-center text-xl font-bold text-[var(--navy)] outline-none focus:border-[var(--emerald)]"
                  />
                </label>

                <div>
                  <p className="mb-2 text-center text-sm font-semibold text-[var(--slate)]">
                    Pick your picture
                  </p>
                  <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label="Pick your picture">
                    {AVATARS.map((a) => (
                      <button
                        key={a}
                        type="button"
                        role="radio"
                        aria-checked={avatar === a}
                        aria-label={`Picture ${a}`}
                        onClick={() => setAvatar(a)}
                        className={`flex h-14 items-center justify-center rounded-2xl text-3xl transition-transform hover:scale-105 ${
                          avatar === a
                            ? 'bg-[var(--emerald-tint)] ring-2 ring-[var(--emerald)]'
                            : 'bg-[var(--bg-soft)]'
                        }`}
                      >
                        {a}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={!username.trim()}
                  onClick={() => setStep('pin')}
                  className="w-full rounded-2xl bg-[var(--navy)] py-3 text-base font-bold text-white hover:bg-[var(--navy-hover)] disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="text-center">
                  <div className="mx-auto mb-2 flex h-16 w-16 items-center justify-center rounded-full bg-[var(--emerald-tint)] text-4xl">
                    {avatar}
                  </div>
                  <h2 className="text-lg font-bold text-[var(--navy)]">Tap your secret code</h2>
                  <p className="text-sm text-[var(--slate)]">Hi {username.trim()}! Enter your 4 numbers.</p>
                </div>

                {/* PIN progress dots */}
                <div className="flex justify-center gap-3" aria-hidden="true">
                  {Array.from({ length: PIN_LENGTH }).map((_, i) => (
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
                    onClick={() => setStep('who')}
                    className="rounded-2xl py-4 text-sm font-semibold text-[var(--slate)] hover:bg-[var(--bg-soft)]"
                  >
                    Back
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
              </div>
            )}
          </div>
        </div>
      )}
    </>
  )
}
