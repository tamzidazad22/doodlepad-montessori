import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import { getStudentProfile } from '@/lib/student-portal'
import { getStudentClassWorkspace } from '@/lib/portal-server'
import { isStudentLoginEmail } from '@/lib/auth/student-login'

/** A student's own details and password. */
export default async function StudentAccountPage() {
  const db = await createClient()
  const {
    data: { user },
  } = await db.auth.getUser()
  if (!user) redirect('/login')
  if (getUserRole(user) !== 'student') redirect(getRoleHomePath(getUserRole(user)))

  const student = await getStudentProfile(user.id)
  let schoolName: string | null = null
  let username: string | null = null
  let classNames: string[] = []
  if (student) {
    try {
      const admin = createAdminClient()
      const [school, account, workspace] = await Promise.all([
        admin.from('schools').select('name').eq('id', student.school_id).maybeSingle(),
        admin.from('student_accounts').select('username').eq('user_id', user.id).maybeSingle(),
        getStudentClassWorkspace(user),
      ])
      schoolName = (school.data?.name as string | undefined) ?? null
      username = (account.data?.username as string | undefined) ?? null
      classNames = workspace.classes.map((c) => c.name)
    } catch {
      // Sign-in details below still show if the school details cannot be loaded.
    }
  }
  const usesUsername = isStudentLoginEmail(user.email)

  return (
    <div className="mx-auto max-w-2xl space-y-8 p-6 md:p-8">
      <header>
        <h1 className="text-2xl font-semibold">Account</h1>
        <p className="mt-2 text-sm text-slate-500">Your details and how you sign in.</p>
      </header>
      {student && (
        <section className="rounded-[13px] border border-[var(--line)] bg-white p-5">
          <h2 className="font-semibold">Your details</h2>
          <dl className="mt-3 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[8rem_1fr]">
            <dt className="text-slate-500">Name</dt>
            <dd>
              {student.first_name} {student.last_name}
            </dd>
            <dt className="text-slate-500">School</dt>
            <dd>{schoolName || 'Not connected yet'}</dd>
            <dt className="text-slate-500">Classes</dt>
            <dd>{classNames.length ? classNames.join(', ') : 'None assigned yet'}</dd>
          </dl>
          <p className="mt-4 text-xs text-slate-500">
            Your school sets your name and classes. Ask your teacher to change them.
          </p>
        </section>
      )}
      <section className="rounded-[13px] border border-[var(--line)] bg-white p-5">
        <h2 className="font-semibold">Sign-in</h2>
        <dl className="mt-3 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[8rem_1fr]">
          <dt className="text-slate-500">{usesUsername ? 'Username' : 'Email'}</dt>
          <dd>{usesUsername ? (username ?? 'Not set') : user.email}</dd>
        </dl>
        <p className="mt-4 text-xs text-slate-500">
          A parent or your school sets your password. Ask them if you need a new one.
        </p>
      </section>
    </div>
  )
}
