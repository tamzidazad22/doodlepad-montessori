'use client'

import { useState, type ComponentType } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import {
  ArrowRight,
  BookOpen,
  Check,
  ClipboardList,
  Copy,
  Eye,
  EyeOff,
  GraduationCap,
  KeyRound,
  LayoutDashboard,
  Link as LinkIcon,
  Mail,
  MailCheck,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Trash2,
  UserCheck,
  UserX,
  Users,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent } from '@/components/ui/card'
import { Dialog, DialogClose, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useToast } from '@/components/ui/ToastProvider'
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
type InviteRole = 'teacher' | 'parent' | 'operator'
type ChangeRole = 'teacher_guide' | 'parent' | 'operator'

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

type ManageKind = 'operator' | 'staff' | 'parent' | 'student'

const isManageable = (user: RoleUser): user is RoleUser & { kind: ManageKind } =>
  user.kind === 'staff' ||
  user.kind === 'parent' ||
  user.kind === 'student' ||
  (user.kind === 'operator' && user.subMeta !== 'School owner')

const fullRecord: Record<ManageKind, { href: string; label: string }> = {
  operator: { href: '/roles', label: 'Roles' },
  staff: { href: '/staff', label: 'Staff' },
  parent: { href: '/families', label: 'Families' },
  student: { href: '/students', label: 'Students' },
}

const PASSWORD_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'

/** A 12-character alphanumeric password from the browser's secure random source. */
function generatePassword(length = 12): string {
  const chars = PASSWORD_CHARS
  // Rejection sampling keeps every character equally likely.
  const limit = 256 - (256 % chars.length)
  let out = ''
  while (out.length < length) {
    const bytes = new Uint8Array(length * 2)
    crypto.getRandomValues(bytes)
    for (const byte of bytes) {
      if (byte < limit) out += chars[byte % chars.length]
      if (out.length === length) break
    }
  }
  return out
}

async function copyText(value: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(value)
    return true
  } catch {
    return false
  }
}

const smallButton =
  'inline-flex items-center gap-1.5 rounded-[9px] border border-[var(--line)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--navy)] hover:bg-[var(--bg-soft)] disabled:cursor-not-allowed disabled:opacity-50'

function RowActions({ user, onManage }: { user: RoleUser; onManage: (user: RoleUser) => void }) {
  if (user.kind === 'invitation' && user.inviteToken) {
    return <CopyInviteButton token={user.inviteToken} />
  }

  if (isManageable(user)) {
    return (
      <button
        type="button"
        onClick={() => onManage(user)}
        aria-haspopup="dialog"
        aria-label={`Manage ${user.displayName}`}
        className={smallButton}
      >
        Manage
      </button>
    )
  }

  return <span className="text-xs font-semibold text-[var(--slate)]">You</span>
}

type ManageAction =
  | 'reset_password'
  | 'confirm_email'
  | 'update_details'
  | 'toggle_status'
  | 'resend_invite'
  | 'change_role'

const roleOptions: Array<{ value: ChangeRole; label: string }> = [
  { value: 'teacher_guide', label: 'Teacher / Guide' },
  { value: 'parent', label: 'Parent / Guardian' },
  { value: 'operator', label: 'School Operator' },
]

function currentChangeRole(user: RoleUser & { kind: ManageKind }): ChangeRole | null {
  if (user.roleKey === 'staff' || user.kind === 'staff') return 'teacher_guide'
  if (user.roleKey === 'parent' || user.kind === 'parent') return 'parent'
  if (user.roleKey === 'operator') return 'operator'
  return null
}

function SectionTitle({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <h3 id={id} className="text-xs font-bold uppercase tracking-[0.12em] text-[var(--slate)]">
      {children}
    </h3>
  )
}

