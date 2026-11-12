'use client'

import { useState } from 'react'
import FamilyManager from '@/components/FamilyManager'
import type { FamilyView } from '@/lib/families'
import type { GradeChoice } from '@/lib/grades'
import { EmptyNote } from '@/components/portal/PortalPage'

export default function ParentFamily({
  initialFamilies,
  grades = [],
  currency = 'USD',
}: {
  initialFamilies: FamilyView[]
  grades?: GradeChoice[]
  currency?: string
}) {
  const [families, setFamilies] = useState(initialFamilies)
  if (families.length === 0)
    return <EmptyNote>Your family isn’t linked to a school yet. Ask your school for an invitation.</EmptyNote>
  return (
    <div className="space-y-5">
      {families.map((family) => (
        <section
          key={family.id}
          className="rounded-[13px] border border-[var(--line)] bg-white p-5"
          aria-label={`${family.name}’s family`}
        >
          <h2 className="mb-3 text-lg font-extrabold text-[var(--navy)]">
            {families.length > 1 ? `${family.name}’s family` : family.name}
          </h2>
          <FamilyManager
            family={family}
            actor="parent"
            grades={grades}
            currency={currency}
            onChange={(next) => setFamilies((current) => current.map((f) => (f.id === next.id ? next : f)))}
          />
        </section>
      ))}
    </div>
  )
}
