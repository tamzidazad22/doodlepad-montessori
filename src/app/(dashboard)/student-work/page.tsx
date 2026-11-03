import StudentSessions from '@/components/StudentSessions'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import { getStudentProfile } from '@/lib/student-portal'
export default async function StudentWorkPage() {
  const db = await createClient()
  const {
    data: { user },
  } = await db.auth.getUser()
  if (!user) redirect('/login')
  if (getUserRole(user) !== 'student') redirect(getRoleHomePath(getUserRole(user)))
  const student = await getStudentProfile(user.id)
  return (
    <div className="mx-auto max-w-4xl space-y-8 p-6 md:p-8">
      <header>
        <h1 className="text-2xl font-semibold">My work</h1>
        <p className="mt-2 text-sm text-slate-500">
          Work to finish and feedback from your teacher.
        </p>
      </header>
      <StudentSessions />
      {!student && (
        <p className="text-sm text-slate-500">
          Ask your school to connect this login to your student record.
        </p>
      )}
    </div>
  )
}
