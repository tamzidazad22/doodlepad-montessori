import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { Sidebar } from '@/components/layout/Sidebar'
import { getUserRole } from '@/lib/auth/roles'
import { createAdminClient } from '@/lib/supabase/admin'
import { normalizeModuleVisibility } from '@/lib/modules'
import { getPrimarySchoolIdForUser } from '@/lib/school-context'

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const role = getUserRole(user)
  const schoolId = await getPrimarySchoolIdForUser(user, role)
  let moduleVisibility = normalizeModuleVisibility(null)

  if (schoolId) {
    const { data: school } = await createAdminClient()
      .from('schools')
      .select('module_visibility')
      .eq('id', schoolId)
      .maybeSingle()

    moduleVisibility = normalizeModuleVisibility(school?.module_visibility)
  }

  return (
    <div className="flex h-full min-h-screen bg-[var(--bg)]">
      <Sidebar role={role} moduleVisibility={moduleVisibility} />
      <main className="flex-1 ml-60 min-h-screen">
        {children}
      </main>
    </div>
  )
}
