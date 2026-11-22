'use client'

import { useState, useCallback, useEffect, useMemo, Suspense, type FormEvent } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'

import {
  Trash2,
  CheckCircle,
  KeyRound,
  ShieldOff,
  Shield,
  RefreshCw,
  Search,
  X,
  LogOut,
  UserPlus,
  UserCog,
  Crown,
  School,
  GraduationCap,
  Users,
  BookOpen,
  Check,
  AlertCircle,
  Sliders,
  ChevronDown,
} from 'lucide-react'
import { formatDistanceToNow } from 'date-fns'
import { BrandLoader } from '@/components/brand/BrandLoader'
import {
  PlatformRole,
  RoleConfig,
  ROLE_CONFIGS,
  ALL_ROLES,
  PERMISSION_DEFINITIONS,
  ROLE_DEFAULT_PERMISSIONS,
  canActorAssignRole,
} from '@/lib/role-hierarchy'

interface SchoolOption {
  id: string
  name: string
  philosophy: string
}

interface UserRecord {
  id: string
  email: string
  fullName?: string
  created_at: string
  last_sign_in_at: string | null
  email_confirmed_at: string | null
  banned_until: string | null
  role: PlatformRole
  roleConfig: RoleConfig
  permissions: string[]
  school: SchoolOption | null
  studentCount: number
  activeStudents: number
  isPrimarySuperAdmin: boolean
  canEdit: boolean
  editDisabledReason: string | null
  canDelete: boolean
}

type RoleFilterTab = 'all' | 'admins' | 'school_admins' | 'teachers' | 'parents' | 'students'

const ROLE_DOTS: Record<PlatformRole, string> = {
  super_admin: 'bg-purple-500',
  admin: 'bg-blue-500',
  school_admin: 'bg-emerald-500',
  teacher: 'bg-teal-500',
  parent: 'bg-amber-500',
  student: 'bg-indigo-500',
}

const ROLE_TEXT: Record<PlatformRole, string> = {
  super_admin: 'text-purple-700',
  admin: 'text-blue-700',
  school_admin: 'text-emerald-700',
  teacher: 'text-teal-700',
  parent: 'text-amber-700',
  student: 'text-indigo-700',
}

function generateSecurePassword() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*'
  let pass = ''
  for (let i = 0; i < 14; i++) {
    pass += chars.charAt(Math.floor(Math.random() * chars.length))
  }
  return pass
}

