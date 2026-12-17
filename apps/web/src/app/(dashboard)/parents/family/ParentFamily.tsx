'use client'

import { useState } from 'react'
import FamilyManager from '@/components/FamilyManager'
import { childName, type FamilyView } from '@/lib/families'
import type { GradeChoice } from '@/lib/grades'
import { EmptyNote } from '@/components/portal/PortalPage'
import AuthorizedPickupsCard from '@/components/parents/AuthorizedPickupsCard'
import AdvanceAbsenceSection from '@/components/parents/AdvanceAbsenceModal'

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

  // Admitted, active children a parent can file notices or link pickups for.
  const allChildren = families.flatMap((family) =>
    family.children
      .filter((c) => c.active && c.admission === 'admitted')
      .map((c) => ({ id: c.id, name: childName(c) })),
  )

  return (
    <div className="space-y-4 sm:space-y-5">
      {families.map((family) => (
        <section
          key={family.id}
          className="rounded-[13px] border border-[var(--line)] bg-white p-4 sm:p-5"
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

      <AdvanceAbsenceSection children={allChildren} />

      {families.map((family) => (
        <AuthorizedPickupsCard
          key={family.id}
          familyId={family.id}
          familyName={families.length > 1 ? family.name : undefined}
          children={family.children
            .filter((c) => c.active && c.admission === 'admitted')
            .map((c) => ({ id: c.id, name: childName(c) }))}
        />
      ))}
    </div>
  )
}
