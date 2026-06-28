'use client'

import { useState, useCallback } from 'react'
import {
  Users, Trash2, CheckCircle, KeyRound,
  ShieldOff, Shield, RefreshCw, Search, X, Lock, Eye, EyeOff
} from 'lucide-react'
import { formatDistanceToNow } from 'date-fns'

interface UserRecord {
  id: string
  email: string
  created_at: string
  last_sign_in_at: string | null
  email_confirmed_at: string | null
  banned_until: string | null
  school: { id: string; name: string; philosophy: string } | null
  studentCount: number
  activeStudents: number
}

export default function AdminPage() {
  const [token, setToken] = useState('')
  const [tokenInput, setTokenInput] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loginError, setLoginError] = useState('')
  const [users, setUsers] = useState<UserRecord[]>([])
  const [loading, setLoading] = useState(false)
  const [search, setSearch] = useState('')
  const [actionLoading, setActionLoading] = useState<string | null>(null)
  const [toast, setToast] = useState('')
  const [resetModal, setResetModal] = useState<UserRecord | null>(null)
  const [newPassword, setNewPassword] = useState('')

  const showToast = (msg: string) => {
    setToast(msg)
    setTimeout(() => setToast(''), 3000)
  }

  const fetchUsers = useCallback(async (t: string) => {
    setLoading(true)
    const res = await fetch('/api/admin/users', {
      headers: { 'x-admin-token': t },
    })
    const data = await res.json()
    if (res.status === 403) {
      setLoginError('Invalid admin password.')
      setToken('')
      setLoading(false)
      return
    }
    setUsers(data.users || [])
    setLoading(false)
  }, [])

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoginError('')
    setToken(tokenInput)
    fetchUsers(tokenInput)
  }

  const apiCall = async (url: string, method: string, body?: object) => {
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json', 'x-admin-token': token },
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
      fetchUsers(token)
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

  // ── Login screen ──
  if (!token) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#172033] to-[#243044] flex items-center justify-center p-4">
        <div className="w-full max-w-sm">
          <div className="text-center mb-8">
            <div className="inline-flex w-14 h-14 rounded-2xl bg-[#0f7b72] items-center justify-center mb-3">
              <Shield className="h-7 w-7 text-white" />
            </div>
            <h1 className="text-white font-bold text-2xl">Admin Panel</h1>
            <p className="text-white/50 text-sm mt-1">Doodlepad Super Admin</p>
          </div>
          <div className="bg-white rounded-2xl p-8 shadow-2xl">
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Admin Password</label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={tokenInput}
                    onChange={e => setTokenInput(e.target.value)}
                    placeholder="Enter admin password"
                    className="w-full pl-9 pr-10 py-2.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#0f7b72]"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(v => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              {loginError && <p className="text-sm text-red-500">{loginError}</p>}
              <button
                type="submit"
                className="w-full bg-[#0f7b72] text-white py-2.5 rounded-lg font-medium hover:bg-[#0b6b63] transition-colors"
              >
                Access Admin Panel
              </button>
            </form>
          </div>
        </div>
      </div>
    )
  }

  // ── Admin dashboard ──
  return (
    <div className="min-h-screen bg-[#fbfaf7]">
      <header className="bg-[#172033] px-8 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-[#0f7b72] flex items-center justify-center">
            <Shield className="h-4 w-4 text-white" />
          </div>
          <div>
            <h1 className="text-white font-bold text-lg">Doodlepad Admin</h1>
            <p className="text-white/50 text-xs">Super Admin Dashboard</p>
          </div>
        </div>
        <button
          onClick={() => { setToken(''); setTokenInput(''); setUsers([]) }}
          className="flex items-center gap-2 text-white/60 hover:text-white text-sm transition-colors"
        >
          <Lock className="h-4 w-4" /> Lock
        </button>
      </header>

      <div className="p-8 max-w-7xl mx-auto">
        {/* Stats */}
        <div className="grid grid-cols-4 gap-4 mb-8">
          {[
            { label: 'Total Operators', value: stats.total, color: 'text-blue-600', bg: 'bg-blue-50' },
            { label: 'Confirmed Emails', value: stats.confirmed, color: 'text-green-600', bg: 'bg-green-50' },
            { label: 'Unconfirmed', value: stats.unconfirmed, color: 'text-amber-600', bg: 'bg-amber-50' },
            { label: 'Total Students', value: stats.totalStudents, color: 'text-purple-600', bg: 'bg-purple-50' },
          ].map(stat => (
            <div key={stat.label} className="bg-white rounded-xl border border-gray-100 p-5 shadow-sm">
              <p className="text-xs text-gray-500 mb-1">{stat.label}</p>
              <p className={`text-3xl font-bold ${stat.color}`}>{stat.value}</p>
            </div>
          ))}
        </div>

        {/* Table */}
        <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between gap-4">
            <h2 className="font-semibold text-gray-900">All Operators ({users.length})</h2>
            <div className="flex items-center gap-3">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <input
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder="Search email or school..."
                  className="pl-9 pr-4 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0f7b72] w-64"
                />
              </div>
              <button onClick={() => fetchUsers(token)} className="p-2 text-gray-400 hover:text-gray-600 rounded-lg hover:bg-gray-100">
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
                            <div className="w-9 h-9 rounded-full bg-[#0f7b72]/10 flex items-center justify-center text-[#0f7b72] font-bold text-sm flex-shrink-0">
                              {user.email?.[0]?.toUpperCase()}
                            </div>
                            <div>
                              <p className="text-sm font-medium text-gray-900">{user.email}</p>
                              <p className="text-xs text-gray-400 font-mono">{user.id.slice(0,8)}...</p>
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
                              isConfirmed ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'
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
                              <button onClick={() => handleAction(user.id, 'confirm_email')} disabled={!!actionLoading} title="Confirm email" className="p-1.5 rounded-lg text-green-600 hover:bg-green-50 transition-colors disabled:opacity-50">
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
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0f7b72] mb-4"
            />
            <div className="flex gap-3">
              <button onClick={() => setResetModal(null)} className="flex-1 py-2 border border-gray-200 rounded-lg text-sm font-medium text-gray-600 hover:bg-gray-50">Cancel</button>
              <button onClick={handleResetPassword} disabled={newPassword.length < 8} className="flex-1 py-2 bg-[#0f7b72] text-white rounded-lg text-sm font-medium hover:bg-[#0b6b63] disabled:opacity-50">Set Password</button>
            </div>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-6 right-6 bg-[#172033] text-white px-4 py-3 rounded-xl shadow-lg text-sm font-medium z-50">
          {toast}
        </div>
      )}
    </div>
  )
}
