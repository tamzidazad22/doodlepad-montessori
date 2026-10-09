import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Check, ArrowRight } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { getUserRole, getRoleHomePath } from '@/lib/auth/roles'
import { loadSetup } from '@/lib/onboarding-server'
import SetupSchool from '@/components/SetupSchool'
import StudentsPage from '../students/page'
import StaffPage from '../staff/page'
import { CurriculumContent } from '../curriculum/page'
import { ClassesContent } from '../classes/page'
export default async function GettingStarted({
  searchParams,
}: {
  searchParams: Promise<{ step?: string; check?: string }>
}) {
  const db = await createClient()
  const {
    data: { user },
  } = await db.auth.getUser()
  if (!user) redirect('/login')
  const role = getUserRole(user)
  if (role !== 'operator') redirect(getRoleHomePath(role))
  const params = await searchParams
  let state: Awaited<ReturnType<typeof loadSetup>>
  try {
    state = await loadSetup(user.id)
  } catch {
    return (
      <div className="mx-auto max-w-4xl p-8">
        <h1 className="text-2xl font-semibold">Get your school ready</h1>
        <p role="alert" className="my-4 text-red-700">
          Setup progress could not be loaded. Your saved work is safe.
        </p>
        <Link className="underline" href="/getting-started">
          Try again
        </Link>
      </div>
    )
  }
  const { school, progress } = state
  const step = progress.steps.find((s) => s.id === params.step)
  if (params.step && !step) {
    redirect(progress.ready ? '/getting-started' : `/getting-started?step=${progress.next}`)
  }
  const connectingStudent = step?.id === 'students' && progress.activeStudents > 0 && !step.done
  const curriculumClass = progress.classesNeedingCurriculum[0]
  const missingPortalMessage =
    progress.missingStudentEmails && progress.missingParentEmails
      ? 'Add the missing student login and parent emails below to connect both portals.'
      : progress.missingStudentEmails
        ? 'Add a student login email below to connect the student portal.'
        : 'Add a parent email below to connect the family portal.'
  if (params.check === '1' && step?.done)
    redirect(progress.ready ? '/getting-started' : `/getting-started?step=${progress.next}`)
  return (
    <div className="mx-auto max-w-5xl space-y-7 p-5 md:p-8">
      <header>
        <Link href="/dashboard" className="text-sm text-slate-500">
          ← Home
        </Link>
        <h1 className="mt-4 text-3xl font-semibold text-[var(--navy)]">Get your school ready</h1>
        <p className="mt-2 max-w-2xl text-slate-500">
          Set up your classes and choose what each will learn. Your guides can then plan activities
          and schedule sessions.
        </p>
      </header>
      <section
        aria-label="Setup progress"
        className="rounded-[13px] border border-[var(--line)] bg-white p-5"
      >
        <div className="flex justify-between gap-3 text-sm">
          <span>
            {progress.ready
              ? 'Your school setup is ready'
              : `${progress.completed} of ${progress.total} steps ready`}
          </span>
          <span>{Math.round((progress.completed / progress.total) * 100)}%</span>
        </div>
        <progress
          className="mt-3 h-2 w-full accent-[var(--emerald)]"
          value={progress.completed}
          max={progress.total}
          aria-label="Steps ready"
        />
        <details className="mt-4" open={!step}>
          <summary className="cursor-pointer text-sm font-medium">
            {step ? 'View all setup steps' : 'Your setup journey'}
          </summary>
          <ol className="mt-3 divide-y divide-slate-100">
            {progress.steps.map((s, i) => (
              <li key={s.id}>
                <Link
                  href={`/getting-started?step=${s.id}`}
                  aria-current={step?.id === s.id ? 'step' : undefined}
                  className={`flex items-center gap-3 rounded-lg py-3 text-sm ${step?.id === s.id ? 'bg-emerald-50 px-3' : ''}`}
                >
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${s.done ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}
                  >
                    {s.done ? <Check aria-label="Ready" className="h-4 w-4" /> : i + 1}
                  </span>
                  <span className="flex-1">{s.title}</span>
                  <span className="text-xs text-slate-500">
                    {s.done ? 'Ready' : s.missing.length ? 'Needs earlier setup' : 'To do'}
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </details>
        {!step && !progress.ready && (
          <Link
            className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[var(--navy)] px-4 py-2.5 text-sm font-medium text-white"
            href={`/getting-started?step=${progress.next}`}
          >
            {progress.completed ? 'Continue setup' : 'Start setup'}
            <ArrowRight className="h-4 w-4" />
          </Link>
        )}
      </section>
      {step ? (
        <section className="rounded-[13px] border border-[var(--line)] bg-white p-5 md:p-7">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Step {progress.steps.indexOf(step) + 1} of {progress.total}
          </p>
          <h2 className="mt-2 text-xl font-semibold">{step.title}</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">{step.description}</p>
          {params.check === '1' && !step.done && !connectingStudent && (
            <p role="status" className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
              {step.id === 'curriculum' && curriculumClass
                ? `${curriculumClass.name} needs a curriculum. Choose it below, then check progress again.`
                : 'This step is not ready yet. Check the requirements below, save your changes, then check again.'}
            </p>
          )}
          {step.id === 'students' && (
            connectingStudent ? (
              <p
                role="status"
                className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"
              >
                {missingPortalMessage}
              </p>
            ) : (
              <p className="mt-4 text-sm text-slate-500">
                Use a different email for each student login. Parents can use the same email for
                siblings. Students and parents sign up with those exact emails and verify them.
              </p>
            )
          )}
          {step.id === 'guides' && (
            <p className="mt-4 text-sm text-slate-500">
              {progress.waitingGuides
                ? `${progress.waitingGuides} guide invitation(s) are awaiting acceptance. `
                : ''}
              Accept the invitation before adding the guide to a class.
            </p>
          )}
          {step.missing.length ? (
            <div className="mt-5 rounded-lg bg-slate-50 p-4 text-sm">
              <p className="font-medium">Complete these first:</p>
              <ul className="mt-2 space-y-2">
                {step.missing.map((id) => (
                  <li key={id}>
                    <Link className="underline" href={`/getting-started?step=${id}`}>
                      {progress.steps.find((s) => s.id === id)?.title} →
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="mt-6 border-t border-slate-100 pt-6 [&>div]:p-0">
              {step.id === 'school' ? (
                <SetupSchool name={school?.name || String(user.user_metadata?.school_name || '')} />
              ) : step.id === 'students' ? (
                <StudentsPage compact />
              ) : step.id === 'guides' ? (
                <StaffPage compact />
              ) : step.id === 'curriculum' ? (
                <CurriculumContent compact />
              ) : step.id === 'class' ? (
                <ClassesContent compact />
              ) : null}
            </div>
          )}
          <footer className="mt-6 flex flex-wrap items-center gap-4 border-t border-slate-100 pt-5">
            <a
              href={`/getting-started?step=${step.id}&check=1`}
              className="inline-flex items-center gap-2 rounded-lg bg-[var(--navy)] px-4 py-2.5 text-sm font-medium text-white"
            >
              Check progress & continue
              <ArrowRight className="h-4 w-4" />
            </a>
            <Link className="text-sm text-slate-500" href="/dashboard">
              Finish later
            </Link>
          </footer>
        </section>
      ) : progress.ready ? (
        <section className="rounded-[13px] border border-emerald-200 bg-white p-6">
          <h2 className="text-xl font-semibold">Your school is ready</h2>
          <p className="mt-3 text-sm leading-6 text-slate-500">
            Classes and curricula are configured. Your guides can now log in to plan activities,
            schedule learning sessions, and record student progress.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link
              className="inline-flex rounded-lg bg-[var(--navy)] px-4 py-2.5 text-sm font-medium text-white"
              href="/dashboard"
            >
              Go to dashboard
            </Link>
            <Link
              className="inline-flex rounded-lg border border-[var(--line)] bg-white px-4 py-2.5 text-sm font-medium text-[var(--navy)] hover:bg-slate-50"
              href="/classes"
            >
              View classes
            </Link>
          </div>
          <p className="mt-5 text-sm text-slate-500">
            Have students and parents{' '}
            <Link className="underline" href="/join">
              create their own accounts
            </Link>{' '}
            using the emails on their student record, choose the matching role, and verify their
            email. Guides use their invitation link. Ask each person to sign in to confirm their
            portal is connected; setup checks saved records, not whether everyone has signed in.
          </p>
        </section>
      ) : null}
      {!step && (
        <section className="text-sm text-slate-500">
          <h2 className="font-medium text-[var(--navy)]">Set up later, when you need it</h2>
          <p className="mt-2 leading-6">
            Billing, announcements, forms and existing course tools are optional.{' '}
            <Link className="underline" href="/settings">
              Connect Stripe in Settings
            </Link>{' '}
            for online payments, or record payments received outside Doodlepad.
          </p>
        </section>
      )}
    </div>
  )
}
