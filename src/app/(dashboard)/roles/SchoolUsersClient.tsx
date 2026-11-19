'use client'

import { useState, type ComponentType } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import {
  BookOpen,
  Check,
  ClipboardList,
  Copy,
  GraduationCap,
  KeyRound,
  LayoutDashboard,
  MessageSquare,
  Plus,
  Search,
  Settings,
  Users,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent } from '@/components/ui/card'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useToast } from '@/components/ui/ToastProvider'
import InviteActions from '@/components/InviteActions'
import {
  filterRoleUsers,
  inviteLinkFor,
  roleCounts,
  type RoleKey,
  type RoleUser,
} from '@/lib/roles-users'

type Tab = 'users' | 'permissions'
type RoleFilter = 'all' | RoleKey
type StatusFilter = 'all' | 'active' | 'invited'
type InviteRole = 'teacher' | 'parent'

const roleBadge: Record<RoleKey, { label: string; className: string }> = {
  operator: { label: 'Operator', className: 'border-emerald-300 bg-emerald-50 text-emerald-800' },
  staff: { label: 'Guide', className: 'border-amber-300 bg-amber-50 text-amber-800' },
  parent: { label: 'Parent', className: 'border-blue-300 bg-blue-50 text-blue-800' },
  student: { label: 'Student', className: 'border-purple-300 bg-purple-50 text-purple-800' },
}

const avatarTint: Record<RoleKey, string> = {
  operator: 'bg-emerald-50 text-emerald-700',
  staff: 'bg-amber-50 text-amber-700',
  parent: 'bg-blue-50 text-blue-700',
  student: 'bg-purple-50 text-purple-700',
}

const roleFilters: Array<{ key: RoleFilter; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'staff', label: 'Staff & Guides' },
  { key: 'parent', label: 'Parents' },
  { key: 'student', label: 'Students' },
  { key: 'operator', label: 'Operators' },
]

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

const roleWorkspaces: Array<{
  title: string
  subtitle: string
  icon: ComponentType<{ className?: string }>
  accent: string
  actions: Array<{ label: string; icon: ComponentType<{ className?: string }> }>
}> = [
  {
    title: 'Operator',
    subtitle: 'School owner and administrator',
    icon: LayoutDashboard,
    accent: 'bg-emerald-600',
    actions: [
      { label: 'Full dashboard and school settings', icon: Settings },
      { label: 'Manage team, families, and students', icon: Users },
    ],
  },
  {
    title: 'Teacher / Guide',
    subtitle: 'Instruction, materials, and assessment',
    icon: BookOpen,
    accent: 'bg-amber-500',
    actions: [
      { label: 'View assigned classes and rosters', icon: BookOpen },
      { label: 'Read and send messages', icon: MessageSquare },
    ],
  },
  {
    title: 'Parent',
    subtitle: 'Access school information for their children',
    icon: Users,
    accent: 'bg-blue-600',
    actions: [
      { label: 'Read messages and school updates', icon: MessageSquare },
      { label: 'Follow their children’s learning', icon: ClipboardList },
    ],
  },
  {
    title: 'Student',
    subtitle: 'Learning routine and coursework',
    icon: GraduationCap,
    accent: 'bg-purple-600',
    actions: [
      { label: 'View scheduled learning activities', icon: BookOpen },
      { label: 'View and submit assigned work', icon: ClipboardList },
    ],
  },
]

function CopyInviteButton({ token }: { token: string }) {
  const { toast } = useToast()
  const [copied, setCopied] = useState(false)

  const onCopy = async () => {
    const link = inviteLinkFor(window.location.origin, token)
    if (!link) {
      toast({ title: 'Invite link unavailable', type: 'error' })
      return
    }
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
      toast({ title: 'Invite link copied', type: 'success' })
      setTimeout(() => setCopied(false), 2500)
    } catch {
      toast({
        title: 'Could not copy link',
        description: 'Check clipboard permissions and try again.',
        type: 'error',
      })
    }
  }

  return (
    <button
      type="button"
      onClick={onCopy}
      className="inline-flex items-center gap-1.5 rounded-[9px] border border-[var(--line)] px-3 py-1.5 text-xs font-semibold text-[var(--navy)] hover:bg-[var(--bg-soft)]"
    >
      {copied ? <Check className="h-3.5 w-3.5" aria-hidden /> : <Copy className="h-3.5 w-3.5" aria-hidden />}
      {copied ? 'Copied' : 'Copy invite link'}
    </button>
  )
}

