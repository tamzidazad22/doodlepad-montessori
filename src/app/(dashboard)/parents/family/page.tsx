import { PortalPage } from '@/components/portal/PortalPage'
import { getParentBase } from '@/lib/parent-portal-server'
import { getParentFamilyIds, loadFamilyViews } from '@/lib/families-server'
import { loadGradeOptions } from '@/lib/grades-server'
import { DEFAULT_CURRENCY } from '@/lib/school-settings'
import ParentFamily from './ParentFamily'

export default async function ParentFamilyPage() {
  const base = await getParentBase()
  const familyIds = base.user.email_confirmed_at ? await getParentFamilyIds(base.admin, base.user.id) : []
  const families = await loadFamilyViews(base.admin, { familyIds })
  const schoolId = base.schoolIds[0]
  const [grades, school] = await Promise.all([
    schoolId ? loadGradeOptions(base.admin, schoolId) : Promise.resolve([]),
    schoolId
      ? base.admin.from('schools').select('currency').eq('id', schoolId).maybeSingle()
      : Promise.resolve({ data: null }),
  ])

  return (
    <PortalPage title="My family" subtitle="Your details, your children and their logins.">
      <ParentFamily
        initialFamilies={families}
        grades={grades}
        currency={String(school.data?.currency || DEFAULT_CURRENCY).toUpperCase()}
      />
    </PortalPage>
  )
}
