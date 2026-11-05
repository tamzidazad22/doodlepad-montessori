'use client'

import { useState, useCallback, useEffect, type FormEvent } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import {
  Trash2, CheckCircle, KeyRound,
  ShieldOff, Shield, RefreshCw, Search, X, LogOut
} from 'lucide-react'
import { formatDistanceToNow } from 'date-fns'

interface UserRecord {
  id: string
  email: string
  created_at: string
  last_sign_in_at: string | null
  email_confirmed_at: string | null
  banned_until: string | null
  role: 'operator' | 'teacher' | 'parent' | 'student' | null
  school: { id: string; name: string; philosophy: string } | null
  studentCount: number
  activeStudents: number
}

const ROLE_STYLE: Record<string, string> = {
  operator: 'bg-blue-50 text-blue-700',
  teacher: 'bg-[rgba(16,185,129,0.13)] text-[#0E9E72]',
  parent: 'bg-amber-50 text-amber-700',
  student: 'bg-violet-50 text-violet-700',
}

export default function AdminPage() {
  const [access, setAccess] = useState<'checking' | 'allowed' | 'signin' | 'denied'>('checking')
  const [users, setUsers] = useState<UserRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [actionLoading, setActionLoading] = useState<string | null>(null)
  const [toast, setToast] = useState('')
  const [resetModal, setResetModal] = useState<UserRecord | null>(null)
  const [newPassword, setNewPassword] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [signingIn, setSigningIn] = useState(false)
  const [signInError, setSignInError] = useState('')

  const showToast = (msg: string) => {
    setToast(msg)
    setTimeout(() => setToast(''), 3000)
  }

  const applyUsers = useCallback((status: number, data: { users?: UserRecord[] }) => {
    if (status === 401) setAccess('signin')
    else if (status === 403) setAccess('denied')
    else {
      setAccess('allowed')
      setUsers(data.users || [])
    }
    setLoading(false)
  }, [])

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
        action === 'confirm_email' ? 'Email confirmed ✓' :
        action === 'reset_password' ? 'Password updated ✓' :
        action === 'ban' ? (value ? 'User banned ✓' : 'User unbanned ✓') : 'Done ✓'
      )
      refresh()
    } else {
      showToast(`Error: ${data.error}`)
    }
    setActionLoading(null)
  }

  const handleDelete = async (user: UserRecord) => {
    if (!confirm(`Delete ${user.email} and all their data? This cannot be undone.`)) return
    setActionLoading(`${user.id}-delete`)
    const data = await apiCall(`/api/admin/users?id=${user.id}`, 'DELETE')
    if (data.success) {
      showToast('User deleted ✓')
      setUsers(prev => prev.filter(u => u.id !== user.id))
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

  const handleSignIn = async (e: FormEvent) => {
    e.preventDefault()
    setSigningIn(true)
    setSignInError('')
    const supabase = createClient()
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    })
    if (error) {
      setSignInError("That email or password didn't work.")
      setSigningIn(false)
      return
    }
    setSigningIn(false)
    setAccess('checking')
    fetchUsers()
  }

  const handleSignOut = async () => {
    const supabase = createClient()
    await supabase.auth.signOut()
    setUsers([])
    setEmail('')
    setPassword('')
    setAccess('signin')
  }

  const filtered = users.filter(u =>
    u.email?.toLowerCase().includes(search.toLowerCase()) ||
    u.school?.name?.toLowerCase().includes(search.toLowerCase())
  )

  const stats = {
    total: users.length,
    confirmed: users.filter(u => u.email_confirmed_at).length,
    unconfirmed: users.filter(u => !u.email_confirmed_at).length,
    totalStudents: users.reduce((a, u) => a + u.studentCount, 0),
  }

  // ── Access gate: the signed-in account must be a platform admin ──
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
              <p role="alert" className="text-center text-sm text-[#64748B]">
                This account doesn&rsquo;t have admin access.{' '}
                <Link href="/dashboard" className="font-medium text-[#10B981] hover:underline">
                  Back to the app
                </Link>
              </p>
            )}
          </div>
        </div>
      </div>
    )
  }

  // ── Admin dashboard ──
  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      <header className="bg-[#0F172A] px-8 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-[#10B981] flex items-center justify-center">
            <Shield className="h-4 w-4 text-white" />
          </div>
          <div>
            <h1 className="text-white font-bold text-lg">Doodlepad Admin</h1>
            <p className="text-white/50 text-xs">Internal dashboard</p>
          </div>
        </div>
        <div className="flex items-center gap-5">
          <Link
            href="/admin/schools"
            className="text-sm font-semibold text-white/70 transition-colors hover:text-white"
          >
            Schools
          </Link>
          <Link
            href="/admin/pilot-requests"
            className="text-sm font-semibold text-white/70 transition-colors hover:text-white"
          >
            Pilot requests
          </Link>
          <button
            onClick={handleSignOut}
            className="flex items-center gap-1.5 text-sm font-semibold text-white/70 transition-colors hover:text-white"
          >
            <LogOut className="h-4 w-4" /> Sign out
          </button>
        </div>
      </header>

      <div className="p-8 max-w-7xl mx-auto">
        {/* Stats */}
        <div className="grid grid-cols-4 gap-4 mb-8">
          {[
            { label: 'Total users', value: stats.total, color: 'text-[#0F172A]' },
            { label: 'Confirmed emails', value: stats.confirmed, color: 'text-[#0E9E72]' },
            { label: 'Unconfirmed', value: stats.unconfirmed, color: 'text-amber-600' },
            { label: 'Total students', value: stats.totalStudents, color: 'text-[#0F172A]' },
          ].map(stat => (
            <div key={stat.label} className="bg-white rounded-[13px] border border-[#E2E8F0] p-5 shadow-sm">
              <p className="text-xs text-[#64748B] mb-1">{stat.label}</p>
              <p className={`text-3xl font-bold ${stat.color}`}>{stat.value}</p>
            </div>
          ))}
        </div>

        {/* Table */}
        <div className="bg-white rounded-[13px] border border-[#E2E8F0] shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-4">
            <h2 className="font-bold text-[#0F172A]">All users ({users.length})</h2>
            <div className="flex items-center gap-3">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <input
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder="Search email or school..."
                  className="pl-9 pr-4 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#10B981] w-64"
                />
              </div>
              <button onClick={refresh} className="p-2 text-gray-400 hover:text-gray-600 rounded-lg hover:bg-gray-100">
                <RefreshCw className="h-4 w-4" />
              </button>
            </div>
          </div>

          {loading ? (
            <div className="p-8 space-y-3">
              {[1,2,3].map(i => <div key={i} className="h-16 bg-gray-100 rounded-lg animate-pulse" />)}
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-12 text-center text-gray-400">No users found</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="bg-gray-50 text-xs font-semibold text-gray-500 uppercase tracking-wide">
                    <th className="px-6 py-3 text-left">User</th>
                    <th className="px-6 py-3 text-left">School</th>
                    <th className="px-6 py-3 text-left">Students</th>
                    <th className="px-6 py-3 text-left">Status</th>
                    <th className="px-6 py-3 text-left">Joined</th>
                    <th className="px-6 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {filtered.map(user => {
                    const isBanned = user.banned_until && new Date(user.banned_until) > new Date()
                    const isConfirmed = !!user.email_confirmed_at
                    const isLoading = (a: string) => actionLoading === `${user.id}-${a}`

                    return (
                      <tr key={user.id} className={`hover:bg-gray-50/50 transition-colors ${isBanned ? 'opacity-60' : ''}`}>
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-full bg-[#10B981]/10 flex items-center justify-center text-[#10B981] font-bold text-sm flex-shrink-0">
                              {user.email?.[0]?.toUpperCase()}
                            </div>
                            <div>
                              <p className="text-sm font-medium text-gray-900">{user.email}</p>
                              <p className="text-xs text-gray-400 font-mono">{user.id.slice(0,8)}...</p>
                              {user.role && (
                                <span className={`mt-1 inline-flex w-fit rounded-full px-2 py-0.5 text-xs font-medium capitalize ${ROLE_STYLE[user.role] ?? 'bg-[#F1F5F9] text-[#64748B]'}`}>
                                  {user.role}
                                </span>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          {user.school ? (
                            <div>
                              <p className="text-sm font-medium text-gray-900">{user.school.name}</p>
                              <p className="text-xs text-gray-400 capitalize">{user.school.philosophy}</p>
                            </div>
                          ) : (
                            <span className="text-xs text-gray-400 italic">No school</span>
                          )}
                        </td>
                        <td className="px-6 py-4">
                          <span className="text-sm font-medium text-gray-700">{user.activeStudents}</span>
                          {user.studentCount > user.activeStudents && (
                            <span className="text-xs text-gray-400 ml-1">/ {user.studentCount}</span>
                          )}
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex flex-col gap-1">
                            <span className={`inline-flex text-xs font-medium px-2 py-0.5 rounded-full w-fit ${
                              isConfirmed ? 'bg-[rgba(16,185,129,0.13)] text-[#0E9E72]' : 'bg-amber-50 text-amber-700'
                            }`}>
                              {isConfirmed ? '✓ Confirmed' : '⚠ Unconfirmed'}
                            </span>
                            {isBanned && <span className="inline-flex text-xs font-medium px-2 py-0.5 rounded-full w-fit bg-red-100 text-red-700">🚫 Banned</span>}
                          </div>
                        </td>
                        <td className="px-6 py-4 text-sm text-gray-500">
                          {formatDistanceToNow(new Date(user.created_at), { addSuffix: true })}
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-1.5 justify-end flex-wrap">
                            {!isConfirmed && (
                              <button onClick={() => handleAction(user.id, 'confirm_email')} disabled={!!actionLoading} title="Confirm email" className="p-1.5 rounded-lg text-[#0E9E72] hover:bg-[rgba(16,185,129,0.13)] transition-colors disabled:opacity-50">
                                {isLoading('confirm_email') ? <RefreshCw className="h-4 w-4 animate-spin" /> : <CheckCircle className="h-4 w-4" />}
                              </button>
                            )}
                            <button onClick={() => setResetModal(user)} disabled={!!actionLoading} title="Reset password" className="p-1.5 rounded-lg text-blue-600 hover:bg-blue-50 transition-colors disabled:opacity-50">
                              <KeyRound className="h-4 w-4" />
                            </button>
                            <button onClick={() => handleAction(user.id, 'ban', isBanned ? '' : 'true')} disabled={!!actionLoading} title={isBanned ? 'Unban' : 'Ban'} className={`p-1.5 rounded-lg transition-colors disabled:opacity-50 ${isBanned ? 'text-amber-600 hover:bg-amber-50' : 'text-gray-400 hover:bg-gray-100'}`}>
                              {isLoading('ban') ? <RefreshCw className="h-4 w-4 animate-spin" /> : isBanned ? <Shield className="h-4 w-4" /> : <ShieldOff className="h-4 w-4" />}
                            </button>
                            <button onClick={() => handleDelete(user)} disabled={!!actionLoading} title="Delete user" className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 transition-colors disabled:opacity-50">
                              {isLoading('delete') ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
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

      {/* Reset Password Modal */}
      {resetModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl p-6 w-full max-w-md">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold text-gray-900">Reset Password</h3>
              <button onClick={() => setResetModal(null)}><X className="h-4 w-4 text-gray-400" /></button>
            </div>
            <p className="text-sm text-gray-500 mb-4">New password for <strong>{resetModal.email}</strong></p>
            <input
              type="text"
              value={newPassword}
              onChange={e => setNewPassword(e.target.value)}
              placeholder="New password (min. 8 characters)"
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#10B981] mb-4"
            />
            <div className="flex gap-3">
              <button onClick={() => setResetModal(null)} className="flex-1 py-2 border border-gray-200 rounded-lg text-sm font-medium text-gray-600 hover:bg-gray-50">Cancel</button>
              <button onClick={handleResetPassword} disabled={newPassword.length < 8} className="flex-1 py-2 bg-[#0F172A] text-white rounded-lg text-sm font-medium hover:bg-[#1B2A4A] disabled:opacity-50">Set Password</button>
            </div>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-6 right-6 bg-[#0F172A] text-white px-4 py-3 rounded-xl shadow-lg text-sm font-medium z-50">
          {toast}
        </div>
      )}
    </div>
  )
}