function RowActions({ user }: { user: RoleUser }) {
  if (user.kind === 'staff' && user.status === 'invited' && user.staffId) {
    return <InviteActions target={{ kind: 'teacher', staffId: user.staffId }} invited />
  }
  if (user.kind === 'parent' && user.status === 'invited' && user.familyId) {
    return <InviteActions target={{ kind: 'parent', familyId: user.familyId }} invited />
  }
  if (user.kind === 'invitation' && user.inviteToken) {
    return <CopyInviteButton token={user.inviteToken} />
  }

  const href =
    user.kind === 'student'
      ? '/students'
      : user.kind === 'staff'
        ? '/staff'
        : user.kind === 'parent'
          ? '/families'
          : null

  if (href) {
    return (
      <Link
        href={href}
        className="inline-flex items-center gap-1.5 rounded-[9px] border border-[var(--line)] px-3 py-1.5 text-xs font-semibold text-[var(--navy)] hover:bg-[var(--bg-soft)]"
      >
        Manage
      </Link>
    )
  }

  return <span className="text-xs font-semibold text-[var(--slate)]">You</span>
}

export default function SchoolUsersClient({
  initialUsers,
  defaultTab = 'users',
}: {
  initialUsers: RoleUser[]
  defaultTab?: Tab
}) {
  const router = useRouter()
  const { toast } = useToast()

  const [tab, setTab] = useState<Tab>(defaultTab)
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')

  const [showInvite, setShowInvite] = useState(false)
  const [inviteRole, setInviteRole] = useState<InviteRole>('teacher')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')

  const users = initialUsers
  const counts = roleCounts(users)
  const filtered = filterRoleUsers(users, { search, role: roleFilter, status: statusFilter })

  const resetForm = () => {
    setInviteRole('teacher')
    setName('')
    setEmail('')
    setFormError('')
  }

  const closeInvite = () => {
    setShowInvite(false)
    resetForm()
  }

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setFormError('')

    const trimmedName = name.trim()
    const trimmedEmail = email.trim()

    try {
      if (inviteRole === 'teacher') {
        const res = await fetch('/api/staff', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: trimmedName, email: trimmedEmail }),
        })
        const data = await res.json().catch(() => ({}))
        if (!res.ok) {
          setFormError(data.error || 'Could not invite this team member.')
          return
        }
        toast({ title: 'Invitation sent', description: `We emailed an invite to ${trimmedEmail}.`, type: 'success' })
      } else {
        // A parent invite needs a family record first.
        const familyRes = await fetch('/api/families', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: trimmedName, email: trimmedEmail }),
        })
        const familyData = await familyRes.json().catch(() => ({}))
        if (!familyRes.ok) {
          setFormError(familyData.error || 'Could not add this parent.')
          return
        }

        const familyId: string | undefined = familyData?.family?.id
        if (familyId) {
          const inviteRes = await fetch('/api/invitations', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ kind: 'parent', familyId, send: true }),
          })
          const inviteData = await inviteRes.json().catch(() => ({}))
          if (!inviteRes.ok) {
            // The family is saved; the invite itself failed, so steer the operator to Families.
            toast({
              title: 'Parent added',
              description: inviteData.error || 'Send the invite from the Families page.',
              type: 'warning',
            })
          } else {
            toast({
              title: 'Invitation sent',
              description: `We emailed a parent invite to ${trimmedEmail}.`,
              type: 'success',
            })
          }
        } else {
          toast({
            title: 'Parent added',
            description: 'Open the Families page to send their invite link.',
            type: 'info',
          })
        }
      }

      closeInvite()
      router.refresh()
    } catch {
      setFormError('Something went wrong. Check your connection and try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 md:p-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-[var(--slate)]">Administration</p>
          <h1 className="mt-1 text-2xl font-bold text-[var(--navy)]">Users &amp; Roles</h1>
          <p className="mt-1 max-w-2xl text-sm text-[var(--slate)]">
            Manage team members, staff, parents, and student accounts for your school.
          </p>
        </div>
        <Button onClick={() => { resetForm(); setShowInvite(true) }}>
          <Plus className="mr-2 h-4 w-4" />
          Invite Team Member
        </Button>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-[var(--line)]">
        <button
          type="button"
          onClick={() => setTab('users')}
          className={`-mb-px inline-flex items-center gap-2 border-b-2 px-1 pb-3 text-sm font-bold transition-colors ${
            tab === 'users'
              ? 'border-[var(--emerald)] text-[var(--navy)]'
              : 'border-transparent text-[var(--slate)] hover:text-[var(--navy)]'
          }`}
        >
          School Users &amp; Team
          <span className="rounded-full bg-[var(--bg-soft)] px-2 py-0.5 text-[11px] font-extrabold text-[var(--navy)]">
            {counts.all}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setTab('permissions')}
          className={`-mb-px ml-2 inline-flex items-center gap-2 border-b-2 px-1 pb-3 text-sm font-bold transition-colors ${
            tab === 'permissions'
              ? 'border-[var(--emerald)] text-[var(--navy)]'
              : 'border-transparent text-[var(--slate)] hover:text-[var(--navy)]'
          }`}
        >
          Role Capabilities &amp; Reference
        </button>
      </div>

      {tab === 'users' ? (
        <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
            <label className="relative block">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--slate-light)]" />
              <Input
                type="search"
                placeholder="Search by name, email, or login"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </label>
            <label className="flex items-center gap-2">
              <span className="text-xs font-semibold text-[var(--slate)]">Status</span>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
                className="h-10 rounded-[9px] border border-[var(--line)] bg-white px-3 text-sm text-[var(--navy)]"
              >
                <option value="all">All statuses</option>
                <option value="active">Active</option>
                <option value="invited">Invited</option>
              </select>
            </label>
          </div>

          <div className="flex flex-wrap gap-2">
            {roleFilters.map((item) => {
              const count = item.key === 'all' ? counts.all : counts[item.key]
              const active = roleFilter === item.key
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setRoleFilter(item.key)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? 'border-[var(--navy)] bg-[var(--navy)] text-white'
                      : 'border-[var(--line)] bg-white text-[var(--navy)] hover:bg-[var(--bg-soft)]'
                  }`}
                >
                  {item.label}
                  <span className={active ? 'text-white/80' : 'text-[var(--slate)]'}>{count}</span>
                </button>
              )
            })}
          </div>

          <Card className="overflow-hidden">
            <CardContent className="p-0">
              {filtered.length === 0 ? (
                <div className="p-10 text-center">
                  <Users className="mx-auto h-10 w-10 text-[var(--slate-light)]" />
                  <h2 className="mt-4 text-lg font-bold text-[var(--navy)]">No people match your filters</h2>
                  <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[var(--slate)]">
                    Try clearing the search or filters, or invite a new team member to get started.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-[var(--line)] bg-[var(--bg-soft)] text-xs uppercase tracking-wide text-[var(--slate)]">
                        <th className="px-5 py-3 font-bold">User</th>
                        <th className="px-5 py-3 font-bold">Email / Login</th>
                        <th className="px-5 py-3 font-bold">Role</th>
                        <th className="px-5 py-3 font-bold">Status</th>
                        <th className="px-5 py-3 text-right font-bold">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filtered.map((user) => {
                        const badge = roleBadge[user.roleKey]
                        return (
                          <tr key={`${user.kind}-${user.id}`} className="border-b border-[var(--line)] last:border-b-0">
                            <td className="px-5 py-4">
                              <div className="flex items-center gap-3">
                                <div
                                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold ${avatarTint[user.roleKey]}`}
                                >
                                  {initials(user.displayName)}
                                </div>
                                <div className="min-w-0">
                                  <p className="truncate font-bold text-[var(--navy)]">{user.displayName}</p>
                                  {user.subMeta && (
                                    <p className="truncate text-xs text-[var(--slate)]">{user.subMeta}</p>
                                  )}
                                </div>
                              </div>
                            </td>
                            <td className="px-5 py-4 text-[var(--slate)]">
                              {user.email ? (
                                <span className="truncate">{user.email}</span>
                              ) : user.login ? (
                                <span className="truncate">{user.login}</span>
                              ) : (
                                <span className="text-[var(--slate-light)]">—</span>
                              )}
                              {user.hasPin && (
                                <span className="mt-1 flex items-center gap-1 text-xs font-semibold text-[var(--slate)]">
                                  <KeyRound className="h-3 w-3" aria-hidden />
                                  4-digit PIN
                                </span>
                              )}
                            </td>
                            <td className="px-5 py-4">
                              <span
                                className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold ${badge.className}`}
                              >
                                {badge.label}
                              </span>
                            </td>
                            <td className="px-5 py-4">
                              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--navy)]">
                                <span
                                  className={`h-2 w-2 rounded-full ${
                                    user.status === 'active' ? 'bg-emerald-500' : 'bg-amber-500'
                                  }`}
                                  aria-hidden
                                />
                                {user.status === 'active' ? 'Active' : 'Invited'}
                              </span>
                            </td>
                            <td className="px-5 py-4">
                              <div className="flex justify-end">
                                <RowActions user={user} />
                              </div>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      ) : (
        <div className="grid gap-5 xl:grid-cols-2">
          {roleWorkspaces.map((workspace) => {
            const RoleIcon = workspace.icon
            return (
              <div
                key={workspace.title}
                className="overflow-hidden rounded-[13px] border border-[var(--line)] bg-white"
              >
                <div className="flex items-start gap-4 border-b border-[var(--line)] p-6">
                  <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-[13px] text-white ${workspace.accent}`}>
                    <RoleIcon className="h-6 w-6" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h2 className="text-lg font-bold text-[var(--navy)]">{workspace.title}</h2>
                    <p className="mt-1 text-sm text-[var(--slate)]">{workspace.subtitle}</p>
                  </div>
                </div>
                <div className="divide-y divide-[var(--line)]">
                  {workspace.actions.map((action) => {
                    const ActionIcon = action.icon
                    return (
                      <div key={action.label} className="flex items-center gap-4 p-5">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[var(--bg-soft)] text-[var(--slate)]">
                          <ActionIcon className="h-5 w-5" />
                        </div>
                        <p className="min-w-0 flex-1 font-semibold text-[var(--navy)]">{action.label}</p>
                      </div>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
      )}

      <Dialog open={showInvite} onOpenChange={(open) => (open ? setShowInvite(true) : closeInvite())}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Invite team member</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleInvite} className="space-y-4">
            <div>
              <label className="mb-1 block text-sm font-medium text-[var(--navy)]">Role</label>
              <select
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value as InviteRole)}
                className="h-10 w-full rounded-[9px] border border-[var(--line)] bg-white px-3 text-sm text-[var(--navy)]"
              >
                <option value="teacher">Teacher / Guide</option>
                <option value="parent">Parent</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-[var(--navy)]">Full name</label>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Full name" />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-[var(--navy)]">Email *</label>
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                required
              />
            </div>
            {formError && (
              <div className="rounded-[10px] border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-600">
                {formError}
              </div>
            )}
            <div className="rounded-[10px] border border-[var(--line)] bg-[var(--bg-soft)] p-4 text-sm leading-6 text-[var(--slate)]">
              {inviteRole === 'teacher'
                ? 'An invitation email with a 14-day join link is sent automatically. You can resend or copy the link anytime.'
                : 'This creates the family record and emails the parent a join link. You can manage their children from the Families page.'}
            </div>
            <div className="flex gap-3 pt-2">
              <Button type="button" variant="outline" className="flex-1" onClick={closeInvite}>
                Cancel
              </Button>
              <Button type="submit" className="flex-1" disabled={saving}>
                {saving ? 'Sending…' : 'Send invite'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
