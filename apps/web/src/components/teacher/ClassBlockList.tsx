'use client'

import { useState } from 'react'
import { DisclosureChevron } from '@/components/ui/disclosure-chevron'

export type BlockStatus = 'not_started' | 'in_progress' | 'done'

export type ClassBlock = {
  title: string
  goals: string[]
  resources: { title: string; url: string }[]
  status: BlockStatus | null
  done: number
  total: number
  learnerLabel: string
  isCurrent: boolean
}

const STATUS_LABEL: Record<BlockStatus, string> = {
  not_started: 'Not started',
  in_progress: 'In progress',
  done: 'Done',
}

const STATUS_STYLE: Record<BlockStatus, string> = {
  not_started: 'bg-slate-100 text-slate-600',
  in_progress: 'bg-emerald-50 text-emerald-800',
  done: 'bg-slate-100 text-[var(--navy)]',
}

export function ClassBlockList({ blocks }: { blocks: ClassBlock[] }) {
  const [open, setOpen] = useState<Set<number>>(
    () => new Set(blocks.flatMap((b, i) => (b.isCurrent ? [i] : []))),
  )
  const allOpen = open.size === blocks.length
  const toggle = (i: number) =>
    setOpen((prev) => {
      const next = new Set(prev)
      if (!next.delete(i)) next.add(i)
      return next
    })

  return (
    <div className="space-y-2">
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => setOpen(allOpen ? new Set() : new Set(blocks.map((_, i) => i)))}
          className="text-sm font-medium text-[var(--slate)] underline underline-offset-4 hover:text-[var(--navy)]"
        >
          {allOpen ? 'Collapse all' : 'Expand all'}
        </button>
      </div>
      <ol className="divide-y divide-[var(--line)] rounded-lg border border-[var(--line)]">
        {blocks.map((b, i) => {
          const isOpen = open.has(i)
          return (
            <li key={i} className={b.isCurrent ? 'bg-emerald-50/40' : undefined}>
              <button
                type="button"
                aria-expanded={isOpen}
                aria-controls={`block-${i}`}
                onClick={() => toggle(i)}
                className="flex w-full items-center gap-3 px-3 py-3 text-left text-sm"
              >
                <DisclosureChevron open={isOpen} />
                <span className="min-w-0 flex-1 font-medium text-[var(--navy)]">
                  {i + 1}. {b.title}
                </span>
                {b.total > 0 && b.status && (
                  <span className="hidden w-24 sm:block" aria-hidden="true">
                    <span className="block h-1.5 overflow-hidden rounded-full bg-slate-100">
                      <span
                        className="block h-full bg-[var(--emerald)]"
                        style={{ width: `${Math.round((b.done / b.total) * 100)}%` }}
                      />
                    </span>
                  </span>
                )}
                {b.status && (
                  <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${STATUS_STYLE[b.status]}`}>
                    {STATUS_LABEL[b.status]}
                    {b.total > 0 ? ` · ${b.done}/${b.total}` : ''}
                  </span>
                )}
                <span className="hidden text-xs text-slate-500 sm:inline">{b.learnerLabel}</span>
              </button>
              {isOpen && (
                <div id={`block-${i}`} className="space-y-2 px-3 pb-3 pl-10 text-sm">
                  {b.goals.map((g, j) => (
                    <p key={j} className="text-slate-600">{g}</p>
                  ))}
                  {b.resources.map((r, j) => (
                    <p key={j}>
                      <a href={r.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">
                        {r.title} ↗
                      </a>
                    </p>
                  ))}
                  {!b.goals.length && !b.resources.length && (
                    <p className="text-slate-500">No materials added yet.</p>
                  )}
                </div>
              )}
            </li>
          )
        })}
      </ol>
    </div>
  )
}
