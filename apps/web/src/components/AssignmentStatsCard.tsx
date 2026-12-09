import type { AssignmentStats } from '@/lib/assignment-tracking'

const percent = (rate: number | null) => (rate === null ? null : `${Math.round(rate * 100)}%`)

/** Submitted vs on-time counts for one learner. Every figure carries a text label, never colour alone. */
export function AssignmentStatsCard({
  stats,
  title = 'Assignments',
  className = '',
}: {
  stats: AssignmentStats
  title?: string
  className?: string
}) {
  const rate = percent(stats.onTimeRate)
  const cells: Array<[string, string]> = [
    ['On time', rate ? `${stats.onTime} (${rate})` : String(stats.onTime)],
    ['Late', String(stats.late)],
    ['Missing', String(stats.missing)],
    ['Open', String(stats.open)],
  ]
  return (
    <section className={`rounded-[12px] border border-[var(--line)] bg-white p-5 ${className}`}>
      <h2 className="font-semibold text-[var(--navy)]">{title}</h2>
      {stats.assigned === 0 ? (
        <p className="mt-2 text-sm text-[var(--slate)]">No assignments yet.</p>
      ) : (
        <>
          <p className="mt-2 text-sm font-medium text-[var(--navy)]">
            Submitted {stats.submitted} of {stats.assigned}
          </p>
          <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            {cells.map(([label, value]) => (
              <div key={label} className="rounded-[12px] bg-[var(--bg-soft)] px-4 py-3">
                <dt className="text-[var(--slate)]">{label}</dt>
                <dd className="mt-1 text-xl font-bold text-[var(--navy)]">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-2 text-xs text-[var(--slate)]">
            On time means first sent by the session end time. Sending again after feedback does not
            change it.
          </p>
        </>
      )}
    </section>
  )
}
