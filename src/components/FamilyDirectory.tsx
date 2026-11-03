'use client'
import { useMemo, useState } from 'react'
import Link from 'next/link'
import { Mail, Phone, Search } from 'lucide-react'
import { Input } from '@/components/ui/input'
import ParentInviteButton from '@/components/ParentInviteButton'
import { groupFamilies, searchFamilies, type DirectoryStudent } from '@/lib/families'

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('')

export default function FamilyDirectory({ students }: { students: DirectoryStudent[] }) {
  const [query, setQuery] = useState('')
  const { families, withoutEmail } = useMemo(() => groupFamilies(students), [students])
  const shown = searchFamilies(families, query)
  const childCount = families.reduce((n, f) => n + f.children.length, 0)

  if (!families.length && !withoutEmail.length)
    return (
      <div className="rounded-[13px] border border-dashed border-[var(--line)] bg-white py-14 text-center">
        <p className="font-medium text-[var(--navy)]">No families yet</p>
        <p className="mt-1 text-sm text-[var(--slate)]">
          Add a student with a parent email and their family will appear here.
        </p>
        <Link
          href="/students"
          className="mt-4 inline-flex rounded-lg bg-[var(--navy)] px-4 py-2 text-sm font-semibold text-white"
        >
          Add a student
        </Link>
      </div>
    )

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full sm:max-w-sm">
          <Search
            className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--slate-light)]"
            aria-hidden
          />
          <Input
            aria-label="Search families"
            placeholder="Search by parent, child, email or phone"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="pl-9"
          />
        </div>
        <p className="text-sm text-[var(--slate)]">
          {families.length} {families.length === 1 ? 'family' : 'families'} · {childCount}{' '}
          {childCount === 1 ? 'student' : 'students'}
        </p>
      </div>

      {shown.length === 0 ? (
        <p className="py-8 text-center text-sm text-[var(--slate)]">No families match “{query}”.</p>
      ) : (
        <ul className="divide-y divide-[var(--line)] overflow-hidden rounded-[13px] border border-[var(--line)] bg-white">
          {shown.map((family) => (
            <li
              key={family.email}
              className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3.5 sm:flex-nowrap"
            >
              <div
                aria-hidden
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--bg-soft)] text-sm font-bold text-[var(--slate)]"
              >
                {initials(family.name || family.email)}
              </div>
              <div className="min-w-0 flex-1 basis-48">
                <p className="truncate font-semibold text-[var(--navy)]">
                  {family.name || 'Parent or guardian'}
                </p>
                <p className="truncate text-sm text-[var(--slate)]">
                  {family.children
                    .map((c) => (c.grade ? `${c.name} (${c.grade})` : c.name))
                    .join(', ')}
                </p>
              </div>
              <div className="flex min-w-0 flex-col gap-1 text-sm sm:items-end">
                <a
                  href={`mailto:${family.email}`}
                  className="inline-flex max-w-full items-center gap-1.5 truncate font-medium text-[var(--navy)] hover:underline"
                >
                  <Mail className="h-3.5 w-3.5 shrink-0 text-[var(--slate-light)]" aria-hidden />
                  <span className="truncate">{family.email}</span>
                </a>
                {family.phone ? (
                  <a
                    href={`tel:${family.phone.replace(/[^\d+]/g, '')}`}
                    className="inline-flex items-center gap-1.5 text-[var(--slate)] hover:text-[var(--navy)] hover:underline"
                  >
                    <Phone className="h-3.5 w-3.5 shrink-0 text-[var(--slate-light)]" aria-hidden />
                    {family.phone}
                  </a>
                ) : (
                  <span className="text-xs text-[var(--slate-light)]">No phone number</span>
                )}
              </div>
              <ParentInviteButton email={family.email} />
            </li>
          ))}
        </ul>
      )}

      {withoutEmail.length > 0 && (
        <section aria-label="Students without a parent email">
          <h2 className="text-sm font-semibold text-[var(--navy)]">Missing a parent email</h2>
          <p className="mt-0.5 text-sm text-[var(--slate)]">
            Their parents can’t be invited to the family portal until you add one.
          </p>
          <ul className="mt-2 divide-y divide-[var(--line)] rounded-[13px] border border-[var(--line)] bg-white">
            {withoutEmail.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-4 px-4 py-3 text-sm">
                <span className="font-medium text-[var(--navy)]">
                  {s.first_name} {s.last_name}
                </span>
                <Link href="/students" className="font-semibold text-[var(--navy)] underline">
                  Add in Students
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