function AdminContent() {
  const searchParams = useSearchParams()
  const querySchoolId = searchParams.get('schoolId')
  const [access, setAccess] = useState<'checking' | 'allowed' | 'signin' | 'denied'>('checking')
  const [users, setUsers] = useState<UserRecord[]>([])
  const [schools, setSchools] = useState<SchoolOption[]>([])
  const [actorRole, setActorRole] = useState<PlatformRole | null>(null)
  const [actorEmail, setActorEmail] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [selectedRoleTab, setSelectedRoleTab] = useState<RoleFilterTab>('all')
  const [selectedSchoolFilter, setSelectedSchoolFilter] = useState<string>(querySchoolId || 'all')
  const [actionLoading, setActionLoading] = useState<string | null>(null)
  const [toast, setToast] = useState('')

  // Edit User modal state
  const [editingUser, setEditingUser] = useState<UserRecord | null>(null)
  const [editRole, setEditRole] = useState<PlatformRole>('student')
  const [editSchoolId, setEditSchoolId] = useState<string>('')
  const [editFullName, setEditFullName] = useState<string>('')
  const [editPermissions, setEditPermissions] = useState<string[]>([])
  const [editSaving, setEditSaving] = useState(false)
  const [editError, setEditError] = useState('')

  // Add User modal state
  const [isAddUserOpen, setIsAddUserOpen] = useState(false)
  const [addEmail, setAddEmail] = useState('')
  const [addPassword, setAddPassword] = useState('')
  const [addFullName, setAddFullName] = useState('')
  const [addRole, setAddRole] = useState<PlatformRole>('teacher')
  const [addSchoolId, setAddSchoolId] = useState('')
  const [addPermissions, setAddPermissions] = useState<string[]>([])
  const [addConfirmEmail, setAddConfirmEmail] = useState(true)
  const [addSaving, setAddSaving] = useState(false)
  const [addError, setAddError] = useState('')

  // Reset password modal state
  const [resetModal, setResetModal] = useState<UserRecord | null>(null)
  const [newPassword, setNewPassword] = useState('')

  // Sign in state
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [signingIn, setSigningIn] = useState(false)
  const [signInError, setSignInError] = useState('')

  const showToast = (msg: string) => {
    setToast(msg)
    setTimeout(() => setToast(''), 3500)
  }

  const applyUsers = useCallback(
    (
      status: number,
      data: {
        users?: UserRecord[]
        schools?: SchoolOption[]
        actorRole?: PlatformRole
        actorEmail?: string
      },
    ) => {
      if (status === 401) setAccess('signin')
      else if (status === 403) setAccess('denied')
      else {
        setAccess('allowed')
        setUsers(data.users || [])
        setSchools(data.schools || [])
        setActorRole(data.actorRole || null)
        setActorEmail(data.actorEmail || null)
      }
      setLoading(false)
    },
    [],
  )

  const fetchUsers = useCallback(
    () =>
      fetch('/api/admin/users').then(async (res) =>
        applyUsers(res.status, res.ok ? await res.json() : {}),
      ),
    [applyUsers],
  )

  useEffect(() => {
    fetchUsers()
  }, [fetchUsers])

  useEffect(() => {
    if (querySchoolId) {
      setSelectedSchoolFilter(querySchoolId)
    }
  }, [querySchoolId])

  const refresh = () => {
    setLoading(true)
    fetchUsers()
  }

  const apiCall = async (url: string, method: string, body?: object) => {
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    })
    return res.json()
  }

  const handleAction = async (userId: string, action: string, value?: string) => {
    setActionLoading(`${userId}-${action}`)
    const data = await apiCall('/api/admin/users', 'PATCH', { userId, action, value })
    if (data.success) {
      showToast(
        action === 'confirm_email'
          ? 'Email confirmed ✓'
          : action === 'reset_password'
          ? 'Password updated ✓'
          : action === 'ban'
          ? value
            ? 'User banned ✓'
            : 'User unbanned ✓'
          : 'Done ✓',
      )
      refresh()
    } else {
      showToast(`Error: ${data.error}`)
    }
    setActionLoading(null)
  }

  const handleDelete = async (user: UserRecord) => {
    if (!user.canDelete) {
      showToast(user.editDisabledReason || 'Cannot delete this user due to hierarchy rules.')
      return
    }
    if (!confirm(`Delete ${user.email} and all associated data? This cannot be undone.`)) return
    setActionLoading(`${user.id}-delete`)
    const data = await apiCall(`/api/admin/users?id=${user.id}`, 'DELETE')
    if (data.success) {
      showToast('User deleted ✓')
      setUsers((prev) => prev.filter((u) => u.id !== user.id))
    } else {
      showToast(`Error: ${data.error}`)
    }
    setActionLoading(null)
  }

  const handleResetPassword = async () => {
    if (!resetModal || newPassword.length < 8) return
    await handleAction(resetModal.id, 'reset_password', newPassword)
    setResetModal(null)
    setNewPassword('')
  }

  // Open Edit Role & Permissions modal
  const openEditModal = (user: UserRecord) => {
    if (!user.canEdit) {
      showToast(user.editDisabledReason || 'You do not have permission to edit this user.')
      return
    }
    setEditingUser(user)
    setEditRole(user.role)
    setEditSchoolId(user.school?.id || '')
    setEditFullName(user.fullName || '')
    setEditPermissions([...user.permissions])
    setEditError('')
  }

  const handleSaveEdit = async () => {
    if (!editingUser) return
    setEditSaving(true)
    setEditError('')

    const res = await apiCall('/api/admin/users', 'PATCH', {
      userId: editingUser.id,
      action: 'update_role_and_permissions',
      role: editRole,
      schoolId: editSchoolId || null,
      permissions: editPermissions,
      fullName: editFullName,
    })

    if (res.success) {
      showToast('Role and permissions updated ✓')
      setEditingUser(null)
      refresh()
    } else {
      setEditError(res.error || 'Failed to update user.')
    }
    setEditSaving(false)
  }

  // Open Add User modal
  const openAddUserModal = () => {
    const defaultRole: PlatformRole = actorRole === 'super_admin' ? 'school_admin' : 'teacher'
    setAddEmail('')
    setAddPassword(generateSecurePassword())
    setAddFullName('')
    setAddRole(defaultRole)
    setAddSchoolId(schools[0]?.id || '')
    setAddPermissions([...(ROLE_DEFAULT_PERMISSIONS[defaultRole] || [])])
    setAddConfirmEmail(true)
    setAddError('')
    setIsAddUserOpen(true)
  }

  const handleCreateUser = async (e: FormEvent) => {
    e.preventDefault()
    setAddSaving(true)
    setAddError('')

    const res = await apiCall('/api/admin/users', 'POST', {
      email: addEmail.trim(),
      password: addPassword,
      fullName: addFullName.trim(),
      role: addRole,
      schoolId: addSchoolId || null,
      permissions: addPermissions,
      confirmEmail: addConfirmEmail,
    })

    if (res.success) {
      showToast(`User ${addEmail} created ✓`)
      setIsAddUserOpen(false)
      refresh()
    } else {
      setAddError(res.error || 'Failed to create user.')
    }
    setAddSaving(false)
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
    fetchUsers()
  }

  const handleSignOut = async () => {
    await fetch('/api/admin/auth/logout', { method: 'POST' })
    setUsers([])
    setEmail('')
    setPassword('')
    setAccess('signin')
  }

  // Filtered users calculation
  const filtered = useMemo(() => {
    return users.filter((u) => {
      // Role tab filter
      if (selectedRoleTab === 'admins') {
        if (u.role !== 'super_admin' && u.role !== 'admin') return false
      } else if (selectedRoleTab === 'school_admins') {
        if (u.role !== 'school_admin') return false
      } else if (selectedRoleTab === 'teachers') {
        if (u.role !== 'teacher') return false
      } else if (selectedRoleTab === 'parents') {
        if (u.role !== 'parent') return false
      } else if (selectedRoleTab === 'students') {
        if (u.role !== 'student') return false
      }

      // School dropdown filter
      if (selectedSchoolFilter !== 'all') {
        if (u.school?.id !== selectedSchoolFilter) return false
      }

      // Search filter
      if (search.trim()) {
        const query = search.toLowerCase()
        const matchEmail = u.email?.toLowerCase().includes(query)
        const matchName = u.fullName?.toLowerCase().includes(query)
        const matchSchool = u.school?.name?.toLowerCase().includes(query)
        const matchRole = u.roleConfig?.label?.toLowerCase().includes(query)
        if (!matchEmail && !matchName && !matchSchool && !matchRole) return false
      }

      return true
    })
  }, [users, selectedRoleTab, selectedSchoolFilter, search])

  // Stats calculation
  const stats = useMemo(() => {
    return {
      total: users.length,
      platformAdmins: users.filter((u) => u.role === 'super_admin' || u.role === 'admin').length,
      schoolAdmins: users.filter((u) => u.role === 'school_admin').length,
      teachers: users.filter((u) => u.role === 'teacher').length,
      parents: users.filter((u) => u.role === 'parent').length,
      students: users.filter((u) => u.role === 'student').length,
      confirmed: users.filter((u) => u.email_confirmed_at).length,
      unconfirmed: users.filter((u) => !u.email_confirmed_at).length,
    }
  }, [users])

  // Group permission definitions by category
  const permissionCategories = useMemo(() => {
    const cats: Record<string, typeof PERMISSION_DEFINITIONS> = {
      Platform: [],
      'School Operations': [],
      'Curriculum & Teaching': [],
      'Family & Student': [],
    }
    for (const p of PERMISSION_DEFINITIONS) {
      if (cats[p.category]) cats[p.category].push(p)
    }
    return cats
  }, [])

  // ── Access gate ──
  if (access !== 'allowed') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-[#0F172A] to-[#1B2A4A] p-4">
        <div className="w-full max-w-sm">
          <div className="mb-8 text-center">
            <div className="mb-3 inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-[#10B981]">
              <Shield className="h-7 w-7 text-white" />
            </div>
            <h1 className="text-2xl font-bold text-white">Doodlepad Admin</h1>
            <p className="mt-1 text-sm text-white/50">Internal · company access only</p>
          </div>
          <div className="rounded-2xl bg-white p-8 shadow-2xl">
            {access === 'checking' && (
              <p role="status" className="text-center text-sm text-[#64748B]">
                Checking access…
              </p>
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
              </form>
            )}
            {access === 'denied' && (
              <div className="space-y-4 text-center">
                <p role="alert" className="text-sm text-[#64748B]">
                  This account doesn&rsquo;t have admin access.
                </p>
                <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="inline-flex items-center justify-center rounded-lg bg-[#0F172A] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#1B2A4A]"
                  >
                    Sign out &amp; switch account
                  </button>
                  <Link
                    href="/dashboard"
                    className="inline-flex items-center justify-center rounded-lg border border-[#E2E8F0] px-4 py-2.5 text-xs font-bold text-[#64748B] transition hover:bg-[#F8FAFC]"
                  >
                    Back to the app
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    )
  }

  // ── Admin dashboard ──
  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      {/* Top Header */}
      <header className="sticky top-0 z-40 bg-[var(--navy)]/95 backdrop-blur-md px-6 py-4 sm:px-8 border-b border-white/10 shadow-sm flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-[8px] bg-[var(--emerald)] flex items-center justify-center border-2 border-white/20 shadow-xs text-white">
            <Shield className="h-4.5 w-4.5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-white font-bold text-lg tracking-tight">Doodlepad Admin</h1>
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--emerald)]">
                • Platform
              </span>
            </div>
            <p className="text-white/50 text-xs font-medium">Hierarchy &amp; User Management</p>
          </div>
        </div>
        <div className="flex items-center gap-2.5 sm:gap-3">
          <Link
            href="/admin/schools"
            className="px-3 py-1.5 rounded-[7px] border border-white/10 bg-white/5 hover:border-white/25 hover:bg-white/10 transition-all text-xs font-semibold text-white/80 hover:text-white"
          >
            Schools
          </Link>
          <Link
            href="/admin/pilot-requests"
            className="px-3 py-1.5 rounded-[7px] border border-white/10 bg-white/5 hover:border-white/25 hover:bg-white/10 transition-all text-xs font-semibold text-white/80 hover:text-white"
          >
            Pilot Requests
          </Link>
          <button
            onClick={handleSignOut}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-[7px] border border-white/10 bg-white/5 hover:border-white/25 hover:bg-white/10 transition-all text-xs font-semibold text-white/80 hover:text-white cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" /> Sign out
          </button>
        </div>
      </header>

      <div className="p-6 sm:p-8 max-w-7xl mx-auto space-y-6">
        {/* Signed In Hierarchy Status Banner */}
        <div className="bg-gradient-to-r from-[var(--navy)] to-[#1E293B] text-white rounded-[12px] p-5 shadow-sm border border-slate-700/60 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-[8px] bg-purple-500/20 border border-purple-400/30 flex items-center justify-center text-purple-300 shrink-0">
              <Crown className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs uppercase font-bold text-purple-300 tracking-wider">
                  Active Operator
                </span>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-purple-200">
                  <span className="h-1.5 w-1.5 rounded-full bg-purple-400" />
                  {actorRole === 'super_admin' ? 'Level 1 · Super Admin' : 'Level 2 · Platform Admin'}
                </span>
              </div>
              <p className="text-sm font-bold text-white mt-0.5">
                {actorEmail}{' '}
                <span className="text-xs font-normal text-slate-300">
                  — You have hierarchical authority to manage and edit all users at your level and below.
                </span>
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={openAddUserModal}
              className="inline-flex items-center gap-1.5 bg-[var(--emerald)] text-white border-2 border-[var(--navy)] rounded-[7px] font-bold px-4 py-2 hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[3px_3px_0_var(--navy)] transition-all text-xs sm:text-sm cursor-pointer shadow-sm"
            >
              <UserPlus className="h-4 w-4" />
              Add User
            </button>
          </div>
        </div>

        {/* Stats Row */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            {
              label: 'Total Users',
              value: stats.total,
              sub: `${stats.confirmed} confirmed`,
              color: 'text-[var(--navy)]',
            },
            {
              label: 'Platform & School Admins',
              value: stats.platformAdmins + stats.schoolAdmins,
              sub: `${stats.platformAdmins} platform · ${stats.schoolAdmins} school`,
              color: 'text-purple-700',
            },
            {
              label: 'Teachers & Guides',
              value: stats.teachers,
              sub: 'Across all schools',
              color: 'text-[var(--emerald-dark)]',
            },
            {
              label: 'Families & Students',
              value: stats.parents + stats.students,
              sub: `${stats.parents} parents · ${stats.students} students`,
              color: 'text-blue-700',
            },
          ].map((stat) => (
            <div
              key={stat.label}
              className="bg-white rounded-[12px] border border-[var(--line)] p-4 shadow-xs transition-all hover:border-[var(--navy)]"
            >
              <p className="text-xs font-semibold text-[var(--slate)] mb-1">{stat.label}</p>
              <p className={`text-2xl font-extrabold ${stat.color}`}>{stat.value}</p>
              <p className="text-[11px] text-[var(--slate-light)] mt-1 font-medium">{stat.sub}</p>
            </div>
          ))}
        </div>

        {/* Main Users Card */}
        <div className="bg-white rounded-[12px] border border-[var(--line)] shadow-sm overflow-hidden">
          {/* Controls Bar */}
          <div className="p-4 sm:p-5 border-b border-[var(--line)]">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-bold text-base sm:text-lg text-[var(--navy)]">User Management</h2>
                <p className="text-xs text-[var(--slate)] font-medium">
                  Manage platform users, roles, school associations, and permission sets.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                {/* Role Selector Filter */}
                <div className="relative flex items-center gap-1.5 bg-[var(--bg)] border border-[var(--line)] rounded-[7px] px-2.5 py-1.5 shadow-2xs hover:border-slate-400 transition-all">
                  <Shield className="h-4 w-4 text-[var(--slate)] shrink-0" />
                  <select
                    value={selectedRoleTab}
                    onChange={(e) => setSelectedRoleTab(e.target.value as RoleFilterTab)}
                    className="appearance-none bg-transparent text-xs font-bold text-[var(--navy)] outline-none cursor-pointer pr-5"
                  >
                    <option value="all">All Roles ({users.length})</option>
                    <option value="admins">Platform Admins ({stats.platformAdmins})</option>
                    <option value="school_admins">School Admins ({stats.schoolAdmins})</option>
                    <option value="teachers">Teachers ({stats.teachers})</option>
                    <option value="parents">Parents ({stats.parents})</option>
                    <option value="students">Students ({stats.students})</option>
                  </select>
                  <ChevronDown className="h-3.5 w-3.5 text-[var(--slate)] pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
                </div>

                {/* School Selector Filter */}
                <div className="relative flex items-center gap-1.5 bg-[var(--bg)] border border-[var(--line)] rounded-[7px] px-2.5 py-1.5 shadow-2xs hover:border-slate-400 transition-all">
                  <School className="h-4 w-4 text-[var(--slate)] shrink-0" />
                  <select
                    value={selectedSchoolFilter}
                    onChange={(e) => setSelectedSchoolFilter(e.target.value)}
                    className="appearance-none bg-transparent text-xs font-bold text-[var(--navy)] outline-none cursor-pointer pr-5"
                  >
                    <option value="all">All Schools ({schools.length})</option>
                    {schools.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="h-3.5 w-3.5 text-[var(--slate)] pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
                </div>

                {/* Search */}
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search name, email, school..."
                    className="pl-8 pr-3 py-1.5 text-xs font-medium border border-[var(--line)] rounded-[7px] focus:outline-none focus:border-[var(--navy)] w-48 sm:w-56 shadow-2xs transition-all"
                  />
                </div>

                <button
                  onClick={refresh}
                  title="Refresh list"
                  className="p-1.5 text-slate-500 hover:text-[var(--navy)] rounded-[7px] border border-[var(--line)] bg-white hover:border-[var(--navy)] transition-all cursor-pointer shadow-2xs"
                >
                  <RefreshCw className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Table */}
          {loading ? (
            <div className="p-8 space-y-3">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-16 bg-slate-100 rounded-[8px] animate-pulse" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-12 text-center text-slate-400">
              <Users className="h-8 w-8 mx-auto mb-2 opacity-40" />
              <p className="text-sm font-medium">No users match your filters.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="bg-[var(--bg-soft)] text-[11px] font-bold text-slate-600 uppercase tracking-wider border-b border-[var(--line)]">
                    <th className="px-5 py-3.5 text-left">User &amp; Hierarchy Level</th>
                    <th className="px-5 py-3.5 text-left">School Affiliation</th>
                    <th className="px-5 py-3.5 text-left">Permissions</th>
                    <th className="px-5 py-3.5 text-left">Status</th>
                    <th className="px-5 py-3.5 text-left">Joined</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line)] text-sm">
                  {filtered.map((user) => {
                    const isBanned = user.banned_until && new Date(user.banned_until) > new Date()
                    const isConfirmed = !!user.email_confirmed_at
                    const cfg = user.roleConfig || ROLE_CONFIGS[user.role]
                    const isLoading = (a: string) => actionLoading === `${user.id}-${a}`
                    const initials = user.fullName
                      ? user.fullName
                          .split(/\s+/)
                          .filter(Boolean)
                          .map((w) => w[0])
                          .slice(0, 2)
                          .join('')
                          .toUpperCase()
                      : user.email.slice(0, 2).toUpperCase()

                    const roleBadgeStyle: Record<PlatformRole, string> = {
                      super_admin: 'border-purple-200 bg-purple-50 text-purple-800',
                      admin: 'border-blue-200 bg-blue-50 text-blue-800',
                      school_admin: 'border-emerald-200 bg-emerald-50 text-emerald-800',
                      teacher: 'border-teal-200 bg-teal-50 text-teal-800',
                      parent: 'border-amber-200 bg-amber-50 text-amber-800',
                      student: 'border-indigo-200 bg-indigo-50 text-indigo-800',
                    }

                    return (
                      <tr
                        key={user.id}
                        className={`hover:bg-slate-50/80 transition-colors ${
                          isBanned ? 'opacity-60 bg-red-50/20' : ''
                        }`}
                      >
                        {/* User Column */}
                        <td className="px-5 py-3.5">
                          <div className="flex items-start gap-3">
                            {/* User Monogram (36x36px rounded-[8px] bg-slate-100 text-slate-800 font-bold) */}
                            <div className="w-9 h-9 rounded-[8px] bg-slate-100 text-slate-800 font-bold text-xs flex items-center justify-center shrink-0 border border-slate-200 shadow-2xs mt-0.5">
                              {initials}
                            </div>
                            <div className="space-y-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <p className="font-bold text-[var(--navy)] leading-snug">
                                  {user.fullName || user.email.split('@')[0]}
                                </p>
                                {user.isPrimarySuperAdmin && (
                                  <span className="inline-flex items-center gap-1 rounded-[6px] border border-purple-200 bg-purple-50 px-2 py-0.5 text-[11px] font-bold text-purple-700">
                                    <Crown className="h-3 w-3 text-purple-600" /> Super Admin
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-slate-500 font-mono">{user.email}</p>
                              <div>
                                <span
                                  className={`inline-flex items-center gap-1.5 rounded-[6px] border px-2 py-0.5 text-xs font-bold ${roleBadgeStyle[user.role] || 'border-slate-200 bg-slate-50 text-slate-700'}`}
                                >
                                  <span className={`h-1.5 w-1.5 rounded-full ${ROLE_DOTS[user.role] || 'bg-slate-400'}`} />
                                  {cfg.label}
                                </span>
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* School Column */}
                        <td className="px-5 py-3.5">
                          {user.school ? (
                            <div className="space-y-0.5">
                              <div className="flex items-center gap-1.5 text-[var(--navy)] font-semibold text-xs">
                                <School className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                                <span>{user.school.name}</span>
                              </div>
                              <p className="text-[11px] text-slate-500 capitalize pl-5 font-medium">
                                {user.school.philosophy}
                              </p>
                              {user.studentCount > 0 && (
                                <p className="text-[11px] text-slate-500 pl-5 font-medium">
                                  {user.activeStudents} active / {user.studentCount} students
                                </p>
                              )}
                            </div>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-xs text-slate-400 italic font-medium">
                              Platform-wide / Unassigned
                            </span>
                          )}
                        </td>

                        {/* Permissions Column */}
                        <td className="px-5 py-3.5">
                          <button
                            onClick={() => openEditModal(user)}
                            className="inline-flex items-center gap-1.5 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-[var(--line)] text-xs font-bold px-2.5 py-1 rounded-[7px] transition-all shadow-2xs cursor-pointer hover:border-slate-300"
                          >
                            <Sliders className="h-3 w-3 text-slate-500" />
                            <span>{user.permissions.length} granted</span>
                          </button>
                        </td>

                        {/* Status Column */}
                        <td className="px-5 py-3.5">
                          <div className="flex flex-col gap-1 items-start">
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                                isConfirmed
                                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                                  : 'border-amber-300 bg-amber-50 text-amber-800'
                              }`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  isConfirmed ? 'bg-emerald-500' : 'bg-amber-500'
                                }`}
                              />
                              {isConfirmed ? 'Active' : 'Unconfirmed'}
                            </span>
                            {isBanned && (
                              <span className="inline-flex items-center gap-1.5 rounded-full border border-red-300 bg-red-50 px-2.5 py-0.5 text-xs font-bold text-red-700">
                                <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
                                Banned
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Joined Column */}
                        <td className="px-5 py-3.5 text-xs text-slate-500 font-medium whitespace-nowrap">
                          {formatDistanceToNow(new Date(user.created_at), { addSuffix: true })}
                        </td>

                        {/* Actions Column */}
                        <td className="px-5 py-3.5 text-right">
                          <div className="flex items-center gap-1.5 justify-end flex-wrap">
                            {/* Edit Role & Permissions */}
                            <button
                              onClick={() => openEditModal(user)}
                              disabled={!user.canEdit}
                              title={user.canEdit ? 'Edit Role & Permissions' : user.editDisabledReason || 'Cannot edit this user'}
                              className={`p-1.5 rounded-[7px] border transition-all shadow-2xs ${
                                user.canEdit
                                  ? 'border-[var(--line)] bg-white text-purple-700 hover:border-[var(--navy)] hover:bg-slate-50 cursor-pointer'
                                  : 'border-slate-100 bg-slate-50 text-gray-300 cursor-not-allowed'
                              }`}
                            >
                              <UserCog className="h-4 w-4" />
                            </button>

                            {/* Confirm Email */}
                            {!isConfirmed && (
                              <button
                                onClick={() => handleAction(user.id, 'confirm_email')}
                                disabled={!user.canEdit || !!actionLoading}
                                title={user.canEdit ? 'Confirm email' : user.editDisabledReason || 'Not permitted'}
                                className="p-1.5 rounded-[7px] border border-[var(--line)] bg-white text-[var(--emerald-dark)] hover:border-[var(--navy)] hover:bg-slate-50 transition-all shadow-2xs disabled:opacity-40 cursor-pointer"
                              >
                                {isLoading('confirm_email') ? (
                                  <RefreshCw className="h-4 w-4 animate-spin" />
                                ) : (
                                  <CheckCircle className="h-4 w-4" />
                                )}
                              </button>
                            )}

                            {/* Reset Password */}
                            <button
                              onClick={() => setResetModal(user)}
                              disabled={!user.canEdit || !!actionLoading}
                              title={user.canEdit ? 'Reset password' : user.editDisabledReason || 'Not permitted'}
                              className="p-1.5 rounded-[7px] border border-[var(--line)] bg-white text-blue-700 hover:border-[var(--navy)] hover:bg-slate-50 transition-all shadow-2xs disabled:opacity-40 cursor-pointer"
                            >
                              <KeyRound className="h-4 w-4" />
                            </button>

                            {/* Ban / Unban */}
                            <button
                              onClick={() => handleAction(user.id, 'ban', isBanned ? '' : 'true')}
                              disabled={!user.canEdit || user.isPrimarySuperAdmin || !!actionLoading}
                              title={
                                user.isPrimarySuperAdmin
                                  ? 'Super Admin cannot be banned'
                                  : user.canEdit
                                  ? isBanned
                                    ? 'Unban user'
                                    : 'Ban user'
                                  : user.editDisabledReason || 'Not permitted'
                              }
                              className={`p-1.5 rounded-[7px] border transition-all shadow-2xs disabled:opacity-40 ${
                                isBanned
                                  ? 'border-amber-200 bg-amber-50 text-amber-700 hover:border-amber-400'
                                  : 'border-[var(--line)] bg-white text-slate-500 hover:border-[var(--navy)] hover:bg-slate-50 cursor-pointer'
                              }`}
                            >
                              {isLoading('ban') ? (
                                <RefreshCw className="h-4 w-4 animate-spin" />
                              ) : isBanned ? (
                                <Shield className="h-4 w-4" />
                              ) : (
                                <ShieldOff className="h-4 w-4" />
                              )}
                            </button>

                            {/* Delete */}
                            <button
                              onClick={() => handleDelete(user)}
                              disabled={!user.canDelete || !!actionLoading}
                              title={user.canDelete ? 'Delete user' : user.editDisabledReason || 'Cannot delete this user'}
                              className="p-1.5 rounded-[7px] border border-red-200 bg-white text-red-600 hover:bg-red-50 hover:border-red-300 transition-all shadow-2xs disabled:opacity-30 disabled:hover:bg-white cursor-pointer"
                            >
                              {isLoading('delete') ? (
                                <RefreshCw className="h-4 w-4 animate-spin" />
                              ) : (
                                <Trash2 className="h-4 w-4" />
                              )}
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* ── Edit Role & Permissions Modal ── */}
      {editingUser && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in duration-200">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-purple-100 text-purple-700 flex items-center justify-center font-bold">
                  <UserCog className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="font-bold text-gray-900 text-base">Adjust Role &amp; Permissions</h3>
                  <p className="text-xs text-gray-500 font-mono">{editingUser.email}</p>
                </div>
              </div>
              <button
                onClick={() => setEditingUser(null)}
                className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-200/60"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-6">
              {editError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0 text-red-500" />
                  <span>{editError}</span>
                </div>
              )}

              {/* Basic Fields */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    value={editFullName}
                    onChange={(e) => setEditFullName(e.target.value)}
                    placeholder="e.g. Jane Doe"
                    className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#10B981]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Role &amp; Hierarchy Level
                  </label>
                  <select
                    value={editRole}
                    disabled={editingUser.isPrimarySuperAdmin}
                    onChange={(e) => {
                      const newRole = e.target.value as PlatformRole
                      setEditRole(newRole)
                      // Prepopulate default permissions for newly selected role
                      setEditPermissions([...(ROLE_DEFAULT_PERMISSIONS[newRole] || [])])
                    }}
                    className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#10B981] bg-white font-medium"
                  >
                    {ALL_ROLES.filter((r) => actorRole && canActorAssignRole(actorRole, r)).map(
                      (roleKey) => {
                        const cfg = ROLE_CONFIGS[roleKey]
                        return (
                          <option key={roleKey} value={roleKey}>
                            {cfg.levelName} · {cfg.label}
                          </option>
                        )
                      },
                    )}
                  </select>
                  {editingUser.isPrimarySuperAdmin && (
                    <p className="text-[11px] text-purple-600 mt-1">
                      Primary Super Admin account role is protected.
                    </p>
                  )}
                </div>
              </div>

              {/* School Assignment (For school-scoped roles) */}
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  School Assignment
                </label>
                <select
                  value={editSchoolId}
                  onChange={(e) => setEditSchoolId(e.target.value)}
                  className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#10B981] bg-white"
                >
                  <option value="">No specific school (Platform level)</option>
                  {schools.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.philosophy})
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-gray-400 mt-1">
                  School Admins, Teachers, Parents, and Students operate within their assigned school.
                </p>
              </div>

              {/* Permissions Checklist Grouped by Category */}
              <div className="space-y-4 pt-2 border-t border-gray-100">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-bold text-gray-900 uppercase tracking-wider">
                      Granted Permissions
                    </h4>
                    <p className="text-[11px] text-gray-500">
                      Check or uncheck specific capabilities for this user account.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setEditPermissions([...(ROLE_DEFAULT_PERMISSIONS[editRole] || [])])
                      }
                      className="text-xs text-purple-600 hover:underline font-medium"
                    >
                      Reset to Role Defaults
                    </button>
                    <span className="text-gray-300">·</span>
                    <button
                      type="button"
                      onClick={() =>
                        setEditPermissions(PERMISSION_DEFINITIONS.map((p) => p.id))
                      }
                      className="text-xs text-gray-600 hover:underline font-medium"
                    >
                      Select All
                    </button>
                    <span className="text-gray-300">·</span>
                    <button
                      type="button"
                      onClick={() => setEditPermissions([])}
                      className="text-xs text-gray-600 hover:underline font-medium"
                    >
                      Clear
                    </button>
                  </div>
                </div>

                <div className="space-y-4 max-h-72 overflow-y-auto pr-1">
                  {Object.entries(permissionCategories).map(([category, perms]) => (
                    <div
                      key={category}
                      className="border border-gray-100 rounded-xl p-3 bg-slate-50/50 space-y-2"
                    >
                      <p className="text-xs font-bold text-gray-800 flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
                        {category}
                      </p>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                        {perms.map((p) => {
                          const checked = editPermissions.includes(p.id)
                          return (
                            <label
                              key={p.id}
                              className={`flex items-start gap-2.5 p-2 rounded-lg border text-xs cursor-pointer transition select-none ${
                                checked
                                  ? 'bg-purple-50/60 border-purple-200 text-purple-900'
                                  : 'bg-white border-gray-100 text-gray-600 hover:bg-gray-50'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setEditPermissions((prev) => [...prev, p.id])
                                  } else {
                                    setEditPermissions((prev) =>
                                      prev.filter((id) => id !== p.id),
                                    )
                                  }
                                }}
                                className="mt-0.5 rounded text-purple-600 focus:ring-purple-500 cursor-pointer"
                              />
                              <div>
                                <span className="font-semibold block">{p.label}</span>
                                <span className="text-[10px] text-gray-500 leading-tight block">
                                  {p.description}
                                </span>
                              </div>
                            </label>
                          )
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 bg-gray-50 border-t border-gray-100 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="rounded-[7px] border border-[var(--line,#E2E8F0)] bg-white px-4 py-2 text-xs font-bold text-slate-600 transition hover:border-[var(--navy,#0F172A)] hover:text-[var(--navy,#0F172A)]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveEdit}
                disabled={editSaving}
                className="rounded-[7px] border-2 border-[var(--navy,#0F172A)] bg-[var(--navy,#0F172A)] px-5 py-2 text-xs font-bold text-white transition hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[2px_2px_0_var(--navy,#0F172A)] disabled:opacity-50"
              >
                {editSaving ? 'Saving Changes…' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Add User Modal ── */}
      {isAddUserOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden animate-in fade-in duration-200">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold">
                  <UserPlus className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="font-bold text-gray-900 text-base">Provision New User</h3>
                  <p className="text-xs text-gray-500">
                    Create client profiles or staff accounts with direct role &amp; permission assignment.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsAddUserOpen(false)}
                className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-200/60"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Modal Body */}
            <form onSubmit={handleCreateUser} className="flex flex-col flex-1 overflow-hidden">
              <div className="p-6 overflow-y-auto space-y-5 flex-1">
                {addError && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center gap-2">
                    <AlertCircle className="h-4 w-4 shrink-0 text-red-500" />
                    <span>{addError}</span>
                  </div>
                )}

                {/* Email and Name */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      Email Address <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="email"
                      required
                      value={addEmail}
                      onChange={(e) => setAddEmail(e.target.value)}
                      placeholder="e.g. guide@microschool.org"
                      className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#10B981]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      Full Name
                    </label>
                    <input
                      type="text"
                      value={addFullName}
                      onChange={(e) => setAddFullName(e.target.value)}
                      placeholder="e.g. Alex Morgan"
                      className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#10B981]"
                    />
                  </div>
                </div>

                {/* Password with generator */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-gray-700">
                      Temporary Password <span className="text-red-500">*</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setAddPassword(generateSecurePassword())}
                      className="text-xs text-[#10B981] hover:underline font-semibold"
                    >
                      Generate Secure Password
                    </button>
                  </div>
                  <input
                    type="text"
                    required
                    value={addPassword}
                    onChange={(e) => setAddPassword(e.target.value)}
                    placeholder="Min 8 characters"
                    className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#10B981]"
                  />
                  <p className="text-[11px] text-gray-400 mt-1">
                    Share this initial password with the user so they can sign in.
                  </p>
                </div>

                {/* Role and School */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      Role &amp; Level <span className="text-red-500">*</span>
                    </label>
                    <select
                      value={addRole}
                      onChange={(e) => {
                        const newRole = e.target.value as PlatformRole
                        setAddRole(newRole)
                        setAddPermissions([...(ROLE_DEFAULT_PERMISSIONS[newRole] || [])])
                      }}
                      className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#10B981] bg-white font-medium"
                    >
                      {ALL_ROLES.filter((r) => actorRole && canActorAssignRole(actorRole, r)).map(
                        (roleKey) => {
                          const cfg = ROLE_CONFIGS[roleKey]
                          return (
                            <option key={roleKey} value={roleKey}>
                              {cfg.levelName} · {cfg.label}
                            </option>
                          )
                        },
                      )}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      School Assignment
                    </label>
                    <select
                      value={addSchoolId}
                      onChange={(e) => setAddSchoolId(e.target.value)}
                      className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#10B981] bg-white"
                    >
                      <option value="">None (Platform Admin)</option>
                      {schools.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.philosophy})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Confirm Email Checkbox */}
                <label className="flex items-center gap-2 text-xs font-medium text-gray-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={addConfirmEmail}
                    onChange={(e) => setAddConfirmEmail(e.target.checked)}
                    className="rounded text-[#10B981] focus:ring-[#10B981]"
                  />
                  <span>Confirm email immediately (allows instant sign in)</span>
                </label>

                {/* Permissions Checklist */}
                <div className="space-y-3 pt-2 border-t border-gray-100">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-xs font-bold text-gray-900 uppercase tracking-wider">
                        Initial Permissions ({addPermissions.length})
                      </h4>
                      <p className="text-[11px] text-gray-500">
                        Default permissions for {ROLE_CONFIGS[addRole]?.label} have been prefilled.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setAddPermissions([...(ROLE_DEFAULT_PERMISSIONS[addRole] || [])])
                      }
                      className="text-xs text-[#10B981] hover:underline font-medium"
                    >
                      Reset to Defaults
                    </button>
                  </div>

                  <div className="space-y-3 max-h-56 overflow-y-auto pr-1">
                    {Object.entries(permissionCategories).map(([category, perms]) => (
                      <div
                        key={category}
                        className="border border-gray-100 rounded-xl p-3 bg-slate-50/50 space-y-2"
                      >
                        <p className="text-xs font-bold text-gray-800 flex items-center gap-1.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
                          {category}
                        </p>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                          {perms.map((p) => {
                            const checked = addPermissions.includes(p.id)
                            return (
                              <label
                                key={p.id}
                                className={`flex items-start gap-2.5 p-2 rounded-lg border text-xs cursor-pointer transition select-none ${
                                  checked
                                    ? 'bg-emerald-50/60 border-emerald-200 text-emerald-900'
                                    : 'bg-white border-gray-100 text-gray-600 hover:bg-gray-50'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={(e) => {
                                    if (e.target.checked) {
                                      setAddPermissions((prev) => [...prev, p.id])
                                    } else {
                                      setAddPermissions((prev) =>
                                        prev.filter((id) => id !== p.id),
                                      )
                                    }
                                  }}
                                  className="mt-0.5 rounded text-[#10B981] focus:ring-[#10B981] cursor-pointer"
                                />
                                <div>
                                  <span className="font-semibold block">{p.label}</span>
                                  <span className="text-[10px] text-gray-500 leading-tight block">
                                    {p.description}
                                  </span>
                                </div>
                              </label>
                            )
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Modal Footer */}
              <div className="px-6 py-4 bg-gray-50 border-t border-gray-100 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsAddUserOpen(false)}
                  className="rounded-[7px] border border-[var(--line,#E2E8F0)] bg-white px-4 py-2 text-xs font-bold text-slate-600 transition hover:border-[var(--navy,#0F172A)] hover:text-[var(--navy,#0F172A)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={addSaving}
                  className="rounded-[7px] border-2 border-[var(--navy,#0F172A)] bg-[var(--emerald,#10B981)] px-5 py-2 text-xs font-bold text-white transition hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[2px_2px_0_var(--navy,#0F172A)] disabled:opacity-50"
                >
                  {addSaving ? 'Creating User…' : 'Create User'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Reset Password Modal ── */}
      {resetModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl p-6 w-full max-w-md animate-in fade-in duration-150">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold text-gray-900">Reset Password</h3>
              <button
                onClick={() => setResetModal(null)}
                className="p-1 rounded-lg text-gray-400 hover:text-gray-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-sm text-gray-500 mb-4">
              Set a new password for <strong>{resetModal.email}</strong>
            </p>
            <div className="relative mb-4">
              <input
                type="text"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="New password (min. 8 characters)"
                className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#10B981] font-mono"
              />
              <button
                type="button"
                onClick={() => setNewPassword(generateSecurePassword())}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-[#10B981] hover:underline font-semibold"
              >
                Generate
              </button>
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => setResetModal(null)}
                className="flex-1 rounded-[7px] border border-[var(--line,#E2E8F0)] bg-white py-2 text-xs font-bold text-slate-600 transition hover:border-[var(--navy,#0F172A)] hover:text-[var(--navy,#0F172A)]"
              >
                Cancel
              </button>
              <button
                onClick={handleResetPassword}
                disabled={newPassword.length < 8}
                className="flex-1 rounded-[7px] border-2 border-[var(--navy,#0F172A)] bg-[var(--navy,#0F172A)] py-2 text-xs font-bold text-white transition hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[2px_2px_0_var(--navy,#0F172A)] disabled:opacity-50"
              >
                Set Password
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-6 right-6 bg-[#0F172A] text-white px-4 py-3 rounded-xl shadow-lg text-sm font-medium z-50 flex items-center gap-2 border border-slate-700 animate-in slide-in-from-bottom-2 duration-150">
          <Check className="h-4 w-4 text-[#10B981]" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  )
}

export default function AdminPage() {
  return (
    <Suspense fallback={<BrandLoader fullPage message="Loading platform admin…" submessage="Verifying credentials" />}>
      <AdminContent />
    </Suspense>
  )
}
