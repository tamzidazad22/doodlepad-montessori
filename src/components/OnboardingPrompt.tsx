import Link from 'next/link'
import { loadSetup } from '@/lib/onboarding-server'
export default async function OnboardingPrompt({ operatorId }: { operatorId: string }) {
  const state = await loadSetup(operatorId).catch(() => null)
  if (!state)
    return (
      <p role="alert" className="text-sm text-slate-500">
        School setup progress is unavailable.{' '}
        <Link className="underline" href="/getting-started">
          Try again
        </Link>
      </p>
    )
  const { progress } = state
  if (progress.ready)
    return (
      <Link className="text-sm text-slate-500 underline" href="/getting-started">
        Review school setup
      </Link>
    )
  const next = progress.steps.find((s) => s.id === progress.next)!
  return (
    <section className="rounded-[13px] border border-[var(--line)] bg-white p-6">
      <div className="flex flex-wrap items-start justify-between gap-5">
        <div>
          <h2 className="font-semibold text-[var(--navy)]">Get your school ready</h2>
          <p className="mt-2 text-sm text-slate-500">
            {progress.completed} of {progress.total} steps ready · Next: {next.title.toLowerCase()}
          </p>
        </div>
        <Link
          href="/getting-started"
          className="rounded-lg bg-[var(--navy)] px-4 py-2.5 text-sm font-medium text-white"
        >
          {progress.completed ? 'Continue setup' : 'Start setup'} →
        </Link>
      </div>
      <progress
        className="mt-4 h-2 w-full accent-[var(--emerald)]"
        value={progress.completed}
        max={progress.total}
        aria-label="School setup progress"
      />
    </section>
  )
}
