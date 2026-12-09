'use client'

import { Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { BookOpen, Building2, Eye, EyeOff, GraduationCap, ShieldCheck, Users } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Logo } from '@/components/brand/Logo'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import { loginIdentifierToEmail, isStudentLoginEmail, studentSecretToPassword } from '@/lib/auth/student-login'
import YoungLearnerLogin from '@/components/auth/YoungLearnerLogin'

type SchoolMembership = {
  id: string
  name: string
  role: 'operator' | 'teacher_guide' | 'parent' | 'student' | 'admin' | 'super_admin'
  roleLabel: string
}

const membershipKey = (membership: SchoolMembership) =>
  `${membership.id}:${membership.role}`

const roleIcons = {
  operator: Building2,
  teacher_guide: GraduationCap,
  parent: Users,
  student: BookOpen,
  admin: ShieldCheck,
  super_admin: ShieldCheck,
} satisfies Record<SchoolMembership['role'], typeof Building2>

function LoginContent() {
  const router = useRouter()
  const params = useSearchParams()
  const emailParam = params.get('email')?.trim() ?? ''
  const confirmationFailed = params.get('confirmation') === 'failed'
  // Only follow same-site paths, so a crafted link cannot send people elsewhere after sign-in.
  const nextParam = params.get('next')
  const next = nextParam && /^\/(?![/\\])/.test(nextParam) ? nextParam : null

  const [email, setEmail] = useState(emailParam || '')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [checkingSchools, setCheckingSchools] = useState(false)
  const [schools, setSchools] = useState<SchoolMembership[]>([])
  const [selectedMembership, setSelectedMembership] = useState('')
  const [checkedEmail, setCheckedEmail] = useState('')
  const lookupRequest = useRef(0)

  const findSchools = useCallback(async (identifier: string) => {
    const normalizedEmail = loginIdentifierToEmail(identifier).trim().toLowerCase()
    if (!normalizedEmail) return []

    const requestId = ++lookupRequest.current
    setCheckingSchools(true)

    try {
      const response = await fetch('/api/auth/schools', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: normalizedEmail }),
      })
      const result = await response.json().catch(() => ({}))

      if (!response.ok) {
        throw new Error(result.error || 'We could not check your school memberships. Please try again.')
      }

      const memberships = Array.isArray(result.schools)
        ? (result.schools as SchoolMembership[])
        : []

      if (requestId === lookupRequest.current) {
        setSchools(memberships)
        setCheckedEmail(normalizedEmail)
        setSelectedMembership((current) =>
          memberships.length === 1
            ? membershipKey(memberships[0])
            : memberships.some((membership) => membershipKey(membership) === current)
            ? current
            : '',
        )
      }

      return memberships
    } finally {
      if (requestId === lookupRequest.current) setCheckingSchools(false)
    }
  }, [])

  useEffect(() => {
    if (emailParam) {
      void findSchools(emailParam)
    }
  }, [emailParam, findSchools])

  const handleEmailChange = (value: string) => {
    setEmail(value)
    setError('')

    const normalizedEmail = loginIdentifierToEmail(value).trim().toLowerCase()
    if (normalizedEmail !== checkedEmail) {
      lookupRequest.current += 1
      setSchools([])
      setSelectedMembership('')
      setCheckedEmail('')
      setCheckingSchools(false)
    }
  }

  const handleEmailBlur = async () => {
    if (!email.trim()) return
    const normalizedEmail = loginIdentifierToEmail(email).trim().toLowerCase()
    if (checkedEmail === normalizedEmail) return
    try {
      await findSchools(email)
    } catch {
      // Sign-in will retry the lookup and show a useful error if it still fails.
    }
  }

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')

    const normalizedEmail = loginIdentifierToEmail(email).trim().toLowerCase()
    let availableSchools = schools

    if (checkedEmail !== normalizedEmail) {
      try {
        availableSchools = await findSchools(email)
      } catch (lookupError) {
        setError(
          lookupError instanceof Error
            ? lookupError.message
            : 'We could not check your school memberships. Please try again.',
        )
        setLoading(false)
        return
      }
    }

    const chosenMembership =
      availableSchools.length === 1
        ? availableSchools[0]
        : availableSchools.find(
            (membership) => membershipKey(membership) === selectedMembership,
          )

    if (availableSchools.length > 1 && !chosenMembership) {
      setError('Choose the school and role you want to use for this session.')
      setLoading(false)
      return
    }

    const supabase = createClient()
    const finalPassword = isStudentLoginEmail(normalizedEmail) ? studentSecretToPassword(password) : password
    const { data, error: signInError } = await supabase.auth.signInWithPassword({
      email: normalizedEmail,
      password: finalPassword,
    })

    if (signInError) {
      setError(signInError.message)
      setLoading(false)
      return
    }

    if (chosenMembership) {
      try {
        const contextResponse = await fetch('/api/auth/select-context', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            // 'platform_admin' makes select-context set dp_admin_token and skip school roles.
            schoolId: chosenMembership.id,
            role: chosenMembership.role,
          }),
        })
        const contextResult = await contextResponse.json().catch(() => ({}))

        if (!contextResponse.ok) {
          throw new Error(
            contextResult.error || 'We could not open that school. Please choose it again.',
          )
        }

        const { error: refreshError } = await supabase.auth.refreshSession()
        if (refreshError) throw refreshError

        const redirect =
          typeof contextResult.redirect === 'string' && /^\/(?![/\\])/.test(contextResult.redirect)
            ? contextResult.redirect
            : getRoleHomePath(chosenMembership.role)
        router.replace(redirect)
        router.refresh()
      } catch (contextError) {
        await supabase.auth.signOut()
        setError(
          contextError instanceof Error
            ? contextError.message
            : 'We could not open that school. Please try again.',
        )
        setLoading(false)
      }
      return
    }

    router.push(next ?? getRoleHomePath(getUserRole(data.user)))
    router.refresh()
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center mb-2">
            <Logo height={40} />
          </div>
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
                onChange={(e) => handleEmailChange(e.target.value)}
                onBlur={() => void handleEmailBlur()}
                required
              />
              {checkingSchools && (
                <p className="mt-1.5 text-xs text-[var(--slate)]" aria-live="polite">
                  Checking your schools…
                </p>
              )}
            </div>

            {schools.length > 1 && (
              <fieldset className="space-y-2" aria-describedby="school-choice-help">
                <legend className="text-sm font-semibold text-[var(--navy)]">
                  Which school are you signing into?
                </legend>
                <p id="school-choice-help" className="text-xs text-[var(--slate)]">
                  Choose the school and role you want to use for this session.
                </p>
                <div className="space-y-2 pt-1">
                  {schools.map((membership) => {
                    const key = membershipKey(membership)
                    const selected = selectedMembership === key
                    const RoleIcon = roleIcons[membership.role]

                    return (
                      <label
                        key={key}
                        className={`flex cursor-pointer items-center gap-3 rounded-[13px] border px-3.5 py-3 transition-colors ${
                          selected
                            ? 'border-[var(--emerald)] bg-[var(--emerald-tint)]'
                            : 'border-[var(--line)] bg-white hover:bg-[var(--bg-soft)]'
                        }`}
                      >
                        <input
                          type="radio"
                          name="school-membership"
                          value={key}
                          checked={selected}
                          onChange={() => {
                            setSelectedMembership(key)
                            setError('')
                          }}
                          className="h-4 w-4 shrink-0 accent-[var(--emerald)]"
                        />
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-soft)] text-[var(--slate)]">
                          <RoleIcon className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-[var(--navy)]">
                            {membership.name}
                          </span>
                          <span className="block text-xs text-[var(--slate)]">
                            {membership.roleLabel}
                          </span>
                        </span>
                      </label>
                    )
                  })}
                </div>
              </fieldset>
            )}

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
              <div className="relative">
                <Input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="pr-10"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 focus:outline-none transition-colors"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div className="rounded-lg bg-red-50 border border-red-100 px-4 py-3 text-sm text-red-600">
                {error}
              </div>
            )}

            <Button type="submit" className="w-full" disabled={loading || checkingSchools}>
              {loading ? 'Signing in...' : 'Sign In'}
            </Button>
          </form>

          <YoungLearnerLogin
            initialOpen={Boolean(params.get('kiosk'))}
            initialLearner={params.get('learner') || ''}
          />

          <p className="mt-6 text-center text-sm text-gray-500">
            New school?{' '}
            <Link href="/pilot" className="text-[var(--emerald-dark)] font-medium hover:underline">
              Request a pilot
            </Link>
          </p>

          <div className="mt-4 flex items-center justify-center gap-4 text-xs text-slate-400">
            <Link href="/privacy" className="hover:text-slate-600 transition">
              Privacy Policy
            </Link>
            <span>•</span>
            <Link href="/terms" className="hover:text-slate-600 transition">
              Terms of Service
            </Link>
          </div>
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
