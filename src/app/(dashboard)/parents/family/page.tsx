import { PortalPage } from '@/components/portal/PortalPage'
import { getParentBase } from '@/lib/parent-portal-server'
import { getParentFamilyIds, loadFamilyViews } from '@/lib/families-server'
import ParentFamily from './ParentFamily'

export default async function ParentFamilyPage() {
  const base = await getParentBase()
  const familyIds = base.user.email_confirmed_at ? await getParentFamilyIds(base.admin, base.user.id) : []
  const families = await loadFamilyViews(base.admin, { familyIds })

  return (
    <PortalPage title="My family" subtitle="Your details, your children and their logins.">
      <ParentFamily initialFamilies={families} />
    </PortalPage>
  )
}
