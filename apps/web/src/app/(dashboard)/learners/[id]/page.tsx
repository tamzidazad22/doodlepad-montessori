import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { Phone } from 'lucide-react'
import { getRoleHomePath, getUserRole, isOperatorRole } from '@/lib/auth/roles'
import { loadLearnerProfile } from '@/lib/learner-profile-server'
import { getRequestUser } from '@/lib/auth/request-user'

/** Complete learner profile route for operators, admins, and teachers. */
export default async function LearnerProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const user = await getRequestUser()
  if (!user) redirect('/login')

  const role = getUserRole(user)
  if (!isOperatorRole(role) && role !== 'teacher_guide') {
    redirect(getRoleHomePath(role))
  }

  let profile
  try {
    profile = await loadLearnerProfile(user, id)
  } catch {
    return (
      <p role="alert" className="p-8 text-red-700">
        This learner could not be loaded. Refresh to try again.
      </p>
    )
  }
  if (!profile) notFound()

  const isOperator = isOperatorRole(role)
  const a = profile.attendance
  return (
    <div className="mx-auto max-w-4xl space-y-8 p-6 md:p-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        {isOperator ? (
          <Link href="/classes" className="text-sm text-[var(--slate)] hover:text-[var(--navy)]">
            ← Back to classes
          </Link>
        ) : (
          <Link href="/classes" className="text-sm text-[var(--slate)] hover:text-[var(--navy)]">
            ← My classes
          </Link>
        )}
        {isOperator && (
          <Link
            href={`/students?record=${profile.id}`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-white px-3 py-1.5 text-xs font-medium text-[var(--navy)] shadow-sm hover:bg-[var(--bg-soft)]"
          >
            View full student record & emergency binder →
          </Link>
        )}
      </div>

      <header>
        <h1 className="text-2xl font-semibold text-[var(--navy)]">{profile.name}</h1>
        <p className="mt-2 text-sm text-[var(--slate)]">
          {[
            profile.gradeLevel ? `Grade ${profile.gradeLevel}` : null,
            profile.age !== null ? `Age ${profile.age}` : null,
            profile.classes.map((c) => c.name).join(', '),
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
      </header>

      <section className="rounded-[13px] border border-[var(--line)] bg-white p-5">
        <h2 className="font-semibold text-[var(--navy)]">Family</h2>
        {profile.family ? (
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
            <p className="text-sm">
              {profile.family.name}
              {profile.family.email && (
                <>
                  {' · '}
                  <a className="underline underline-offset-4" href={`mailto:${profile.family.email}`}>
                    {profile.family.email}
                  </a>
                </>
              )}
            </p>
            {profile.family.phone && (
              <a
                href={`tel:${profile.family.phone.replace(/[^\d+]/g, '')}`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 transition-colors"
                title={`Call ${profile.family.phone}`}
              >
                <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                Call {profile.family.phone}
              </a>
            )}
            {profile.family.secondaryPhone && (
              <a
                href={`tel:${profile.family.secondaryPhone.replace(/[^\d+]/g, '')}`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
                title={`Call ${profile.family.secondaryName || 'Secondary Guardian'} (${profile.family.secondaryPhone})`}
              >
                <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                Call {profile.family.secondaryName ? `${profile.family.secondaryName}: ` : ''}{profile.family.secondaryPhone}
              </a>
            )}
          </div>
        ) : (
          <p className="mt-2 text-sm text-[var(--slate)]">No family contact on record.</p>
        )}
        <p className="mt-3 text-xs text-[var(--slate)]">
          To reach every family in a class, use{' '}
          <Link href={isOperator ? '/messages' : '/teacher-messages'} className="underline">
            Messages
          </Link>
          . For anything else about this family, ask the school office.
        </p>
      </section>

      <section className="rounded-[13px] border border-[var(--line)] bg-white p-5">
        <h2 className="font-semibold text-[var(--navy)]">Attendance</h2>
        {a.marked === 0 ? (
          <p className="mt-2 text-sm text-[var(--slate)]">No attendance has been marked yet.</p>
        ) : (
          <>
            <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
              {(
                [
                  ['Present', a.present],
                  ['Late', a.late],
                  ['Absent', a.absent],
                  ['Excused', a.excused],
                ] as const
              ).map(([label, count]) => (
                <div key={label} className="rounded-lg bg-[var(--bg-soft)] px-4 py-3">
                  <dt className="text-[var(--slate)]">{label}</dt>
                  <dd className="mt-1 text-xl font-bold text-[var(--navy)]">{count}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-2 text-xs text-[var(--slate)]">
              Across {a.marked} day{a.marked === 1 ? '' : 's'} where attendance was marked.
            </p>
          </>
        )}
      </section>


    </div>
  )
}