function ManageUserModal({
  user,
  schoolModel,
  onClose,
}: {
  user: RoleUser & { kind: ManageKind }
  schoolModel: string | null
  onClose: () => void
}) {
  const router = useRouter()
  const { toast } = useToast()
  const kind = user.kind
  const badge = roleBadge[user.roleKey]
  const record = fullRecord[kind]
  const userId = user.userId ?? null
  const targetId = (kind === 'staff' ? user.staffId : kind === 'parent' ? user.familyId : user.studentId) ?? user.id

  // Students sign in with a school login and PIN, not an email account, so email-based
  // credentials, invitations, and email confirmation only apply to staff and parents.
  const hasEmailAccess = kind !== 'student'
  // Someone still on a pending invite has nothing to activate yet; they activate by joining.
  const canToggleStatus = kind !== 'student' && (user.status === 'active' || Boolean(userId))

  const [busy, setBusy] = useState<ManageAction | 'copy_link' | 'remove' | null>(null)
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [savedPassword, setSavedPassword] = useState<string | null>(null)
  const [passwordCopied, setPasswordCopied] = useState(false)
  const [editName, setEditName] = useState(user.displayName)
  const [editEmail, setEditEmail] = useState(user.email ?? '')
  const [confirmRemove, setConfirmRemove] = useState(false)
  const [error, setError] = useState('')
  const currentRole = currentChangeRole(user)
  const [newRole, setNewRole] = useState<ChangeRole>(currentRole ?? 'teacher_guide')

  const passwordValid = password.length >= 8 && password.length <= 72
  const detailsChanged =
    editName.trim() !== user.displayName || (hasEmailAccess && editEmail.trim().toLowerCase() !== (user.email ?? ''))

  const patch = async (action: ManageAction, extra: Record<string, unknown> = {}) => {
    const res = await fetch('/api/operator/users', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, targetId, kind, userId, ...extra }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || data.success === false) {
      throw new Error(data.error || 'That change could not be saved. Try again.')
    }
    return data as { success: true; message?: string; inviteUrl?: string; emailed?: boolean; emailError?: string }
  }

  const run = async (key: ManageAction | 'copy_link' | 'remove', work: () => Promise<void>) => {
    setBusy(key)
    setError('')
    try {
      await work()
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Something went wrong. Check your connection and try again.'
      setError(message)
      toast({ title: 'Action not completed', description: message, type: 'error' })
    } finally {
      setBusy(null)
    }
  }

  const onSetPassword = (e: React.FormEvent) => {
    e.preventDefault()
    if (!passwordValid) {
      setError('Use a password between 8 and 72 characters.')
      return
    }
    const value = password
    void run('reset_password', async () => {
      await patch('reset_password', { value })
      setSavedPassword(value)
      setPasswordCopied(false)
      setPassword('')
      toast({ title: 'Password updated', description: `Share the new password with ${user.displayName}.`, type: 'success' })
      router.refresh()
    })
  }

  const onCopyPassword = async () => {
    if (!savedPassword) return
    if (await copyText(savedPassword)) {
      setPasswordCopied(true)
      toast({ title: 'Password copied', type: 'success' })
    } else {
      toast({ title: 'Could not copy password', description: 'Select the password and copy it manually.', type: 'error' })
    }
  }

  const onCopyLink = () =>
    run('copy_link', async () => {
      const data = await patch('resend_invite', { sendEmail: false })
      if (!data.inviteUrl) throw new Error('The access link could not be created. Try again.')
      const url = data.inviteUrl.startsWith('http') ? data.inviteUrl : `${window.location.origin}${data.inviteUrl}`
      if (await copyText(url)) {
        toast({ title: 'Access link copied', description: 'Any earlier link for this person no longer works.', type: 'success' })
      } else {
        throw new Error('Could not copy the link. Check clipboard permissions and try again.')
      }
      router.refresh()
    })

  const onResendInvite = () =>
    run('resend_invite', async () => {
      const data = await patch('resend_invite', { sendEmail: true })
      if (data.emailed === false) {
        toast({
          title: 'Invite email not sent',
          description: data.emailError || 'Use “Copy access link” to share it directly.',
          type: 'warning',
        })
      } else {
        toast({ title: 'Invite email sent', description: user.email ? `We emailed ${user.email}.` : undefined, type: 'success' })
      }
      router.refresh()
    })

  const onConfirmEmail = () =>
    run('confirm_email', async () => {
      await patch('confirm_email')
      toast({ title: 'Email confirmed', description: `${user.displayName} can sign in without a confirmation email.`, type: 'success' })
      router.refresh()
    })

  const onSaveDetails = (e: React.FormEvent) => {
    e.preventDefault()
    const name = editName.trim()
    const email = editEmail.trim()
    if (!name) {
      setError('Enter a name before saving.')
      return
    }
    void run('update_details', async () => {
      await patch('update_details', hasEmailAccess ? { name, email } : { name })
      toast({ title: 'Details saved', type: 'success' })
      router.refresh()
    })
  }

  const onToggleStatus = () => {
    const status = user.status === 'active' ? 'inactive' : 'active'
    void run('toggle_status', async () => {
      await patch('toggle_status', { status })
      toast({
        title: status === 'active' ? 'User activated' : 'User deactivated',
        description: `${user.displayName} is now ${status}.`,
        type: 'success',
      })
      router.refresh()
    })
  }

  const onChangeRole = () => {
    if (!currentRole || newRole === currentRole) return
    void run('change_role', async () => {
      await patch('change_role', { newRole })
      const roleLabel = roleOptions.find((option) => option.value === newRole)?.label ?? 'new role'
      toast({
        title: 'Role changed',
        description: `${user.displayName} is now a ${roleLabel}.`,
        type: 'success',
      })
      router.refresh()
      onClose()
    })
  }

  const onRemove = () =>
    run('remove', async () => {
      const params = new URLSearchParams({ id: targetId, kind })
      const res = await fetch(`/api/operator/users?${params.toString()}`, { method: 'DELETE' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || data.success === false) {
        throw new Error(data.error || 'This person could not be removed. Try again.')
      }
      toast({ title: 'Removed from school', description: `${user.displayName} no longer has access.`, type: 'success' })
      onClose()
      router.refresh()
    })

  const disabled = busy !== null

  return (
    <DialogContent
      aria-describedby={undefined}
      className="max-h-[90vh] max-w-xl overflow-y-auto p-0 [&>button:last-child]:hidden"
    >
      <div className="flex items-start gap-4 border-b border-[var(--line)] p-6">
        <div
          className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-sm font-bold ${avatarTint[user.roleKey]}`}
          aria-hidden
        >
          {initials(user.displayName)}
        </div>
        <div className="min-w-0 flex-1">
          <DialogTitle className="truncate text-lg font-bold text-[var(--navy)]">{user.displayName}</DialogTitle>
          <p className="truncate text-sm text-[var(--slate)]">{user.email || user.login || user.subMeta || '—'}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold ${badge.className}`}>
              {badge.label}
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${
                user.status === 'active'
                  ? 'bg-[var(--emerald-tint)] text-emerald-800'
                  : 'bg-amber-50 text-amber-800'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${user.status === 'active' ? 'bg-emerald-500' : 'bg-amber-500'}`}
                aria-hidden
              />
              {user.status === 'active' ? 'Active' : 'Invited'}
            </span>
          </div>
        </div>
        <DialogClose
          aria-label="Close"
          className="rounded-[9px] p-1.5 text-[var(--slate)] hover:bg-[var(--bg-soft)] hover:text-[var(--navy)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--emerald)]"
        >
          <X className="h-4 w-4" aria-hidden />
        </DialogClose>
      </div>

      <div className="space-y-6 p-6">
        {error && (
          <div role="alert" className="rounded-[10px] border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-600">
            {error}
          </div>
        )}

        {hasEmailAccess ? (
          <section aria-labelledby="manage-password" className="space-y-3">
            <SectionTitle id="manage-password">Password &amp; credentials</SectionTitle>
            <form onSubmit={onSetPassword} className="space-y-3">
              <label htmlFor="manage-new-password" className="block text-sm font-medium text-[var(--navy)]">
                New password
              </label>
              <div className="flex flex-wrap gap-2">
                <div className="relative min-w-0 flex-1">
                  <Input
                    id="manage-new-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="8 to 72 characters"
                    autoComplete="new-password"
                    minLength={8}
                    maxLength={72}
                    className="pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    aria-pressed={showPassword}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-[var(--slate)] hover:text-[var(--navy)]"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
                  </button>
                </div>
                <button
                  type="button"
                  className={smallButton}
                  disabled={disabled}
                  onClick={() => {
                    setPassword(generatePassword())
                    setShowPassword(true)
                  }}
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden />
                  Generate password
                </button>
              </div>
              <Button type="submit" size="sm" disabled={disabled || !passwordValid}>
                <KeyRound className="mr-2 h-4 w-4" aria-hidden />
                {busy === 'reset_password' ? 'Setting password…' : 'Set password'}
              </Button>
            </form>
            {savedPassword && (
              <div
                role="status"
                className="flex flex-wrap items-center gap-3 rounded-[10px] border border-emerald-200 bg-[var(--emerald-tint)] px-4 py-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-emerald-900">Password set. Share it securely.</p>
                  <code className="mt-1 block break-all font-mono text-sm text-[var(--navy)]">{savedPassword}</code>
                </div>
                <button type="button" className={smallButton} onClick={onCopyPassword}>
                  {passwordCopied ? <Check className="h-3.5 w-3.5" aria-hidden /> : <Copy className="h-3.5 w-3.5" aria-hidden />}
                  {passwordCopied ? 'Copied' : 'Copy password'}
                </button>
              </div>
            )}
          </section>
        ) : (
          <section aria-labelledby="manage-password" className="space-y-2">
            <SectionTitle id="manage-password">Sign-in</SectionTitle>
            <p className="rounded-[10px] border border-[var(--line)] bg-[var(--bg-soft)] p-4 text-sm leading-6 text-[var(--slate)]">
              {user.login
                ? `Signs in with the school login “${user.login}”${user.hasPin ? ' and a 4-digit PIN' : ''}.`
                : 'No student login has been set up yet.'}{' '}
              Change login details from the {record.label} page.
            </p>
          </section>
        )}

        {hasEmailAccess && (
          <section aria-labelledby="manage-access" className="space-y-3">
            <SectionTitle id="manage-access">Access &amp; invitations</SectionTitle>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={smallButton} disabled={disabled} onClick={onCopyLink}>
                <LinkIcon className="h-3.5 w-3.5" aria-hidden />
                {busy === 'copy_link' ? 'Copying…' : 'Copy access link'}
              </button>
              <button
                type="button"
                className={smallButton}
                disabled={disabled || !user.email}
                onClick={onResendInvite}
              >
                <Mail className="h-3.5 w-3.5" aria-hidden />
                {busy === 'resend_invite' ? 'Sending…' : user.status === 'active' ? 'Send sign-in link' : 'Resend invite email'}
              </button>
              <button
                type="button"
                className={smallButton}
                disabled={disabled || !userId}
                onClick={onConfirmEmail}
              >
                <MailCheck className="h-3.5 w-3.5" aria-hidden />
                {busy === 'confirm_email' ? 'Confirming…' : 'Confirm email'}
              </button>
            </div>
            {!userId && (
              <p className="text-xs text-[var(--slate)]">
                Email confirmation is available once they create their account.
              </p>
            )}
          </section>
        )}

        <section aria-labelledby="manage-details" className="space-y-3">
          <SectionTitle id="manage-details">Edit details</SectionTitle>
          <form onSubmit={onSaveDetails} className="space-y-3">
            <div>
              <label htmlFor="manage-name" className="mb-1 block text-sm font-medium text-[var(--navy)]">
                Full name
              </label>
              <Input id="manage-name" value={editName} onChange={(e) => setEditName(e.target.value)} />
            </div>
            {hasEmailAccess && (
              <div>
                <label htmlFor="manage-email" className="mb-1 block text-sm font-medium text-[var(--navy)]">
                  Email
                </label>
                <Input
                  id="manage-email"
                  type="email"
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  placeholder="name@example.com"
                />
              </div>
            )}
            <Button type="submit" size="sm" variant="outline" disabled={disabled || !detailsChanged}>
              {busy === 'update_details' ? 'Saving…' : 'Save changes'}
            </Button>
          </form>
        </section>

        {schoolModel === 'microschool' && currentRole && kind !== 'operator' && (
          <section aria-labelledby="manage-role" className="space-y-3">
            <SectionTitle id="manage-role">Change user type / role</SectionTitle>
            <div>
              <label htmlFor="manage-role-select" className="mb-1 block text-sm font-medium text-[var(--navy)]">
                Role
              </label>
              <select
                id="manage-role-select"
                value={newRole}
                onChange={(event) => setNewRole(event.target.value as ChangeRole)}
                disabled={disabled}
                className="h-10 w-full rounded-[9px] border border-[var(--line)] bg-white px-3 text-sm text-[var(--navy)] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {roleOptions.map((option) => (
                  <option key={option.value} value={option.value} disabled={option.value === currentRole}>
                    {option.label}
                    {option.value === currentRole ? ' (current)' : ''}
                  </option>
                ))}
              </select>
            </div>
            {newRole === 'operator' && newRole !== currentRole && (
              <p className="rounded-[10px] border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-800">
                Promoting to Operator grants administrative privileges over this school.
              </p>
            )}
            <Button
              type="button"
              size="sm"
              disabled={disabled || newRole === currentRole}
              onClick={onChangeRole}
            >
              {busy === 'change_role' ? 'Changing role…' : 'Change role'}
            </Button>
          </section>
        )}

        <section aria-labelledby="manage-status" className="space-y-3">
          <SectionTitle id="manage-status">Status &amp; removal</SectionTitle>
          <div className="flex flex-wrap gap-2">
            {canToggleStatus && (
              <button type="button" className={smallButton} disabled={disabled} onClick={onToggleStatus}>
                {user.status === 'active' ? (
                  <UserX className="h-3.5 w-3.5" aria-hidden />
                ) : (
                  <UserCheck className="h-3.5 w-3.5" aria-hidden />
                )}
                {busy === 'toggle_status' ? 'Updating…' : user.status === 'active' ? 'Deactivate user' : 'Activate user'}
              </button>
            )}
            {!confirmRemove && (
              <button
                type="button"
                disabled={disabled}
                onClick={() => setConfirmRemove(true)}
                className="inline-flex items-center gap-1.5 rounded-[9px] border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden />
                Remove from school
              </button>
            )}
          </div>
          {confirmRemove && (
            <div
              role="alertdialog"
              aria-labelledby="manage-remove-title"
              aria-describedby="manage-remove-desc"
              className="rounded-[10px] border border-red-200 bg-red-50 p-4"
            >
              <p id="manage-remove-title" className="text-sm font-bold text-red-800">
                Remove {user.displayName} from your school?
              </p>
              <p id="manage-remove-desc" className="mt-1 text-sm leading-6 text-red-700">
                They will lose access to this school. This can’t be undone.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={disabled}
                  onClick={onRemove}
                  className="inline-flex items-center gap-1.5 rounded-[9px] bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {busy === 'remove' ? 'Removing…' : 'Yes, remove'}
                </button>
                <button
                  type="button"
                  className={smallButton}
                  disabled={disabled}
                  onClick={() => setConfirmRemove(false)}
                  autoFocus
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </section>
      </div>

      {record.href !== '/roles' && (
        <div className="border-t border-[var(--line)] bg-[var(--bg-soft)] px-6 py-4">
          <Link
            href={record.href}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--navy)] hover:underline"
          >
            Open full record in {record.label}
            <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>
      )}
    </DialogContent>
  )
}

export default function SchoolUsersClient({
  initialUsers,
  defaultTab = 'users',
  schoolModel,
}: {
  initialUsers: RoleUser[]
  defaultTab?: Tab
  schoolModel: string | null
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
  // Track the open row by identity so a refresh shows fresh data, and a removed row closes the modal.
  const [managing, setManaging] = useState<{ id: string; kind: RoleUser['kind'] } | null>(null)
  const managedUser = managing
    ? users.find((u) => u.id === managing.id && u.kind === managing.kind) ?? null
    : null
  const counts = roleCounts(users)
  const filtered = filterRoleUsers(users, { search, role: roleFilter, status: statusFilter })

  const resetForm = () => {
    setInviteRole('operator')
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
      if (inviteRole === 'operator') {
        const res = await fetch('/api/invitations', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ role: 'operator', name: trimmedName, email: trimmedEmail, send: true }),
        })
        const data = await res.json().catch(() => ({}))
        if (!res.ok) {
          setFormError(data.error || 'Could not invite this operator.')
          return
        }
        toast({ title: 'Invitation sent', description: `We emailed an operator invite to ${trimmedEmail}.`, type: 'success' })
      } else if (inviteRole === 'teacher') {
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
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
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
              <span className="text-xs font-semibold text-[var(--slate)]">Role</span>
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value as RoleFilter)}
                className="h-10 rounded-[9px] border border-[var(--line)] bg-white px-3 text-sm text-[var(--navy)]"
              >
                {roleFilters.map((item) => {
                  const count = item.key === 'all' ? counts.all : counts[item.key]
                  return (
                    <option key={item.key} value={item.key}>
                      {item.label} ({count})
                    </option>
                  )
                })}
              </select>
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
                                <RowActions
                                  user={user}
                                  onManage={(u) => setManaging({ id: u.id, kind: u.kind })}
                                />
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

      <Dialog open={Boolean(managedUser)} onOpenChange={(open) => { if (!open) setManaging(null) }}>
        {managedUser && isManageable(managedUser) && (
          <ManageUserModal
            key={`${managedUser.kind}-${managedUser.id}`}
            user={managedUser}
            schoolModel={schoolModel}
            onClose={() => setManaging(null)}
          />
        )}
      </Dialog>

      <Dialog open={showInvite}onOpenChange={(open) => (open ? setShowInvite(true) : closeInvite())}>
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
                <option value="operator">Operator / School Leader</option>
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
              {inviteRole === 'operator'
                ? 'This invites a co-operator with full administrative and management access to this school. An invitation email with a 14-day join link is sent automatically.'
                : inviteRole === 'teacher'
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
