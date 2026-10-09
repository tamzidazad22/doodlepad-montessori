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
    {href:'/activities',title:'Unit activities',description:'Create reusable activities and materials within curriculum units.',visible:true},
    {href:'/sessions',title:'Learning sessions',description:'Schedule explicit groups and record attendance, observations and family updates.',visible:moduleVisibility.scheduling},
    {
      href: '/lesson-planning',
      title: 'Existing lessons',
      description: 'Prepare activities and materials.',
      visible: true,
    },
    {
      href: '/courses',
      title: 'Existing courses',
      description: 'Organize existing lessons into courses.',
      visible: moduleVisibility.courses,
    },
    {
      href: '/assignments',
      title: 'Assignments',
      description: 'Set work and review learner submissions.',
      visible: moduleVisibility.assignments,
    },
    {
      href: '/quizzes',
      title: 'Assessments',
      description: 'Create quizzes and review attempts.',
      visible: moduleVisibility.quizzes,
    },
  ]
  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6 md:p-8">
      <header>
        <h1 className="text-2xl font-semibold text-[var(--navy)]">Planning</h1>
        <p className="mt-2 text-sm text-slate-500">
          Prepare lessons, materials and work for your learners.
        </p>
      </header>
      <div className="divide-y divide-[var(--line)] rounded-[13px] border border-[var(--line)] bg-white px-5">
        {tools
          .filter((t) => t.visible)
          .map((t) => (
            <Link
              key={t.href}
              href={t.href}
              className="flex items-center justify-between gap-4 py-5"
            >
              <div>
                <h2 className="font-medium">{t.title}</h2>
                <p className="mt-1 text-sm text-slate-500">{t.description}</p>
              </div>
              <span aria-hidden="true" className="text-slate-400">
                →
              </span>
            </Link>
          ))}
      </div>
      <p className="text-sm text-slate-500">
        Lessons and courses are shared school resources. Class subject plans live in{' '}
        {role === 'operator' ? (
          <Link className="underline" href="/classes">
            Classes
          </Link>
        ) : (
          <Link className="underline" href="/guide-classes">
            My classes
          </Link>
        )}
        .
      </p>
    </div>
  )
}
