import { FinishSchoolSetup } from '@/components/FinishSchoolSetup'
import EnrolmentPage from '@/app/(dashboard)/enrolment/page'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Check, ArrowRight, Info, Lightbulb, Compass, HelpCircle } from 'lucide-react'
import { getUserRole, getRoleHomePath, isOperatorRole } from '@/lib/auth/roles'
import { loadSetup } from '@/lib/onboarding-server'
import SetupSchool from '@/components/SetupSchool'
import FamiliesPage from '@/app/(dashboard)/families/page'
import StaffPage from '@/app/(dashboard)/staff/page'
import { CurriculumContent } from '@/app/(dashboard)/curriculum/page'
import { ClassesContent } from '@/app/(dashboard)/classes/page'
import { getRequestUser } from '@/lib/auth/request-user'
import { normalizeModuleVisibility } from '@/lib/modules'
import { SetupSignOut } from '@/components/SetupSignOut'
export default async function GettingStarted({
  searchParams,
}: {
  searchParams: Promise<{ step?: string; check?: string }>
}) {
  const user = await getRequestUser()
  if (!user) redirect('/login')
  const role = getUserRole(user)
  if (!isOperatorRole(role)) redirect(getRoleHomePath(role))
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
  const { school, guidedProgress: progress } = state

  if (!school) {
    return (
      <div className="mx-auto max-w-2xl p-8">
        <div className="rounded-[13px] border border-[var(--line)] bg-white p-8 text-center space-y-4">
          <h1 className="text-xl font-semibold text-[var(--navy)]">No school provisioned</h1>
          <p className="text-sm text-slate-600">
            School profiles are created directly by Doodlepad administrators. Please contact your administrator to get your school set up.
          </p>
          <SetupSignOut />
        </div>
      </div>
    )
  }

  if (progress.ready || normalizeModuleVisibility(school.module_visibility).onboarding_completed_at) {
    redirect('/dashboard')
  }

  const stepId = params.step || (progress.ready ? undefined : progress.next)
  const step = progress.steps.find((s) => s.id === stepId)
  if (params.step && !step && params.step !== 'enrolment') {
    redirect(progress.ready ? '/getting-started' : `/getting-started?step=${progress.next}`)
  }
  const needsChild = step?.id === 'families' && progress.activeFamilies > 0 && !step.done
  const curriculumClass = progress.classesNeedingCurriculum[0]
  const currentGuide = step?.guide
  const childcare = progress.schoolModel === 'childcare'

  if (params.check === '1' && step?.done)
    redirect(progress.ready ? '/getting-started' : `/getting-started?step=${progress.next}`)
  return (
    <div className="mx-auto max-w-5xl space-y-7 p-5 md:p-8">
      <header>
        <h1 className="mt-4 text-3xl font-semibold text-[var(--navy)]">Get your school ready</h1>
        <p className="mt-2 max-w-2xl text-slate-500">
          {childcare
            ? 'Connect caregivers, prepare rooms, then import your children and family roster.'
            : 'Follow the setup steps for your school, from connecting staff and preparing classes to importing your roster.'}
        </p>
      </header>

      <section
        aria-label="Setup progress"
        className="rounded-[13px] border border-[var(--line)] bg-white p-5"
      >
        <div className="flex justify-between gap-3 text-sm">
          <span>
            {progress.ready
              ? 'Required school setup is ready'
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
                  <span className="flex-1 font-medium">{s.id === 'school' ? 'School details' : s.id === 'teachers' ? 'Add teaching staff' : s.title}</span>
                  <span className="text-xs text-slate-500">
                    {s.done ? 'Ready' : !s.required ? 'Optional · add later' : s.missing.length ? 'Needs earlier setup' : 'To do'}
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
            {step.required
              ? `Step ${progress.steps.filter((item) => item.required).indexOf(step) + 1} of ${progress.total}`
              : step.id === 'curriculum'
                ? 'Optional curriculum'
                : 'Optional roster import'}
          </p>
          <h2 className="mt-2 text-xl font-semibold">{step.id === 'school' ? 'School details' : step.id === 'teachers' ? 'Add teaching staff' : step.title}</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">{step.id === 'teachers' ? 'Add your teaching staff and share invitations when ready. Invitation acceptance can happen later.' : step.description}</p>

          {/* Contextual Operator Guide */}
          {currentGuide && step.id !== 'teachers' && (
            <div className="mt-5 rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 text-sm space-y-3">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                  <Compass className="h-3 w-3" /> Why this matters
                </span>
                <span className="text-xs font-medium text-slate-600">{currentGuide.tagline}</span>
              </div>
              <p className="text-slate-700 text-xs sm:text-sm leading-relaxed">
                {currentGuide.whyItMatters}
              </p>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">How it works:</p>
                <ul className="space-y-1.5 text-slate-600 text-xs">
                  {currentGuide.howItWorks.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-[10px] font-bold text-emerald-800">
                        {idx + 1}
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
              {currentGuide.proTips.length > 0 && (
                <div className="rounded-lg border border-amber-200 bg-amber-50/80 p-3 text-xs text-amber-900 flex items-start gap-2.5">
                  <Lightbulb className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold">Founder Pro-Tip:</span>{' '}
                    {currentGuide.proTips.join(' ')}
                  </div>
                </div>
              )}
            </div>
          )}

          {params.check === '1' && !step.done && !needsChild && (
            <p role="status" className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
              {step.id === 'curriculum' && curriculumClass
                ? `${curriculumClass.name} needs a curriculum. Choose it below, then check progress again.`
                : 'This step is not ready yet. Check the requirements below, save your changes, then check again.'}
            </p>
          )}
          {step.id === 'families' && (
            <p
              role={needsChild ? 'status' : undefined}
              className={
                needsChild
                  ? 'mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900'
                  : 'mt-4 text-sm text-slate-500'
              }
            >
              {needsChild
                ? 'Import your student roster or collect details from families using the options below.'
                : 'You can prepare classes and curriculum before enrolling students. Preview your roster before confirming an import.'}
            </p>
          )}
          {step.id === 'teachers' && (
            <p className="mt-4 text-sm text-slate-500">
              {progress.waitingTeachers
                ? `${progress.waitingTeachers} teacher invitation(s) can be accepted later. `
                : ''}
              You can assign invited teachers now. They can accept their invitations later.
            </p>
          )}
          {step.id === 'curriculum' && (
            <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50/80 p-4 text-sm text-emerald-950 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-semibold text-emerald-900">
                  Curriculum is optional right now. You can flesh out lesson plans and schedules later.
                </p>
                <p className="mt-0.5 text-xs text-emerald-700">
                  Your classes and rooms are configured. You can choose learning plans now or skip directly to your dashboard.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {progress.ready ? (
                  <FinishSchoolSetup label="Skip for now & go to dashboard" />
                ) : (
                  <Link
                    href="/dashboard"
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-3.5 py-2 text-xs font-semibold text-emerald-800 shadow-2xs hover:bg-emerald-100 transition-colors"
                  >
                    Skip for now & go to dashboard →
                  </Link>
                )}
              </div>
            </div>
          )}
          {step.missing.length ? (
            <div className="mt-5 rounded-lg border border-amber-200 bg-amber-50/70 p-4 text-sm text-amber-900">
              <div className="flex items-start gap-2">
                <Info className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                <div className="space-y-2">
                  <p className="font-semibold">Sequential prerequisite required</p>
                  <p className="text-xs text-amber-800 leading-relaxed">
                    {currentGuide?.dependencyNote || 'This step requires data from earlier steps before you can configure it.'}
                  </p>
                  <ul className="mt-2 space-y-1 font-medium">
                    {step.missing.map((id) => (
                      <li key={id}>
                        <Link className="underline hover:text-amber-950 inline-flex items-center gap-1 text-xs" href={`/getting-started?step=${id}`}>
                          Complete {progress.steps.find((s) => s.id === id)?.title} first →
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          ) : (
            <div className="mt-6 border-t border-slate-100 pt-6 [&>div]:p-0">
              {step.id === 'school' ? (
                <SetupSchool name={school?.name || String(user.user_metadata?.school_name || '')} timeZone={school?.time_zone} moduleVisibility={school?.module_visibility} />
              ) : step.id === 'families' ? (
                <FamiliesPage compact bulkOnboarding />
              ) : step.id === 'teachers' ? (
                <StaffPage compact />
              ) : step.id === 'curriculum' ? (
                <CurriculumContent compact />
              ) : step.id === 'class' ? (
                <ClassesContent compact />
              ) : null}
            </div>
          )}

          {/* Expandable FAQs per Step */}
          {currentGuide && currentGuide.faqs.length > 0 && (
            <details className="mt-6 rounded-lg border border-slate-200 bg-white p-3.5 text-sm">
              <summary className="cursor-pointer font-medium text-[var(--navy)] flex items-center gap-2">
                <HelpCircle className="h-4 w-4 text-slate-400" />
                <span>Common questions about this step</span>
              </summary>
              <div className="mt-3 space-y-3 border-t border-slate-100 pt-3 text-xs">
                {currentGuide.faqs.map((faq, i) => (
                  <div key={i} className="space-y-1">
                    <p className="font-semibold text-slate-800">Q: {faq.question}</p>
                    <p className="text-slate-600 leading-relaxed">{faq.answer}</p>
                  </div>
                ))}
              </div>
            </details>
          )}

          <footer className="mt-6 flex flex-wrap items-center gap-4 border-t border-slate-100 pt-5">
            <a
              href={`/getting-started?step=${step.id}&check=1`}
              className="inline-flex items-center gap-2 rounded-lg bg-[var(--navy)] px-4 py-2.5 text-sm font-medium text-white"
            >
              Check progress & continue
              <ArrowRight className="h-4 w-4" />
            </a>
            <Link className="text-sm text-slate-500" href="/getting-started">
              {step.id === 'families' ? 'Import later' : 'Save and return to setup'}
            </Link>
            {step.id === 'curriculum' && (
              <Link
                className="text-sm font-medium text-emerald-700 hover:text-emerald-800"
                href={progress.ready ? '/getting-started' : '/dashboard'}
              >
                {progress.ready ? 'Finish setup →' : 'Skip for now & go to dashboard →'}
              </Link>
            )}
          </footer>
        </section>
      ) : params.step === 'enrolment' ? (
        <section className="rounded-[13px] border border-[var(--line)] bg-white p-5">
          <Link href="/getting-started?step=families" className="text-sm underline">← Roster import options</Link>
          <EnrolmentPage />
        </section>
      ) : progress.ready ? (
        <section className="space-y-4 rounded-[13px] border border-emerald-200 bg-white p-6">
          <h2 className="text-xl font-semibold">Your school basics are ready</h2>
          <p className="text-sm text-[var(--slate)]">Your classes and staff are configured. You can import students and families now or add them from the portal later.</p>
          <Link href="/getting-started?step=families" className="text-sm font-medium underline">Add students/families</Link>
          <FinishSchoolSetup />
        </section>
      ) : null}
      {!step && (
        <section className="text-sm text-slate-500">
          <h2 className="font-medium text-[var(--navy)]">Optional setup</h2>
          <p className="mt-2">
            School model and time zone are in{' '}
            <Link className="underline" href="/getting-started?step=school">school details</Link>.
          </p>
        </section>
      )}
    </div>
  )
}
