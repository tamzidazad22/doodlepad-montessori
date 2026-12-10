'use client'

import AccountSettings from '@/components/AccountSettings'
import { User, ShieldCheck, School, Calendar, Mail, CheckCircle2 } from 'lucide-react'
import type { SchoolArchetype } from '@/lib/modules'

type ProfileUser = {
  id: string
  email: string
  displayName: string
  role: string
  roleLabel: string
  schoolName: string | null
  schoolArchetype: SchoolArchetype | null
  createdAt: string | null
  lastSignInAt: string | null
}

function formatDate(iso: string | null): string {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })
}

function archetypeLabel(archetype: SchoolArchetype | null): string {
  const labels: Record<SchoolArchetype, string> = {
    childcare: 'Childcare',
    elementary: 'Elementary',
    hybrid_microschool: 'Hybrid Microschool',
    microschool: 'Microschool',
    custom: 'Custom',
  }
  return archetype ? (labels[archetype] ?? archetype) : ''
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .map((w) => w[0] ?? '')
    .slice(0, 2)
    .join('')
    .toUpperCase()
}

export default function ProfileClient({ user }: { user: ProfileUser }) {
  const orgDisplay = user.schoolName
    ? user.schoolArchetype
      ? `${user.schoolName} · ${archetypeLabel(user.schoolArchetype)}`
      : user.schoolName
    : 'Independent'

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-bold text-[var(--navy)]">Profile</h1>
        <p className="mt-1 text-sm text-[var(--slate)]">
          Your personal account information, organization role, and sign-in credentials.
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {/* Card 1: User Identity */}
        <div className="rounded-xl border border-[var(--line)] bg-white p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-4">
            <div className="bg-[var(--navy)] text-white w-14 h-14 rounded-full flex items-center justify-center font-bold text-lg shrink-0">
              {initials(user.displayName)}
            </div>
            <div className="min-w-0">
              <p className="text-lg font-bold text-[var(--navy)] truncate">{user.displayName}</p>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--emerald-tint)] px-2.5 py-0.5 text-xs font-semibold text-[var(--emerald-dark)]">
                <ShieldCheck className="h-3.5 w-3.5" />
                {user.roleLabel}
              </span>
            </div>
          </div>

          <dl className="space-y-3 text-sm">
            <div className="flex items-start gap-3">
              <User className="mt-0.5 h-4 w-4 shrink-0 text-[var(--slate)]" />
              <div>
                <dt className="text-xs font-medium text-[var(--slate)]">Full Name</dt>
                <dd className="font-medium text-[var(--navy)]">{user.displayName}</dd>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <Mail className="mt-0.5 h-4 w-4 shrink-0 text-[var(--slate)]" />
              <div>
                <dt className="text-xs font-medium text-[var(--slate)]">Primary Email</dt>
                <dd className="font-medium text-[var(--navy)]">{user.email}</dd>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <School className="mt-0.5 h-4 w-4 shrink-0 text-[var(--slate)]" />
              <div>
                <dt className="text-xs font-medium text-[var(--slate)]">Organization</dt>
                <dd className="font-medium text-[var(--navy)]">{orgDisplay}</dd>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--emerald)]" />
              <div>
                <dt className="text-xs font-medium text-[var(--slate)]">Account Status</dt>
                <dd className="font-medium text-[var(--emerald-dark)]">Active</dd>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-[var(--slate)]" />
              <div>
                <dt className="text-xs font-medium text-[var(--slate)]">Account Created</dt>
                <dd className="font-medium text-[var(--navy)]">{formatDate(user.createdAt)}</dd>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-[var(--slate)]" />
              <div>
                <dt className="text-xs font-medium text-[var(--slate)]">Last Sign-in</dt>
                <dd className="font-medium text-[var(--navy)]">{formatDate(user.lastSignInAt)}</dd>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <User className="mt-0.5 h-4 w-4 shrink-0 text-[var(--slate)]" />
              <div>
                <dt className="text-xs font-medium text-[var(--slate)]">User ID</dt>
                <dd className="font-mono text-xs text-[var(--slate)] break-all">{user.id}</dd>
              </div>
            </div>
          </dl>
        </div>

        {/* Card 2: Sign-in & Security */}
        <div className="rounded-xl border border-[var(--line)] bg-white p-6 shadow-sm space-y-4">
          <div>
            <h2 className="text-base font-bold text-[var(--navy)]">Sign-in &amp; Security</h2>
            <p className="mt-1 text-sm text-[var(--slate)]">
              Update your password or change your sign-in email address.
            </p>
          </div>
          <AccountSettings email={user.email} />
        </div>
      </div>
    </div>
  )
}
