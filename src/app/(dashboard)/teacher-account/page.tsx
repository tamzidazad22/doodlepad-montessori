import { redirect } from 'next/navigation'
import AccountSettings from '@/components/AccountSettings'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import { getTeacherWorkspace } from '@/lib/portal-server'

/** A teacher's own details and sign-in settings. */
export default async function TeacherAccountPage() {
  const db = await createClient()
  const {
    data: { user },
  } = await db.auth.getUser()
  if (!user) redirect('/login')
  if (getUserRole(user) !== 'teacher_guide') redirect(getRoleHomePath(getUserRole(user)))

  let schoolName: string | null = null
  let name: string | null = null
  let classNames: string[] = []
  try {
    const w = await getTeacherWorkspace(user)
    classNames = w.classes.map((c) => c.name)
    if (w.schoolId) {
      const admin = createAdminClient()
      const [school, staff] = await Promise.all([
        admin.from('schools').select('name').eq('id', w.schoolId).maybeSingle(),
        admin
          .from('staff_members')
          .select('name')
          .eq('school_id', w.schoolId)
          .eq('user_id', user.id)
          .maybeSingle(),
      ])
      schoolName = (school.data?.name as string | undefined) ?? null
      name = (staff.data?.name as string | undefined) ?? null
    }
  } catch {
    // The sign-in settings below still work if the school details cannot be loaded.
  }

  return (
    <div className="mx-auto max-w-2xl space-y-8 p-6 md:p-8">
      <header>
        <h1 className="text-2xl font-semibold text-[var(--navy)]">Account</h1>
        <p className="mt-2 text-sm text-[var(--slate)]">Your details and sign-in settings.</p>
      </header>
      <section className="rounded-[13px] border border-[var(--line)] bg-white p-5">
        <h2 className="font-semibold text-[var(--navy)]">Your details</h2>
        <dl className="mt-3 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[8rem_1fr]">
          <dt className="text-[var(--slate)]">Name</dt>
          <dd>{name || 'Not set'}</dd>
          <dt className="text-[var(--slate)]">Email</dt>
          <dd>{user.email}</dd>
          <dt className="text-[var(--slate)]">School</dt>
          <dd>{schoolName || 'Not connected yet'}</dd>
          <dt className="text-[var(--slate)]">Classes</dt>
          <dd>{classNames.length ? classNames.join(', ') : 'None assigned yet'}</dd>
        </dl>
        <p className="mt-4 text-xs text-[var(--slate)]">
          Your school sets your name and classes. Ask your operator to change them.
        </p>
      </section>
      <section>
        <h2 className="mb-3 font-semibold text-[var(--navy)]">Sign-in</h2>
        <AccountSettings email={user.email ?? ''} />
      </section>
    </div>
  )
}
