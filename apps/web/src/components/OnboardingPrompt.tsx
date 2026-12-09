import Link from 'next/link'
import { normalizeModuleVisibility } from '@/lib/modules'
import { loadSetup } from '@/lib/onboarding-server'

type SetupState = Awaited<ReturnType<typeof loadSetup>>

// Pass `state` when the caller has already loaded setup progress (null = it failed to load).
export default async function OnboardingPrompt({
  operatorId,
  state: provided,
}: {
  operatorId: string
  state?: SetupState | null
}) {
  const state = provided === undefined ? await loadSetup(operatorId).catch(() => null) : provided
  if (!state)
    return (
      <p role="alert" className="text-sm text-slate-500">
        School setup progress is unavailable.{' '}
        <Link className="underline" href="/getting-started">
          Try again
        </Link>
      </p>
    )
  const progress = state.guidedProgress || state.progress
  if (!state.school) return null
  if (progress.ready || normalizeModuleVisibility(state.school.module_visibility).onboarding_completed_at) return null
  const next = progress.steps.find((s) => s.id === progress.next)
  return (
    <section className="rounded-xl border border-[var(--line)] bg-white p-6 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-5">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex h-2 w-2 rounded-full bg-amber-500" />
            <h2 className="font-semibold text-[var(--navy)]">Finish school setup</h2>
          </div>
          <p className="mt-1 text-sm text-[var(--slate)]">
            {progress.completed} of {progress.total} setup steps complete · Next: {next?.title.toLowerCase() || 'continue'}
          </p>
        </div>
        <Link
          href="/getting-started"
          className="rounded-lg bg-[var(--navy)] px-4 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[var(--navy)]/90"
        >
          {progress.completed ? 'Continue setup' : 'Start setup'} →
        </Link>
      </div>
      <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-slate-100">
        <div
          className="h-full bg-emerald-600 transition-all"
          style={{
            width: `${Math.max(5, Math.round((progress.completed / progress.total) * 100))}%`,
          }}
        />
      </div>
    </section>
  )
}
