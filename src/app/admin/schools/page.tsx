'use client'

import { useState, useCallback, useEffect, Suspense, type FormEvent } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import {
  Shield,
  ArrowLeft,
  RefreshCw,
  Users,
  GraduationCap,
  UsersRound,
  LogOut,
  Plus,
  X,
  Copy,
  Check,
  Building2,
  Mail,
  User,
  KeyRound,
  ExternalLink,
  Settings,
  Pencil,
  UserCheck,
  DollarSign,
  AlertCircle,
  Trash2,
} from 'lucide-react'
import { formatDistanceToNow } from 'date-fns'
import { BrandLoader } from '@/components/brand/BrandLoader'
import {
  MODULE_SETTINGS,
  ARCHETYPE_PRESETS,
  ARCHETYPE_LABELS,
  DEFAULT_MODULE_VISIBILITY,
  detectArchetype,
  normalizeModuleVisibility,
  preserveSchoolModel,
  type ModuleVisibility,
  type SchoolArchetype,
} from '@/lib/modules'

interface School {
  id: string
  name: string
  philosophy: string | null
  created_at: string
  operator_id?: string | null
  operator_email: string | null
  students: number
  activeStudents: number
  teachers: number
  families: number
  mrr?: string
  mrrAmount?: number
  overdueInvoices?: number
  lastActivityAt?: string | null
  module_visibility?: Record<string, unknown> | null
}

interface CandidateUser {
  id: string
  email: string
  name: string | null
  role?: string
}

interface PilotRequestSummary {
  id: string
  school_name: string
  contact_name: string
  email: string
  status: string
}

interface CreatedProfile {
  school: {
    id: string
    name: string
    philosophy: string
    created_at: string
  }
  emailSent?: boolean
  emailError?: string | null
  operator: {
    id: string
    email: string
    contactName: string | null
    temporaryPassword: string
    isExistingUser: boolean
  }
}

const PHILOSOPHIES = [
  { value: 'classical', label: 'Classical' },
  { value: 'montessori', label: 'Montessori' },
  { value: 'waldorf', label: 'Waldorf' },
  { value: 'reggio-emilia', label: 'Reggio Emilia' },
  { value: 'charlotte-mason', label: 'Charlotte Mason' },
  { value: 'project-based', label: 'Project-Based / Experiential' },
  { value: 'stem', label: 'STEM / STEAM' },
  { value: 'hybrid', label: 'Hybrid / Blended' },
  { value: 'custom', label: 'General / Custom' },
]

const PHILOSOPHY_DESCRIPTIONS: Record<string, string> = {
  classical: 'A structured, language-rich model structured around the Trivium (grammar, logic, and rhetoric) and foundational texts.',
  montessori: 'Child-directed, hands-on learning with multi-age classrooms, specialized materials, and guide-facilitated exploration.',
  waldorf: 'An arts-integrated, developmental approach cultivating intellectual, emotional, and practical skills in rhythm with nature.',
  'reggio-emilia': 'Student-centered and project-driven learning valuing community, environmental aesthetics, and expressive communication.',
  'charlotte-mason': 'Habit training and "living books" approach emphasizing nature study, narration, and short focused lessons.',
  'project-based': 'Inquiry-led learning solving authentic real-world problems through collaborative investigation and presentation.',
  stem: 'Hands-on cross-disciplinary integration of Science, Technology, Engineering, Arts, and Mathematics.',
  hybrid: 'Flexible blend of in-person studio days, collaborative cohorts, and independent home-based or digital learning.',
  custom: 'A tailored educational framework combining multiple methodologies to suit your school community.',
}

function generateSecurePassword(): string {
  const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz'
  let random = ''
  for (let i = 0; i < 8; i++) {
    random += chars.charAt(Math.floor(Math.random() * chars.length))
  }
  return `Doodlepad-${random}!`
}

function archetypeBadge(visibility: Record<string, unknown> | null | undefined): {
  label: string
  className: string
} {
  const arch = detectArchetype(normalizeModuleVisibility(visibility))
  switch (arch) {
    case 'microschool':
      return {
        label: '🎒 Microschool',
        className: 'border-emerald-300 bg-emerald-50 text-emerald-800',
      }
    case 'hybrid_microschool':
      return {
        label: '🌐 Hybrid Microschool',
        className: 'border-sky-300 bg-sky-50 text-sky-800',
      }
    case 'childcare':
      return {
        label: '🧸 Childcare',
        className: 'border-amber-300 bg-amber-50 text-amber-800',
      }
    case 'elementary':
      return {
        label: '🏫 Elementary',
        className: 'border-blue-300 bg-blue-50 text-blue-800',
      }
    case 'custom':
    default:
      return {
        label: '🧩 Custom Stack',
        className: 'border-purple-300 bg-purple-50 text-purple-800',
      }
  }
}

