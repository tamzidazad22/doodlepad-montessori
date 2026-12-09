import { ExternalLink, RotateCcw } from 'lucide-react'
import { LEVEL_LABELS } from '@/lib/gradebook-grid'
import type { SkillTrend } from '@/lib/gradebook'
import type { ParentGradebook } from '@/lib/parent-gradebook'

const TREND_TEXT: Record<SkillTrend, string> = {
  up: 'Improving',
  down: 'Dipped since last time',
  flat: 'Holding steady',
  new: 'First check',
}

const dateText = (iso: string) => {
  const d = new Date(`${iso}T00:00:00Z`)
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
}

const levelBadge = (level: number) =>
  level >= 4
    ? 'bg-[var(--emerald)] text-white'
    : level === 3
      ? 'bg-[var(--emerald-tint)] text-[var(--emerald-dark)]'
      : 'bg-[var(--bg-soft)] text-[var(--navy)]'

export default function ParentGradebookView({
  data,
  studentName,
}: {
  data: ParentGradebook
  studentName: string
}) {
  const a = data.assignments
  return (
    <section aria-label={`Skill progress for ${studentName}`} className="space-y-6">
      {a && a.assigned > 0 && (
        <div className="rounded-[12px] border border-[var(--line)] bg-white p-4">
          <h2 className="text-sm font-extrabold text-[var(--navy)]">Assignments</h2>
          <p className="mt-1 text-sm text-[var(--slate)]">
            <b className="text-[var(--navy)]">
              Submitted {a.submitted} of {a.assigned}
            </b>
            {' · '}On time {a.onTime}
            {' · '}Late {a.late}
            {' · '}Missing {a.missing}
          </p>
        </div>
      )}

      {data.subjects.length === 0 ? (
        <div className="rounded-[12px] border border-dashed border-[var(--line)] bg-white p-8 text-center">
          <p className="font-semibold text-[var(--navy)]">No scores yet</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-[var(--slate)]">
            When {studentName}’s teacher records how a skill is going, it will show up here with notes and work
            samples.
          </p>
        </div>
      ) : (
        data.subjects.map((group) => (
          <section key={group.subject} aria-label={group.subject}>
            <h2 className="mb-3 text-base font-extrabold text-[var(--navy)]">{group.subject}</h2>
            <ul className="space-y-3">
              {group.skills.map((skill) => (
                <li key={skill.id} className="min-w-0 rounded-[12px] border border-[var(--line)] bg-white p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <h3 className="min-w-0 break-words text-sm font-bold text-[var(--navy)]">{skill.name}</h3>
                    <span className={`rounded-full px-3 py-1 text-xs font-bold ${levelBadge(skill.latest)}`}>
                      {skill.latest} {LEVEL_LABELS[skill.latest]}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[var(--slate)]">
                    {TREND_TEXT[skill.trend]}
                    {skill.best > skill.latest ? ` · Best so far: ${skill.best} ${LEVEL_LABELS[skill.best]}` : ''}
                  </p>
                  {skill.needsRevisit && (
                    <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-800">
                      <RotateCcw className="h-3 w-3" aria-hidden />
                      Being revisited
                    </p>
                  )}
                  <ol className="mt-3 space-y-3 border-t border-[var(--line)] pt-3">
                    {skill.attempts.map((at) => (
                      <li key={at.attempt} className="min-w-0 text-sm">
                        <p className="font-semibold text-[var(--navy)]">
                          Attempt {at.attempt}
                          <span className="font-normal text-[var(--slate)]">
                            {' · '}
                            {dateText(at.assessedOn)}
                            {' · '}
                          </span>
                          {at.level} {LEVEL_LABELS[at.level]}
                        </p>
                        {at.note && <p className="mt-1 whitespace-pre-line break-words text-[var(--slate)]">{at.note}</p>}
                        {at.evidence.length > 0 && (
                          <div className="mt-2">
                            <p className="text-xs font-semibold text-[var(--navy)]">See how your child approached it</p>
                            <ul className="mt-1 flex flex-wrap gap-2">
                              {at.evidence.map((ev, i) => (
                                <li key={`${ev.href}-${i}`} className="min-w-0 max-w-full">
                                  <a
                                    href={ev.href}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex max-w-full items-center gap-2 rounded-[12px] border border-[var(--line)] bg-[var(--bg)] p-1.5 pr-3 text-xs font-semibold text-[var(--navy)] hover:border-[var(--emerald)]"
                                  >
                                    {ev.isImage && (
                                      // eslint-disable-next-line @next/next/no-img-element
                                      <img
                                        src={ev.href}
                                        alt=""
                                        loading="lazy"
                                        className="h-12 w-12 shrink-0 rounded-[8px] object-cover"
                                      />
                                    )}
                                    <span className="min-w-0 break-words">{ev.title}</span>
                                    <ExternalLink className="h-3 w-3 shrink-0" aria-hidden />
                                    <span className="sr-only">(opens in a new tab)</span>
                                  </a>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </li>
                    ))}
                  </ol>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </section>
  )
}
