import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { Phone } from 'lucide-react'
import { getRoleHomePath, getUserRole, isOperatorRole } from '@/lib/auth/roles'
import { loadLearnerProfile } from '@/lib/learner-profile-server'
import { recordLabel } from '@/lib/learner-profile'
import { APPROACHES, type Approach } from '@/lib/classes'
import { getRequestUser } from '@/lib/auth/request-user'
import { LearnerArtifactsGallery } from '@/components/LearnerArtifactsGallery'
import { ResourceLinks } from '@/components/LearningResources'
import { AssignmentStatsCard } from '@/components/AssignmentStatsCard'
import { loadStudentAssignmentStats } from '@/lib/assignment-tracking-server'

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

  // Access to this learner was verified by loadLearnerProfile; the loader also filters by school.
  let assignmentStats = null
  try {
    assignmentStats = await loadStudentAssignmentStats(profile.schoolId, profile.id)
  } catch {
    assignmentStats = null
  }

  const isOperator = isOperatorRole(role)
  const a = profile.attendance
  const when = (iso: string) =>
    new Intl.DateTimeFormat('en-GB', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
      timeZone: profile.timeZone,
    }).format(new Date(iso))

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
              Across {a.marked} session{a.marked === 1 ? '' : 's'} where attendance was marked.
            </p>
          </>
        )}
      </section>

      {assignmentStats && <AssignmentStatsCard stats={assignmentStats} />}

      <section className="rounded-[13px] border border-[var(--line)] bg-white p-5">
        <h2 className="font-semibold text-[var(--navy)]">Learning plan</h2>
        {profile.classes.every((c) => c.plans.length === 0) ? (
          <p className="mt-2 text-sm text-[var(--slate)]">No subject plans assigned yet.</p>
        ) : (
          <ul className="mt-3 divide-y divide-[var(--line)]">
            {profile.classes.flatMap((c) =>
              c.plans.map((p) => (
                <li key={`${c.id}-${p.title}`} className="py-3 text-sm">
                  <p className="font-medium">
                    {p.title}{' '}
                    <span className="font-normal text-[var(--slate)]">
                      · {c.name} · {APPROACHES[p.approach as Approach] ?? p.approach}
                    </span>
                  </p>
                  {p.override ? (
                    <div className="mt-1 space-y-1 text-[var(--slate)]">
                      <p>Starting point: {p.unitTitle ?? 'Class plan'}</p>
                      {p.override.pace && <p>Pace: {p.override.pace}</p>}
                      {p.override.notes && <p className="whitespace-pre-wrap">{p.override.notes}</p>}
                    </div>
                  ) : (
                    <p className="mt-1 text-[var(--slate)]">Follows the class plan.</p>
                  )}
                </li>
              )),
            )}
          </ul>
        )}
      </section>

      <LearnerArtifactsGallery artifacts={profile.artifacts} studentName={profile.firstName} />

      <section className="rounded-[13px] border border-[var(--line)] bg-white p-5">
        <h2 className="font-semibold text-[var(--navy)]">Recent sessions</h2>
        {profile.sessions.length === 0 ? (
          <p className="mt-2 text-sm text-[var(--slate)]">No sessions yet.</p>
        ) : (
          <ul className="mt-3 divide-y divide-[var(--line)]">
            {profile.sessions.map((s) => (
              <li key={s.id} className="py-3 text-sm">
                <div className="flex flex-wrap justify-between gap-2">
                  <p className="font-medium">
                    {s.title} <span className="font-normal text-[var(--slate)]">· {s.className}</span>
                  </p>
                  <p className="text-[var(--slate)]">{when(s.startsAt)}</p>
                </div>
                <p className="mt-1 text-[var(--slate)]">
                  {recordLabel(s.attendance)} · {recordLabel(s.completion)} ·{' '}
                  {recordLabel(s.understanding)}
                </p>
                {s.studentFeedback && (
                  <p className="mt-2 whitespace-pre-wrap">
                    <span className="font-medium">Feedback to {profile.firstName}:</span>{' '}
                    {s.studentFeedback}
                  </p>
                )}
                {s.sharedWithFamily && (
                  <div className="mt-2 rounded-lg bg-[var(--emerald-tint)] px-3 py-2">
                    <p className="font-medium">
                      Shared with family
                      <span className="font-normal text-[var(--slate)]">
                        {' '}
                        · {when(s.sharedWithFamily.publishedAt)}
                      </span>
                    </p>
                    <p className="mt-1 whitespace-pre-wrap">{s.sharedWithFamily.body}</p>
                  </div>
                )}
                {s.privateNote && (
                  <p className="mt-2 whitespace-pre-wrap rounded-lg bg-[var(--bg-soft)] px-3 py-2">
                    <span className="font-medium">Private note:</span> {s.privateNote}
                  </p>
                )}
                {s.work && (
                  <div className="mt-3 rounded-lg border border-[var(--line)] bg-[var(--bg)] p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <p className="font-medium text-xs text-[var(--navy)]">
                        Student work submission
                      </p>
                      {s.work.submittedAt && (
                        <span className="text-[11px] text-[var(--slate)]">
                          {when(s.work.submittedAt)}
                        </span>
                      )}
                    </div>
                    {s.work.response && (
                      <p className="whitespace-pre-wrap text-xs text-[var(--navy)]">{s.work.response}</p>
                    )}
                    {s.work.resources.length > 0 && (
                      <div className="pt-1">
                        <ResourceLinks items={s.work.resources} />
                      </div>
                    )}
                  </div>
                )}
                {s.activityResources.length > 0 && (
                  <div className="mt-3 space-y-1.5">
                    <p className="text-xs font-medium text-[var(--slate)]">Session materials & resources:</p>
                    <ResourceLinks items={s.activityResources} />
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-xs text-[var(--slate)]">
          Feedback is what the student reads and shared updates are what the family reads. Private
          notes are never shown to either.
        </p>
      </section>
    </div>
  )
}