function SchoolsContent() {
  const searchParams = useSearchParams()
  const [access, setAccess] = useState<'checking' | 'allowed' | 'signin' | 'denied'>('checking')
  const [schools, setSchools] = useState<School[]>([])
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [signingIn, setSigningIn] = useState(false)
  const [signInError, setSignInError] = useState('')

  // Create School Modal State
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [pilotRequests, setPilotRequests] = useState<PilotRequestSummary[]>([])
  const [schoolName, setSchoolName] = useState('')
  const [operatorEmail, setOperatorEmail] = useState('')
  const [contactName, setContactName] = useState('')
  const [philosophy, setPhilosophy] = useState('classical')
  const [selectedArchetype, setSelectedArchetype] = useState<Exclude<SchoolArchetype, 'custom'>>('microschool')
  const [initialPassword, setInitialPassword] = useState('')
  const [selectedPilotId, setSelectedPilotId] = useState('')
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState('')
  const [createdProfile, setCreatedProfile] = useState<CreatedProfile | null>(null)
  const [copied, setCopied] = useState(false)

  // Edit School Modal State
  const [availableUsers, setAvailableUsers] = useState<CandidateUser[]>([])
  const [isSuperAdmin, setIsSuperAdmin] = useState(false)
  const [isEditModalOpen, setIsEditModalOpen] = useState(false)
  const [editingSchool, setEditingSchool] = useState<School | null>(null)
  const [editName, setEditName] = useState('')
  const [editPhilosophy, setEditPhilosophy] = useState('classical')
  const [editOperatorMode, setEditOperatorMode] = useState<'existing' | 'new'>('existing')
  const [editOperatorId, setEditOperatorId] = useState('')
  const [editOperatorEmail, setEditOperatorEmail] = useState('')
  const [operatorSearch, setOperatorSearch] = useState('')
  const [editModuleVisibility, setEditModuleVisibility] = useState<ModuleVisibility>(
    DEFAULT_MODULE_VISIBILITY,
  )
  const [editSaving, setEditSaving] = useState(false)
  const [editError, setEditError] = useState('')

  // Delete School Modal State (Super Admin)
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false)
  const [deletingSchool, setDeletingSchool] = useState<School | null>(null)
  const [deleteConfirmInput, setDeleteConfirmInput] = useState('')
  const [deleteLoading, setDeleteLoading] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const [toast, setToast] = useState('')
  const [impersonatingSchoolId, setImpersonatingSchoolId] = useState<string | null>(null)
  const [activeImpersonation, setActiveImpersonation] = useState<{
    schoolId: string
    schoolName: string
  } | null>(null)

  const showToast = (msg: string) => {
    setToast(msg)
    setTimeout(() => setToast(''), 3500)
  }

  const checkImpersonation = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/impersonate')
      if (res.ok) {
        const data = await res.json()
        if (data.impersonating && data.impersonation) {
          setActiveImpersonation(data.impersonation)
        } else {
          setActiveImpersonation(null)
        }
      }
    } catch {
      // Non-blocking
    }
  }, [])

  const handleViewAsOperator = async (school: School) => {
    try {
      setImpersonatingSchoolId(school.id)
      const res = await fetch('/api/admin/impersonate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ schoolId: school.id }),
      })
      const data = await res.json()
      if (!res.ok) {
        alert(data.error || 'Failed to connect as operator.')
        setImpersonatingSchoolId(null)
        return
      }
      window.location.href = '/dashboard'
    } catch {
      alert('Network error connecting as operator.')
      setImpersonatingSchoolId(null)
    }
  }

  const handleExitSupport = async () => {
    try {
      const res = await fetch('/api/admin/impersonate', { method: 'DELETE' })
      if (res.ok) {
        setActiveImpersonation(null)
        showToast('Exited support impersonation mode.')
      }
    } catch {
      alert('Network error exiting support mode.')
    }
  }

  const applySchools = useCallback(
    (
      status: number,
      data: { schools?: School[]; users?: CandidateUser[]; isSuperAdmin?: boolean },
    ) => {
      if (status === 401 || status === 403) setAccess('signin')
      else {
        setSchools(data.schools || [])
        setAvailableUsers(data.users || [])
        setIsSuperAdmin(Boolean(data.isSuperAdmin))
        setAccess('allowed')
      }
    },
    [],
  )

  const fetchSchools = useCallback(
    () =>
      fetch('/api/admin/schools').then(async (res) =>
        applySchools(res.status, res.ok ? await res.json() : {}),
      ),
    [applySchools],
  )

  const fetchPilotRequests = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/pilot-requests')
      if (res.ok) {
        const data = await res.json()
        setPilotRequests(data.requests || [])
      }
    } catch {
      // Non-blocking
    }
  }, [])

  useEffect(() => {
    fetchSchools()
    checkImpersonation()
  }, [fetchSchools, checkImpersonation])

  // Handle URL query parameters if coming directly from a pilot request
  useEffect(() => {
    const pilotId = searchParams.get('pilotId')
    const querySchool = searchParams.get('school')
    const queryEmail = searchParams.get('email')
    const queryContact = searchParams.get('contact')

    if (pilotId || querySchool || queryEmail) {
      if (querySchool) setSchoolName(querySchool)
      if (queryEmail) setOperatorEmail(queryEmail)
      if (queryContact) setContactName(queryContact)
      if (pilotId) setSelectedPilotId(pilotId)
      setInitialPassword(generateSecurePassword())
      setIsModalOpen(true)
      fetchPilotRequests()
    }
  }, [searchParams, fetchPilotRequests])

  const openCreateModal = () => {
    setSchoolName('')
    setOperatorEmail('')
    setContactName('')
    setPhilosophy('classical')
    setSelectedArchetype('microschool')
    setSelectedPilotId('')
    setInitialPassword(generateSecurePassword())
    setCreateError('')
    setCreatedProfile(null)
    setIsModalOpen(true)
    fetchPilotRequests()
  }

  const handlePilotSelection = (pilotId: string) => {
    setSelectedPilotId(pilotId)
    const match = pilotRequests.find((p) => p.id === pilotId)
    if (match) {
      if (match.school_name) setSchoolName(match.school_name)
      if (match.email) setOperatorEmail(match.email)
      if (match.contact_name) setContactName(match.contact_name)
    }
  }

  const handleSignIn = async (e: FormEvent) => {
    e.preventDefault()
    setSigningIn(true)
    setSignInError('')
    const res = await fetch('/api/admin/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email.trim(), password }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      setSignInError(data.error || "That email or password didn't work.")
      setSigningIn(false)
      return
    }
    setSigningIn(false)
    setAccess('checking')
    fetchSchools()
  }

  const handleSignOut = async () => {
    await fetch('/api/admin/auth/logout', { method: 'POST' })
    setSchools([])
    setEmail('')
    setPassword('')
    setAccess('signin')
  }

  const handleCreateProfile = async (e: FormEvent) => {
    e.preventDefault()
    setCreating(true)
    setCreateError('')

    try {
      const res = await fetch('/api/admin/schools', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          schoolName,
          operatorEmail,
          contactName,
          philosophy,
          password: initialPassword,
          pilotRequestId: selectedPilotId || undefined,
          archetype: selectedArchetype,
          module_visibility: ARCHETYPE_PRESETS[selectedArchetype],
        }),
      })

      const data = await res.json()
      if (!res.ok || data.error) {
        setCreateError(data.error || 'Failed to create school.')
        setCreating(false)
        return
      }

      setCreatedProfile(data)
      fetchSchools()
    } catch {
      setCreateError('An unexpected network error occurred. Please try again.')
    } finally {
      setCreating(false)
    }
  }

  const openEditModal = (s: School) => {
    setEditingSchool(s)
    setEditName(s.name)
    setEditPhilosophy(s.philosophy || 'classical')
    setEditOperatorMode('existing')
    setEditOperatorId(s.operator_id || '')
    setEditOperatorEmail('')
    setOperatorSearch('')
    setEditModuleVisibility(preserveSchoolModel(s.module_visibility, s.module_visibility))
    setEditError('')
    setIsEditModalOpen(true)
  }

  const handleEditSchool = async (e: FormEvent) => {
    e.preventDefault()
    if (!editingSchool) return

    setEditSaving(true)
    setEditError('')

    try {
      const payload: Record<string, unknown> = {
        schoolId: editingSchool.id,
        name: editName.trim(),
        philosophy: editPhilosophy,
        module_visibility: editModuleVisibility,
      }

      if (editOperatorMode === 'existing') {
        if (editOperatorId === '__unassigned__') {
          payload.operatorId = null
        } else if (editOperatorId) {
          payload.operatorId = editOperatorId
        }
      } else if (editOperatorMode === 'new') {
        if (editOperatorEmail.trim()) {
          payload.operatorEmail = editOperatorEmail.trim()
        }
      }

      const res = await fetch('/api/admin/schools', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      const data = await res.json()
      if (!res.ok || data.error) {
        setEditError(data.error || 'Failed to update school.')
        setEditSaving(false)
        return
      }

      if (data.school) {
        setSchools((prev) =>
          prev.map((s) => (s.id === data.school.id ? { ...s, ...data.school } : s)),
        )
      }

      setIsEditModalOpen(false)
      setEditingSchool(null)
      showToast('School updated successfully ✓')
      fetchSchools()
    } catch {
      setEditError('An unexpected network error occurred. Please try again.')
    } finally {
      setEditSaving(false)
    }
  }

  const openDeleteModal = (s: School) => {
    setDeletingSchool(s)
    setDeleteConfirmInput('')
    setDeleteError('')
    setDeleteLoading(false)
    setIsDeleteModalOpen(true)
  }

  const closeDeleteModal = () => {
    if (deleteLoading) return
    setIsDeleteModalOpen(false)
    setDeletingSchool(null)
    setDeleteConfirmInput('')
    setDeleteError('')
  }

  const handleDeleteSchool = async (e: FormEvent) => {
    e.preventDefault()
    if (!deletingSchool) return
    if (deleteConfirmInput.trim() !== deletingSchool.name) return

    setDeleteLoading(true)
    setDeleteError('')

    try {
      const res = await fetch(`/api/admin/schools?id=${encodeURIComponent(deletingSchool.id)}`, {
        method: 'DELETE',
      })
      const data = await res.json()
      if (!res.ok || !data.success) {
        setDeleteError(data.error || 'Failed to delete school.')
        setDeleteLoading(false)
        return
      }

      const schoolName = deletingSchool.name
      const removedId = deletingSchool.id
      setSchools((prev) => prev.filter((s) => s.id !== removedId))
      showToast(`School "${schoolName}" was permanently deleted.`)
      closeDeleteModal()
    } catch {
      setDeleteError('A network error occurred while deleting the school. Please try again.')
      setDeleteLoading(false)
    }
  }

  const filteredUsers = availableUsers.filter((u) => {
    if (!operatorSearch.trim()) return true
    const term = operatorSearch.toLowerCase()
    return u.email.toLowerCase().includes(term) || (u.name && u.name.toLowerCase().includes(term))
  })

  const copyCredentials = () => {
    if (!createdProfile) return
    const text = [
      `Welcome to Doodlepad Microschools!`,
      ``,
      `Your school portal has been provisioned:`,
      `• School: ${createdProfile.school.name}`,
      `• Portal: https://school.doodlepad.ai/login`,
      `• Operator Email: ${createdProfile.operator.email}`,
      `• Temporary Password: ${createdProfile.operator.temporaryPassword}`,
      ``,
      `Once signed in, you can set up your grades, staff roster, and family enrollment.`,
    ].join('\n')

    navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 2500)
  }

  if (access !== 'allowed') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-[#0F172A] to-[#1B2A4A] p-4">
        <div className="w-full max-w-sm">
          <div className="mb-8 text-center">
            <div className="mb-3 inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-[#10B981]">
              <Shield className="h-7 w-7 text-white" />
            </div>
            <h1 className="text-2xl font-bold text-white">Admin</h1>
            <p className="mt-1 text-sm text-white/50">Internal · company access only</p>
          </div>
          <div className="rounded-2xl bg-white p-8 shadow-2xl">
            {access === 'checking' && (
              <BrandLoader size="sm" message="Checking admin access…" />
            )}
            {access === 'signin' && (
              <form onSubmit={handleSignIn} className="space-y-4">
                <div>
                  <label htmlFor="admin-email" className="block text-sm font-semibold text-[#0F172A]">
                    Email
                  </label>
                  <input
                    id="admin-email"
                    type="email"
                    autoComplete="username"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm text-[#0F172A] outline-none focus:border-[#10B981]"
                  />
                </div>
                <div>
                  <label htmlFor="admin-password" className="block text-sm font-semibold text-[#0F172A]">
                    Password
                  </label>
                  <input
                    id="admin-password"
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    className="mt-1 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm text-[#0F172A] outline-none focus:border-[#10B981]"
                  />
                </div>
                {signInError && (
                  <p role="alert" className="text-sm text-red-600">
                    {signInError}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={signingIn}
                  className="w-full rounded-lg bg-[#0F172A] py-2.5 text-sm font-bold text-white transition hover:bg-[#1B2A4A] disabled:opacity-60"
                >
                  {signingIn ? 'Signing in…' : 'Sign in'}
                </button>
                <p className="mt-3 text-center text-xs text-[#94A3B8]">
                  Separate from your product session — signing in here will not affect your operator or teacher login.
                </p>
              </form>
            )}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[var(--bg)]">
      <header className="sticky top-0 z-40 bg-[var(--navy)]/95 backdrop-blur-md px-6 py-4 sm:px-8 border-b border-white/10 shadow-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-[8px] bg-[var(--emerald)] border-2 border-white/20 shadow-xs">
              <Shield className="h-4.5 w-4.5 text-white" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-white tracking-tight">Schools</h1>
              <p className="text-xs text-white/50 font-medium">
                {schools.length} {schools.length === 1 ? 'school' : 'schools'} provisioned
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2.5 sm:gap-3">
            <button
              onClick={openCreateModal}
              className="flex items-center gap-1.5 bg-[var(--emerald)] text-white border-2 border-[var(--navy)] rounded-[7px] font-bold px-4 py-2 hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[3px_3px_0_var(--navy)] transition-all text-xs sm:text-sm cursor-pointer shadow-sm"
            >
              <Plus className="h-4 w-4" /> Create School
            </button>
            <button
              onClick={fetchSchools}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-[7px] border border-white/10 bg-white/5 hover:border-white/25 hover:bg-white/10 transition-all text-xs font-semibold text-white/80 hover:text-white cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </button>
            <Link
              href="/admin/pilot-requests"
              className="px-3 py-1.5 rounded-[7px] border border-white/10 bg-white/5 hover:border-white/25 hover:bg-white/10 transition-all text-xs font-semibold text-white/80 hover:text-white"
            >
              Pilot requests
            </Link>
            <Link
              href="/admin"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-[7px] border border-white/10 bg-white/5 hover:border-white/25 hover:bg-white/10 transition-all text-xs font-semibold text-white/80 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Users
            </Link>
            <button
              onClick={handleSignOut}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-[7px] border border-white/10 bg-white/5 hover:border-white/25 hover:bg-white/10 transition-all text-xs font-semibold text-white/80 hover:text-white cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" /> Sign out
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-6 py-8 sm:px-8">
        {activeImpersonation && (
          <div className="mb-6 flex items-center justify-between gap-4 rounded-[12px] border-2 border-amber-500 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-950 shadow-xs">
            <div className="flex items-center gap-2.5 min-w-0">
              <Building2 className="h-4.5 w-4.5 shrink-0 text-amber-700" />
              <span className="truncate">
                Viewing as Operator for <strong className="font-bold text-amber-950">{activeImpersonation.schoolName}</strong> (Platform Support Mode)
              </span>
            </div>
            <button
              type="button"
              onClick={handleExitSupport}
              className="shrink-0 rounded-[7px] bg-[var(--navy)] border border-[var(--navy)] px-3 py-1.5 text-xs font-bold text-white shadow-xs transition hover:bg-[var(--navy-hover)] cursor-pointer"
            >
              Exit Support View
            </button>
          </div>
        )}

        <div className="mb-6 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-[var(--navy)]">Provisioned Schools</h2>
            <p className="text-xs text-[var(--slate)] font-medium">
              Manage schools, operator assignments, and learning philosophies.
            </p>
          </div>
        </div>

        {schools.length === 0 ? (
          <div className="rounded-[12px] border border-[var(--line)] bg-white p-12 text-center text-sm text-[var(--slate)]">
            No schools provisioned yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3.5">
            {schools.map((s) => {
              const initials = s.name
                .split(/\s+/)
                .filter(Boolean)
                .map((w) => w[0])
                .slice(0, 2)
                .join('')
                .toUpperCase() || 'SC'

              return (
                <article
                  key={s.id}
                  className="rounded-[12px] border border-[var(--line)] bg-white p-4.5 transition-all hover:border-[var(--navy)] hover:shadow-md"
                >
                  {/* Top Tier: School Info, Health Badge & Primary Actions */}
                  <div className="flex flex-col gap-3.5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-start gap-3.5 min-w-0">
                      {/* Monogram School Tile */}
                      <div className="w-10 h-10 rounded-[8px] border border-slate-200 bg-slate-100 text-slate-800 font-extrabold text-sm flex items-center justify-center shrink-0 shadow-xs">
                        {initials}
                      </div>

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-base font-bold text-[var(--navy)]">{s.name}</h2>
                          {(() => {
                            const badge = archetypeBadge(s.module_visibility)
                            return (
                              <span
                                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold ${badge.className}`}
                              >
                                {badge.label}
                              </span>
                            )
                          })()}
                          {s.philosophy && (
                            <span className="border border-slate-200 bg-slate-50 text-slate-700 rounded-[6px] px-2 py-0.5 text-xs font-semibold capitalize">
                              {s.philosophy}
                            </span>
                          )}
                          {/* Operational Health Indicator */}
                          {s.activeStudents > 0 ? (
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                              {s.activeStudents} Active Students
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-bold text-slate-700">
                              <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
                              Onboarding
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-slate-500 font-medium">
                          Operator:{' '}
                          {s.operator_email ? (
                            <a href={`mailto:${s.operator_email}`} className="font-semibold text-[var(--navy)] hover:text-[var(--emerald-dark)] underline transition-colors">
                              {s.operator_email}
                            </a>
                          ) : (
                            <span className="italic text-slate-400">unassigned</span>
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      {/* View as Operator button */}
                      <button
                        type="button"
                        onClick={() => handleViewAsOperator(s)}
                        disabled={impersonatingSchoolId === s.id}
                        className="bg-[var(--navy)] text-white border-2 border-[var(--navy)] rounded-[7px] px-3 py-1.5 text-xs font-bold hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[2px_2px_0_var(--navy)] transition-all inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer shadow-xs"
                        title={`View workspace as operator for ${s.name}`}
                      >
                        <Building2 className="h-3.5 w-3.5 text-[var(--emerald)]" />
                        <span>{impersonatingSchoolId === s.id ? 'Connecting...' : 'View as Operator'}</span>
                      </button>

                      <Link
                        href={`/admin/schools/${s.id}/config`}
                        className="bg-[var(--navy)] text-white border-2 border-[var(--navy)] rounded-[7px] px-3 py-1.5 text-xs font-bold hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[2px_2px_0_var(--navy)] transition-all inline-flex items-center gap-1.5 shadow-xs"
                        title={`Edit ${s.name}`}
                      >
                        <Pencil className="h-3.5 w-3.5 text-[var(--emerald)]" />
                        <span>Edit School</span>
                      </Link>
                      <button
                        type="button"
                        onClick={() => openEditModal(s)}
                        className="bg-white text-[var(--navy)] border border-[var(--line)] rounded-[7px] px-3 py-1.5 text-xs font-bold hover:border-[var(--navy)] transition-all inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
                        title={`Reassign the operator for ${s.name}`}
                      >
                        <UserCheck className="h-3.5 w-3.5 text-slate-500" />
                        <span>Operator</span>
                      </button>
                      <Link
                        href={`/settings?school_id=${s.id}`}
                        className="bg-white text-[var(--navy)] border border-[var(--line)] rounded-[7px] px-3 py-1.5 text-xs font-bold hover:border-[var(--navy)] transition-all inline-flex items-center gap-1.5 shadow-xs"
                        title="Open school settings"
                      >
                        <Settings className="h-3.5 w-3.5 text-slate-400" />
                        <span>Settings</span>
                      </Link>

                      {isSuperAdmin && (
                        <button
                          type="button"
                          onClick={() => openDeleteModal(s)}
                          className="bg-white text-red-600 border border-red-200 rounded-[7px] px-3 py-1.5 text-xs font-bold hover:bg-red-50 hover:border-red-300 transition-all inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
                          title={`Delete ${s.name}`}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-red-600" />
                          <span>Delete</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Bottom Tier: Metrics & Timestamp */}
                  <div className="mt-3.5 flex flex-col gap-2 border-t border-[var(--line)] pt-3 sm:flex-row sm:items-center sm:justify-between text-xs font-medium text-slate-600">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
                      <span className="inline-flex items-center gap-1.5" title="Active students">
                        <GraduationCap className="h-3.5 w-3.5 text-slate-400" />
                        <strong className="font-bold text-[var(--navy)]">{s.activeStudents}</strong>
                        {s.students > s.activeStudents ? `/${s.students}` : ''} students
                      </span>
                      <span className="inline-flex items-center gap-1.5" title="Families">
                        <UsersRound className="h-3.5 w-3.5 text-slate-400" />
                        <strong className="font-bold text-[var(--navy)]">{s.families}</strong> families
                      </span>

                      {/* 30-day MRR */}
                      <span className="inline-flex items-center gap-1.5" title="30-day MRR from paid tuition invoices">
                        <DollarSign className="h-3.5 w-3.5 text-slate-400" />
                        <span className="text-xs text-slate-500 font-medium">MRR:</span>
                        <strong className="font-bold text-[var(--navy)]">{s.mrr || '$0'}</strong>
                      </span>

                      {/* Overdue invoices indicator */}
                      {(s.overdueInvoices ?? 0) > 0 ? (
                        <span
                          className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-800"
                          title={`${s.overdueInvoices} overdue invoice${s.overdueInvoices === 1 ? '' : 's'}`}
                        >
                          <AlertCircle className="h-3.5 w-3.5 text-amber-600" />
                          <span>{s.overdueInvoices} Overdue</span>
                        </span>
                      ) : (
                        <span
                          className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-500"
                          title="No overdue invoices"
                        >
                          <span>0 Overdue</span>
                        </span>
                      )}
                    </div>

                    <span
                      className="shrink-0 text-left sm:text-right text-xs text-slate-400 font-medium"
                      title={s.lastActivityAt ? `Last active: ${new Date(s.lastActivityAt).toLocaleString()}` : undefined}
                    >
                      {s.lastActivityAt
                        ? `Active ${formatDistanceToNow(new Date(s.lastActivityAt), { addSuffix: true })}`
                        : formatDistanceToNow(new Date(s.created_at), { addSuffix: true })}
                    </span>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </div>

      {/* Modal: Create School */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            {createdProfile ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
                  <div className="flex items-center gap-2 text-[#0E9E72]">
                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-100">
                      <Check className="h-5 w-5 text-[#0E9E72]" />
                    </div>
                    <h2 className="text-lg font-bold text-[#0F172A]">School Created!</h2>
                  </div>
                  <button
                    onClick={() => {
                      setIsModalOpen(false)
                      setCreatedProfile(null)
                    }}
                    className="rounded-lg p-1 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-sm space-y-2">
                  <div className="flex justify-between">
                    <span className="text-[#64748B]">School:</span>
                    <strong className="text-[#0F172A] font-semibold">{createdProfile.school.name}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#64748B]">Operator Email:</span>
                    <strong className="text-[#0F172A] font-semibold">{createdProfile.operator.email}</strong>
                  </div>
                  {createdProfile.operator.contactName && (
                    <div className="flex justify-between">
                      <span className="text-[#64748B]">Leader Name:</span>
                      <strong className="text-[#0F172A] font-semibold">
                        {createdProfile.operator.contactName}
                      </strong>
                    </div>
                  )}
                  <div className="flex justify-between items-center border-t border-[#E2E8F0] pt-2">
                    <span className="text-[#64748B]">Temporary Password:</span>
                    <code className="rounded bg-white px-2 py-0.5 font-mono text-xs font-bold text-[#0F172A] border border-[#CBD5E1]">
                      {createdProfile.operator.temporaryPassword}
                    </code>
                  </div>
                  <div className="flex justify-between items-center text-xs text-[#64748B]">
                    <span>Portal Login:</span>
                    <a
                      href="https://school.doodlepad.ai/login"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-[#0E9E72] hover:underline"
                    >
                      school.doodlepad.ai/login <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>

                {createdProfile.emailSent ? (
                  <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-2.5 text-xs font-medium text-emerald-800 flex items-center gap-2">
                    <Check className="h-4 w-4 text-emerald-600 shrink-0" />
                    <span>Welcome email with portal link sent to <strong>{createdProfile.operator.email}</strong></span>
                  </div>
                ) : createdProfile.emailError ? (
                  <div className="rounded-lg bg-slate-50 border border-slate-200 p-2.5 text-xs text-slate-600 flex items-center gap-2">
                    <Mail className="h-4 w-4 text-slate-400 shrink-0" />
                    <span>Email not delivered ({createdProfile.emailError}). Share credentials manually below.</span>
                  </div>
                ) : null}

                <div className="pt-2 flex flex-col gap-2">
                  <button
                    onClick={copyCredentials}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#10B981] py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#0E9E72]"
                  >
                    {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                    {copied ? 'Copied to clipboard!' : 'Copy School Login & Invite Details'}
                  </button>
                  <button
                    onClick={() => {
                      setIsModalOpen(false)
                      setCreatedProfile(null)
                    }}
                    className="w-full rounded-lg border border-[#E2E8F0] py-2 text-sm font-semibold text-[#64748B] hover:bg-[#F8FAFC]"
                  >
                    Close
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleCreateProfile} className="space-y-4">
                <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
                  <div>
                    <h2 className="text-lg font-bold text-[#0F172A]">Create School</h2>
                    <p className="text-xs text-[#64748B]">
                      Provision a new microschool and set up its operator account.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="rounded-lg p-1 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                {pilotRequests.length > 0 && (
                  <div>
                    <label className="block text-xs font-bold text-[#64748B] uppercase tracking-wider mb-1">
                      Link Pilot Request (Optional)
                    </label>
                    <select
                      value={selectedPilotId}
                      onChange={(e) => handlePilotSelection(e.target.value)}
                      className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] outline-none focus:border-[#10B981]"
                    >
                      <option value="">None (Custom / Direct Client)</option>
                      {pilotRequests
                        .filter((p) => p.status !== 'won')
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.school_name} · {p.contact_name} ({p.email}) [{p.status}]
                          </option>
                        ))}
                    </select>
                  </div>
                )}

                <div>
                  <label className="block text-sm font-semibold text-[#0F172A]">
                    School / Microschool Name <span className="text-red-500">*</span>
                  </label>
                  <div className="relative mt-1">
                    <Building2 className="absolute left-3 top-2.5 h-4 w-4 text-[#94A3B8]" />
                    <input
                      type="text"
                      placeholder="e.g. Willow Creek Microschool"
                      value={schoolName}
                      onChange={(e) => setSchoolName(e.target.value)}
                      required
                      className="w-full rounded-lg border border-[#E2E8F0] pl-9 pr-3 py-2 text-sm text-[#0F172A] outline-none focus:border-[#10B981]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-sm font-semibold text-[#0F172A]">
                      Operator Email <span className="text-red-500">*</span>
                    </label>
                    <div className="relative mt-1">
                      <Mail className="absolute left-3 top-2.5 h-4 w-4 text-[#94A3B8]" />
                      <input
                        type="email"
                        placeholder="operator@school.org"
                        value={operatorEmail}
                        onChange={(e) => setOperatorEmail(e.target.value)}
                        required
                        className="w-full rounded-lg border border-[#E2E8F0] pl-9 pr-3 py-2 text-sm text-[#0F172A] outline-none focus:border-[#10B981]"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-[#0F172A]">Leader / Contact Name</label>
                    <div className="relative mt-1">
                      <User className="absolute left-3 top-2.5 h-4 w-4 text-[#94A3B8]" />
                      <input
                        type="text"
                        placeholder="e.g. Katelynn Stone"
                        value={contactName}
                        onChange={(e) => setContactName(e.target.value)}
                        className="w-full rounded-lg border border-[#E2E8F0] pl-9 pr-3 py-2 text-sm text-[#0F172A] outline-none focus:border-[#10B981]"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-sm font-semibold text-[#0F172A]">
                      Operational Archetype Preset
                    </label>
                    <select
                      value={selectedArchetype}
                      onChange={(e) =>
                        setSelectedArchetype(e.target.value as Exclude<SchoolArchetype, 'custom'>)
                      }
                      className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0F172A] outline-none focus:border-[#10B981]"
                    >
                      <option value="microschool">🎒 Microschool &amp; Studio (Default)</option>
                      <option value="hybrid_microschool">🌐 Hybrid Microschool</option>
                      <option value="childcare">🧸 Early Childhood &amp; Daycare</option>
                      <option value="elementary">🏫 Elementary Academy</option>
                    </select>
                    {ARCHETYPE_LABELS[selectedArchetype] && (
                      <p className="mt-1.5 text-xs text-slate-500 leading-relaxed">
                        {ARCHETYPE_LABELS[selectedArchetype].description}
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-[#0F172A]">Learning Philosophy</label>
                    <select
                      value={philosophy}
                      onChange={(e) => setPhilosophy(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0F172A] outline-none focus:border-[#10B981]"
                    >
                      {PHILOSOPHIES.map((p) => (
                        <option key={p.value} value={p.value}>
                          {p.label}
                        </option>
                      ))}
                    </select>
                    {PHILOSOPHY_DESCRIPTIONS[philosophy] && (
                      <p className="mt-1.5 text-xs text-slate-500 leading-relaxed">
                        {PHILOSOPHY_DESCRIPTIONS[philosophy]}
                      </p>
                    )}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <label className="block text-sm font-semibold text-[#0F172A]">Initial Password</label>
                    <button
                      type="button"
                      onClick={() => setInitialPassword(generateSecurePassword())}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#0E9E72] hover:underline"
                    >
                      <KeyRound className="h-3 w-3" /> Auto-generate
                    </button>
                  </div>
                  <div className="relative mt-1">
                    <KeyRound className="absolute left-3 top-2.5 h-4 w-4 text-[#94A3B8]" />
                    <input
                      type="text"
                      value={initialPassword}
                      onChange={(e) => setInitialPassword(e.target.value)}
                      required
                      minLength={8}
                      className="w-full rounded-lg border border-[#E2E8F0] pl-9 pr-3 py-2 font-mono text-sm text-[#0F172A] outline-none focus:border-[#10B981]"
                    />
                  </div>
                </div>

                {createError && (
                  <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-xs font-medium text-red-700">
                    {createError}
                  </div>
                )}

                <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#E2E8F0]">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="rounded-lg border border-[#E2E8F0] px-4 py-2 text-sm font-semibold text-[#64748B] hover:bg-[#F8FAFC]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={creating}
                    className="rounded-lg bg-[#10B981] px-5 py-2 text-sm font-bold text-white shadow-sm transition hover:bg-[#0E9E72] disabled:opacity-60"
                  >
                    {creating ? 'Creating school…' : 'Create School'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Modal: Edit School */}
      {isEditModalOpen && editingSchool && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <form onSubmit={handleEditSchool} className="space-y-4">
              <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
                <div>
                  <h2 className="text-lg font-bold text-[#0F172A]">Reassign Operator: {editingSchool.name}</h2>
                  <p className="text-xs text-[#64748B]">
                    Change who operates this school. The new operator will manage the school workspace. To edit capabilities, use Edit School.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIsEditModalOpen(false)
                    setEditingSchool(null)
                  }}
                  className="rounded-lg p-1 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div>
                <label className="block text-sm font-semibold text-[#0F172A]">
                  School / Microschool Name <span className="text-red-500">*</span>
                </label>
                <div className="relative mt-1">
                  <Building2 className="absolute left-3 top-2.5 h-4 w-4 text-[#94A3B8]" />
                  <input
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    required
                    maxLength={120}
                    placeholder="e.g. Willow Creek Microschool"
                    className="w-full rounded-lg border border-[#E2E8F0] pl-9 pr-3 py-2 text-sm text-[#0F172A] outline-none focus:border-[#10B981]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-[#0F172A]">Learning Philosophy</label>
                <select
                  value={editPhilosophy}
                  onChange={(e) => setEditPhilosophy(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0F172A] outline-none focus:border-[#10B981]"
                >
                  {PHILOSOPHIES.map((p) => (
                    <option key={p.value} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                </select>
                {PHILOSOPHY_DESCRIPTIONS[editPhilosophy] && (
                  <p className="mt-1.5 text-xs text-slate-500 leading-relaxed">
                    {PHILOSOPHY_DESCRIPTIONS[editPhilosophy]}
                  </p>
                )}
              </div>

              {/* Operator Assignment Section */}
              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#64748B]">
                    Operator Assignment
                  </label>
                  <span className="text-xs text-[#64748B]">
                    Current:{' '}
                    <strong className="text-[#0F172A] font-semibold">
                      {editingSchool.operator_email || 'Unassigned'}
                    </strong>
                  </span>
                </div>

                <div className="flex items-center gap-4 text-xs font-medium text-[#0F172A]">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="operatorMode"
                      value="existing"
                      checked={editOperatorMode === 'existing'}
                      onChange={() => setEditOperatorMode('existing')}
                      className="text-[#10B981] focus:ring-[#10B981]"
                    />
                    <span>Select Platform User</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="operatorMode"
                      value="new"
                      checked={editOperatorMode === 'new'}
                      onChange={() => setEditOperatorMode('new')}
                      className="text-[#10B981] focus:ring-[#10B981]"
                    />
                    <span>Enter New Operator Email</span>
                  </label>
                </div>

                {editOperatorMode === 'existing' ? (
                  <div className="space-y-2">
                    {availableUsers.length > 8 && (
                      <input
                        type="text"
                        placeholder="Search users by name or email…"
                        value={operatorSearch}
                        onChange={(e) => setOperatorSearch(e.target.value)}
                        className="w-full rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs text-[#0F172A] outline-none focus:border-[#10B981]"
                      />
                    )}
                    <select
                      value={editOperatorId}
                      onChange={(e) => setEditOperatorId(e.target.value)}
                      className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] outline-none focus:border-[#10B981]"
                    >
                      <option value="">-- Keep Current Operator --</option>
                      <option value="__unassigned__">Remove Operator (Unassign)</option>
                      {filteredUsers.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.name ? `${u.name} (${u.email})` : u.email}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div className="relative">
                    <Mail className="absolute left-3 top-2.5 h-4 w-4 text-[#94A3B8]" />
                    <input
                      type="email"
                      value={editOperatorEmail}
                      onChange={(e) => setEditOperatorEmail(e.target.value)}
                      placeholder="operator@school.org"
                      className="w-full rounded-lg border border-[#E2E8F0] bg-white pl-9 pr-3 py-2 text-xs text-[#0F172A] outline-none focus:border-[#10B981]"
                    />
                  </div>
                )}
              </div>

              {/* Manage School Users & Permissions Quick Link */}
              <div className="rounded-xl border border-emerald-100 bg-emerald-50/70 p-3.5 text-xs text-emerald-950">
                <div className="flex items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <p className="font-bold text-emerald-900">Manage School Staff &amp; User Permissions</p>
                    <p className="text-emerald-700">
                      View and manage all guides, students, and family accounts assigned to this school.
                    </p>
                  </div>
                  <Link
                    href={`/admin?schoolId=${editingSchool.id}`}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-3 py-1.5 font-bold text-white hover:bg-[#1B2A4A] transition shrink-0 shadow-xs"
                  >
                    <Users className="h-3.5 w-3.5" />
                    <span>Manage Users</span>
                    <ExternalLink className="h-3 w-3 opacity-70" />
                  </Link>
                </div>
              </div>

              {/* Operational Archetype & Lego Modules */}
              <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-[#64748B]">
                      Operational Archetype &amp; Lego Modules
                    </label>
                    <p className="text-[11px] text-[#64748B]">
                      Configure enabled surfaces and feature modules for this school tenant.
                    </p>
                  </div>
                  {(() => {
                    const badge = archetypeBadge(editModuleVisibility)
                    return (
                      <span
                        className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-semibold ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                    )
                  })()}
                </div>

                {/* Archetype Quick Presets */}
                <div>
                  <div className="text-[11px] font-semibold text-[#0F172A] mb-1.5">
                    Apply Archetype Preset:
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <button
                      type="button"
                      onClick={() => setEditModuleVisibility({ ...ARCHETYPE_PRESETS.microschool, school_model: 'microschool' })}
                      className={`flex flex-col items-center justify-center rounded-lg border p-2 text-center transition ${
                        detectArchetype(editModuleVisibility) === 'microschool'
                          ? 'border-emerald-500 bg-emerald-50/80 text-emerald-950 font-semibold ring-1 ring-emerald-500'
                          : 'border-[#E2E8F0] bg-white text-[#0F172A] hover:bg-slate-50'
                      }`}
                    >
                      <span className="text-sm">🎒</span>
                      <span className="text-xs font-bold">Microschool</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditModuleVisibility({ ...ARCHETYPE_PRESETS.hybrid_microschool, school_model: 'hybrid_microschool' })}
                      className={`flex flex-col items-center justify-center rounded-lg border p-2 text-center transition ${
                        detectArchetype(editModuleVisibility) === 'hybrid_microschool'
                          ? 'border-sky-500 bg-sky-50/80 text-sky-950 font-semibold ring-1 ring-sky-500'
                          : 'border-[#E2E8F0] bg-white text-[#0F172A] hover:bg-slate-50'
                      }`}
                    >
                      <span className="text-sm">🌐</span>
                      <span className="text-xs font-bold">Hybrid</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditModuleVisibility({ ...ARCHETYPE_PRESETS.childcare, school_model: 'childcare' })}
                      className={`flex flex-col items-center justify-center rounded-lg border p-2 text-center transition ${
                        detectArchetype(editModuleVisibility) === 'childcare'
                          ? 'border-amber-500 bg-amber-50/80 text-amber-950 font-semibold ring-1 ring-amber-500'
                          : 'border-[#E2E8F0] bg-white text-[#0F172A] hover:bg-slate-50'
                      }`}
                    >
                      <span className="text-sm">🧸</span>
                      <span className="text-xs font-bold">Childcare</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditModuleVisibility({ ...ARCHETYPE_PRESETS.elementary, school_model: 'elementary' })}
                      className={`flex flex-col items-center justify-center rounded-lg border p-2 text-center transition ${
                        detectArchetype(editModuleVisibility) === 'elementary'
                          ? 'border-blue-500 bg-blue-50/80 text-blue-950 font-semibold ring-1 ring-blue-500'
                          : 'border-[#E2E8F0] bg-white text-[#0F172A] hover:bg-slate-50'
                      }`}
                    >
                      <span className="text-sm">🏫</span>
                      <span className="text-xs font-bold">Elementary</span>
                    </button>
                  </div>
                </div>

                {/* Individual Module Toggles */}
                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-[#64748B]">
                    <span>Lego Modules</span>
                    <span>
                      {MODULE_SETTINGS.filter((m) => editModuleVisibility[m.key]).length} of{' '}
                      {MODULE_SETTINGS.length} enabled
                    </span>
                  </div>
                  <div className="max-h-48 space-y-1.5 overflow-y-auto pr-1">
                    {MODULE_SETTINGS.map((item) => {
                      const enabled = Boolean(editModuleVisibility[item.key])
                      return (
                        <div
                          key={item.key}
                          className="flex items-center justify-between rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5"
                        >
                          <div className="pr-2 min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-bold text-[#0F172A] truncate">
                                {item.label}
                              </span>
                              <span className="text-[9px] font-semibold uppercase tracking-wider text-[#64748B] bg-slate-100 px-1 py-0.5 rounded shrink-0">
                                {item.category}
                              </span>
                            </div>
                            <p className="text-[10px] text-[#64748B] truncate">{item.description}</p>
                          </div>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={enabled}
                            aria-label={`Toggle ${item.label}`}
                            onClick={() =>
                              setEditModuleVisibility((prev) => ({
                                ...prev,
                                [item.key]: !prev[item.key],
                              }))
                            }
                            className={`relative inline-flex h-4 w-7 shrink-0 cursor-pointer rounded-full border border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                              enabled ? 'bg-[#10B981]' : 'bg-slate-300'
                            }`}
                          >
                            <span
                              className={`pointer-events-none inline-block h-3 w-3 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                                enabled ? 'translate-x-3' : 'translate-x-0'
                              }`}
                            />
                          </button>
                        </div>
                      )
                    })}
                  </div>
                </div>
              </div>

              {editError && (
                <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-xs font-medium text-red-700">
                  {editError}
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => {
                    setIsEditModalOpen(false)
                    setEditingSchool(null)
                  }}
                  className="rounded-lg border border-[#E2E8F0] px-4 py-2 text-sm font-semibold text-[#64748B] hover:bg-[#F8FAFC]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editSaving}
                  className="rounded-lg bg-[#10B981] px-5 py-2 text-sm font-bold text-white shadow-sm transition hover:bg-[#0E9E72] disabled:opacity-60"
                >
                  {editSaving ? 'Saving changes…' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Delete School (Super Admin only) */}
      {isDeleteModalOpen && deletingSchool && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <form onSubmit={handleDeleteSchool} className="space-y-4">
              <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-red-50 text-red-600">
                    <Trash2 className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-[#0F172A]">Delete School: {deletingSchool.name}</h2>
                    <p className="text-xs text-red-600 font-medium">Super Admin permanent deletion</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closeDeleteModal}
                  disabled={deleteLoading}
                  className="rounded-lg p-1 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A] disabled:opacity-50"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="rounded-xl border border-red-200 bg-red-50/70 p-3.5 text-xs text-red-900 leading-relaxed space-y-1.5">
                <div className="flex items-center gap-1.5 font-bold text-red-700">
                  <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
                  <span>Permanent Action</span>
                </div>
                <p>
                  This action is permanent and cannot be undone. All classes, student records, invoices, attendance, and school configurations will be permanently removed.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0F172A]">
                  Type <span className="font-mono font-bold text-red-700 selection:bg-red-100 select-all">&quot;{deletingSchool.name}&quot;</span> to enable deletion:
                </label>
                <input
                  type="text"
                  value={deleteConfirmInput}
                  onChange={(e) => setDeleteConfirmInput(e.target.value)}
                  placeholder={`Type "${deletingSchool.name}" to enable deletion`}
                  disabled={deleteLoading}
                  className="mt-2 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm text-[#0F172A] outline-none focus:border-red-500 font-medium placeholder:text-[#94A3B8]"
                  autoFocus
                />
              </div>

              {deleteError && (
                <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-xs font-medium text-red-700">
                  {deleteError}
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={closeDeleteModal}
                  disabled={deleteLoading}
                  className="rounded-lg border border-[#E2E8F0] px-4 py-2 text-sm font-semibold text-[#64748B] hover:bg-[#F8FAFC] disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={deleteLoading || deleteConfirmInput.trim() !== deletingSchool.name}
                  className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-5 py-2 text-sm font-bold text-white shadow-sm transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {deleteLoading ? (
                    <>
                      <RefreshCw className="h-4 w-4 animate-spin" />
                      <span>Deleting permanently…</span>
                    </>
                  ) : (
                    <span>Delete Permanently</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-6 right-6 bg-[#0F172A] text-white px-4 py-3 rounded-xl shadow-lg text-sm font-medium z-50 flex items-center gap-2 border border-slate-700 animate-in slide-in-from-bottom-2 duration-150">
          <Check className="h-4 w-4 text-[#10B981]" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  )
}

export default function SchoolsPage() {
  return (
    <Suspense fallback={<BrandLoader fullPage message="Loading schools…" submessage="Syncing campus directory" />}>
      <SchoolsContent />
    </Suspense>
  )
}
