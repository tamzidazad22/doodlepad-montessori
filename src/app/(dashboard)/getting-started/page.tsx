import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Check, ArrowRight, Info, Lightbulb, BookOpen, Compass, HelpCircle } from 'lucide-react'
import { getUserRole, getRoleHomePath } from '@/lib/auth/roles'
import { loadSetup } from '@/lib/onboarding-server'
import { STEP_GUIDES } from '@/lib/onboarding'
import SetupSchool from '@/components/SetupSchool'
import FamiliesPage from '../families/page'
import StaffPage from '../staff/page'
import { CurriculumContent } from '../curriculum/page'
import { ClassesContent } from '../classes/page'
import { getRequestUser } from '@/lib/auth/request-user'
export default async function GettingStarted({
  searchParams,
}: {
  searchParams: Promise<{ step?: string; check?: string }>
}) {
  const user = await getRequestUser()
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
  const needsChild = step?.id === 'families' && progress.activeFamilies > 0 && !step.done
  const curriculumClass = progress.classesNeedingCurriculum[0]
  const currentGuide = step ? STEP_GUIDES[step.id] : null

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
          Set up your classes and choose what each will learn. Your teachers can then plan activities
          and schedule sessions.
        </p>
      </header>

      {!step && (
        <section className="rounded-[13px] border border-emerald-100 bg-emerald-50/50 p-5 text-sm">
          <div className="flex items-start gap-3">
            <div className="rounded-lg bg-emerald-100 p-2 text-emerald-800 shrink-0 mt-0.5">
              <Compass className="h-5 w-5" />
            </div>
            <div className="space-y-2">
              <h2 className="font-semibold text-[var(--navy)] text-base">Microschool Founder’s Setup Guide</h2>
              <p className="text-slate-600 leading-relaxed">
                Opening a microschool, learning pod, or Montessori studio has 5 essential core steps. Once these 5 steps are in place, your doors are officially open for teachers, parents, and students.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 text-xs">
                <div className="rounded-lg bg-white border border-emerald-100 p-3 shadow-xs">
                  <p className="font-semibold text-emerald-900 mb-1">✓ Required to Open (Steps 1–5)</p>
                  <p className="text-slate-500 leading-relaxed">
                    School Profile, Enrolled Families, Staff Guides, Studio Classes/Pods, and Learning Plans.
                  </p>
                </div>
                <div className="rounded-lg bg-white border border-slate-200 p-3 shadow-xs">
                  <p className="font-semibold text-slate-700 mb-1">⏱ Optional Anytime Modules</p>
                  <p className="text-slate-500 leading-relaxed">
                    Stripe Tuition Billing, Custom Application Intake Forms, State ESA Voucher Claims, and Staff Timeclocks.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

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
                  <span className="flex-1 font-medium">{s.title}</span>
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

          {/* Contextual Operator Guide */}
          {currentGuide && (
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
                ? 'Open the family below and use “Add a child”.'
                : 'Parents can have several children in one family. You can add or change children later.'}
            </p>
          )}
          {step.id === 'teachers' && (
            <p className="mt-4 text-sm text-slate-500">
              {progress.waitingTeachers
                ? `${progress.waitingTeachers} teacher invitation(s) are awaiting acceptance. `
                : ''}
              Accept the invitation before adding the teacher to a class.
            </p>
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
                <SetupSchool name={school?.name || String(user.user_metadata?.school_name || '')} />
              ) : step.id === 'families' ? (
                <FamiliesPage compact />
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
                <span>Common questions about {step.title.toLowerCase()}</span>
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
            <Link className="text-sm text-slate-500" href="/dashboard">
              Finish later
            </Link>
          </footer>
        </section>
      ) : progress.ready ? (
        <section className="rounded-[13px] border border-emerald-200 bg-white p-6">
          <h2 className="text-xl font-semibold">Your school is ready</h2>
          <p className="mt-3 text-sm leading-6 text-slate-500">
            Classes and curricula are configured. Your teachers can now log in to plan activities,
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
            Invite each parent from <Link className="underline" href="/families">People, Families</Link>{' '}
            and each teacher from <Link className="underline" href="/staff">People, Teachers</Link>. They
            join with the link you copy. Parents can then set up their children’s logins, or you can
            do it for them.
          </p>
        </section>
      ) : null}
      {!step && (
        <>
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

          <section className="rounded-[13px] border border-slate-200 bg-white p-5 text-sm space-y-4">
            <h2 className="font-semibold text-[var(--navy)] flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-emerald-600" />
              <span>Founder Field Guide & Operational FAQs</span>
            </h2>
            <div className="space-y-3 divide-y divide-slate-100 text-xs">
              <div className="pt-2">
                <p className="font-semibold text-slate-800">What if I teach all the classes myself?</p>
                <p className="mt-1 text-slate-600 leading-relaxed">
                  Microschool founders frequently lead their own studios! In Step 3 (Connect a teacher), invite yourself or an alias email as a teacher guide. Once accepted, you can assign yourself to all class pods and run daily roll-call.
                </p>
              </div>
              <div className="pt-3">
                <p className="font-semibold text-slate-800">How do parent invitations and student passwords work?</p>
                <p className="mt-1 text-slate-600 leading-relaxed">
                  Adding a family creates the parent portal account. Parents receive an invite link to view daily feeds and tuition. Parents can set up their children’s passwords, or operators can set child passwords directly on each student profile.
                </p>
              </div>
              <div className="pt-3">
                <p className="font-semibold text-slate-800">What is the difference between same-age and mixed-age studios?</p>
                <p className="mt-1 text-slate-600 leading-relaxed">
                  Same-age groups students of identical grade levels. Mixed-age allows multi-age pods (e.g. Primary Studio for ages 3–6, or Elementary Pod for ages 6–9) where older and younger peers learn together.
                </p>
              </div>
              <div className="pt-3">
                <p className="font-semibold text-slate-800">Can I import an existing spreadsheet roster?</p>
                <p className="mt-1 text-slate-600 leading-relaxed">
                  Yes! In People → Families, you can use the Bulk Import tool to upload a CSV roster of families and students in one go with automatic sibling grouping.
                </p>
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  )
}
