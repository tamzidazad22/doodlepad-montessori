import { Suspense } from 'react'
import { notFound, redirect } from 'next/navigation'
import { requirePlatformAdmin } from '@/lib/admin-access'
import { createAdminClient } from '@/lib/supabase/admin'
import { detectArchetype } from '@/lib/modules'
import { schoolConfigVisibility } from '@/lib/module-config'
import { BrandLoader } from '@/components/brand/BrandLoader'
import SchoolConfigClient from './SchoolConfigClient'

export const dynamic = 'force-dynamic'

export default async function SchoolConfigPage({ params }: { params: Promise<{ id: string }> }) {
  const access = await requirePlatformAdmin()
  if ('error' in access) {
    if (access.status === 401) redirect('/login')
    notFound()
  }

  const { id } = await params
  const admin = createAdminClient()
  const { data: school } = await admin
    .from('schools')
    .select('id, name, philosophy, module_visibility, time_zone')
    .eq('id', id)
    .maybeSingle()
  if (!school) notFound()

  const actorEmail = access.user.email ?? null
  const actorRole = access.role

  const visibility = schoolConfigVisibility(school)
  return (
    <Suspense
      fallback={
        <BrandLoader
          fullPage
          message="Loading school workspace…"
          submessage="Preparing modules and user directory"
        />
      }
    >
      <SchoolConfigClient
        school={{
          id: school.id,
          name: school.name,
          philosophy: school.philosophy ?? null,
          archetype: detectArchetype(visibility),
          time_zone: (school as { time_zone?: string | null }).time_zone || 'America/Chicago',
        }}
        initialVisibility={visibility}
        actorEmail={actorEmail}
        actorRole={actorRole}
      />
    </Suspense>
  )
}
