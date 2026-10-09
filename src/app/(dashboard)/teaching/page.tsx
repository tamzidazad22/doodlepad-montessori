import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getRoleHomePath, getUserRole } from '@/lib/auth/roles'
import { getPrimarySchoolContextForUser } from '@/lib/school-context'
export default async function TeachingPage() {
  const db = await createClient()
  const {
    data: { user },
  } = await db.auth.getUser()
  if (!user) redirect('/login')
  const role = getUserRole(user)
  if (role !== 'operator' && role !== 'teacher_guide') redirect(getRoleHomePath(role))
  const { moduleVisibility } = await getPrimarySchoolContextForUser(user, role)
  const tools = [
    {
      href: '/activities',
      title: 'Unit activities',
      description: 'Create activities, tasks, and learning goals within curriculum units.',
      visible: true,
    },
    {
      href: '/sessions',
      title: 'Learning sessions',
      description: 'Schedule sessions, select learners, take attendance, and record progress.',
      visible: true,
    },
  ]
  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6 md:p-8">
      <header>
        <h1 className="text-2xl font-semibold text-[var(--navy)]">Planning</h1>
        <p className="mt-2 text-sm text-slate-500">
          Prepare lessons, materials and work for your learners.
        </p>
      </header>
      <div className="grid gap-4 sm:grid-cols-2">
        {tools
          .filter((t) => t.visible)
          .map((t) => (
            <Link
              key={t.href}
              href={t.href}
              className="flex min-h-32 items-start justify-between gap-4 rounded-[13px] border border-[var(--line)] bg-white p-5 transition-colors hover:border-slate-300 hover:bg-slate-50"
            >
              <div>
                <h2 className="font-medium">{t.title}</h2>
                <p className="mt-2 text-sm leading-6 text-slate-500">{t.description}</p>
              </div>
              <span aria-hidden="true" className="text-slate-400">
                →
              </span>
            </Link>
          ))}
      </div>
    </div>
  )
}
