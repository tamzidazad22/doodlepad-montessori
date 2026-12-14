'use client'

import { useState } from 'react'
import { Calendar, FileText, Star, ChevronDown, ChevronUp, Paperclip } from 'lucide-react'
import type { ChildAssignmentData } from './page'

type AssignmentEntry = ChildAssignmentData['assignments'][number]

function formatDue(dateStr: string | null) {
  if (!dateStr) return 'No due date'
  try {
    const d = new Date(dateStr)
    if (isNaN(d.getTime())) return 'No due date'
    return d.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })
  } catch {
    return 'No due date'
  }
}

function StatusBadge({ status }: { status: string | null }) {
  if (!status || status === 'pending') {
    return (
      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
        Pending
      </span>
    )
  }
  if (status === 'submitted') {
    return (
      <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-semibold text-blue-700">
        Submitted
      </span>
    )
  }
  if (status === 'reviewed') {
    return (
      <span className="rounded-full bg-[var(--emerald-tint)] px-2.5 py-0.5 text-xs font-semibold text-[var(--emerald-dark)]">
        Graded
      </span>
    )
  }
  if (status === 'revision_requested') {
    return (
      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-700">
        Needs Revision
      </span>
    )
  }
  return (
    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
      {status}
    </span>
  )
}

function MasteryStars({ rating }: { rating: number | null }) {
  if (rating === null) return null
  return (
    <span className="inline-flex gap-0.5">
      {[1, 2, 3, 4].map((n) => (
        <Star
          key={n}
          className={`h-4 w-4 ${n <= rating ? 'fill-[var(--emerald)] text-[var(--emerald)]' : 'fill-slate-200 text-slate-200'}`}
        />
      ))}
    </span>
  )
}

function AssignmentRow({ entry }: { entry: AssignmentEntry }) {
  const [open, setOpen] = useState(false)
  const sub = entry.submission

  let attachments: Array<{ name: string; url: string }> = []
  if (sub && Array.isArray(sub.attachments)) {
    attachments = (sub.attachments as Array<{ name?: string; url?: string }>)
      .filter((a) => a.url)
      .map((a) => ({ name: a.name ?? 'File', url: a.url as string }))
  }

  return (
    <div className="rounded-[13px] border border-[var(--line)] bg-white shadow-xs">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-11 w-full items-start justify-between gap-3 p-4 text-left sm:gap-4"
        aria-expanded={open}
      >
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="min-w-0 break-words font-semibold text-[var(--navy)]">{entry.title}</span>
            <StatusBadge status={sub?.status ?? null} />
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--slate-light)]">
            <span>{entry.subject}</span>
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3 w-3" />
              {formatDue(entry.due_date)}
            </span>
            <span>{entry.points} pts</span>
          </div>
        </div>
        {open ? (
          <ChevronUp className="mt-0.5 h-4 w-4 shrink-0 text-[var(--slate-light)]" />
        ) : (
          <ChevronDown className="mt-0.5 h-4 w-4 shrink-0 text-[var(--slate-light)]" />
        )}
      </button>

      {open && (
        <div className="border-t border-[var(--line)] px-4 pb-4 pt-3 space-y-4">
          {entry.instructions && (
            <div>
              <p className="mb-1 text-xs font-bold uppercase tracking-wide text-[var(--slate-light)]">
                Instructions
              </p>
              <p className="text-sm text-[var(--navy)] whitespace-pre-wrap">{entry.instructions}</p>
            </div>
          )}

          {entry.objectives.length > 0 && (
            <div>
              <p className="mb-1 text-xs font-bold uppercase tracking-wide text-[var(--slate-light)]">
                Learning Objectives
              </p>
              <ul className="space-y-1">
                {entry.objectives.map((obj, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm text-[var(--navy)]">
                    <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--emerald)]" />
                    {obj}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {entry.template_materials && entry.template_materials.length > 0 && (
            <div>
              <p className="mb-1 text-xs font-bold uppercase tracking-wide text-[var(--slate-light)]">
                Attached Materials
              </p>
              <div className="flex flex-wrap gap-2">
                {entry.template_materials.map((mat) => (
                  <a
                    key={mat.id}
                    href={mat.doctored_url || mat.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-[var(--navy)] hover:bg-slate-100 transition-colors"
                  >
                    <Paperclip className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                    <span className="truncate">{mat.title}</span>
                    <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded shrink-0">
                      View &rarr;
                    </span>
                  </a>
                ))}
              </div>
            </div>
          )}

          {sub ? (
            <div className="space-y-3 rounded-xl bg-slate-50 p-3">
              <p className="text-xs font-bold uppercase tracking-wide text-[var(--slate-light)]">
                Submission
              </p>

              {sub.response && (
                <p className="text-sm text-[var(--navy)] whitespace-pre-wrap">{sub.response}</p>
              )}

              {attachments.length > 0 && (
                <ul className="space-y-1">
                  {attachments.map((a, i) => (
                    <li key={i}>
                      <a
                        href={a.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-sm text-[var(--navy)] underline underline-offset-2"
                      >
                        <Paperclip className="h-3.5 w-3.5" />
                        {a.name}
                      </a>
                    </li>
                  ))}
                </ul>
              )}

              {sub.status === 'reviewed' && (
                <div className="space-y-2 border-t border-[var(--line)] pt-3">
                  <p className="text-xs font-bold uppercase tracking-wide text-[var(--slate-light)]">
                    Teacher Feedback
                  </p>
                  <div className="flex flex-wrap items-center gap-3">
                    {sub.score !== null && (
                      <span className="text-sm font-semibold text-[var(--navy)]">
                        {sub.score} / {entry.points} pts
                      </span>
                    )}
                    {sub.mastery_rating !== null && (
                      <MasteryStars rating={sub.mastery_rating} />
                    )}
                  </div>
                  {sub.feedback && (
                    <p className="text-sm text-[var(--navy)] whitespace-pre-wrap">{sub.feedback}</p>
                  )}
                </div>
              )}

              {sub.status === 'revision_requested' && sub.revision_note && (
                <div className="space-y-1 border-t border-[var(--line)] pt-3">
                  <p className="text-xs font-bold uppercase tracking-wide text-amber-600">
                    Revision Requested
                  </p>
                  <p className="text-sm text-[var(--navy)] whitespace-pre-wrap">{sub.revision_note}</p>
                </div>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2 rounded-xl bg-slate-50 p-3">
              <FileText className="h-4 w-4 text-[var(--slate-light)]" />
              <p className="text-sm text-[var(--slate)]">
                No submission yet. The student can submit from their Assignments page.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export default function ParentAssignmentsClient({
  children,
}: {
  children: ChildAssignmentData[]
}) {
  const [activeChildId, setActiveChildId] = useState(children[0]?.childId ?? '')

  const activeChild = children.find((c) => c.childId === activeChildId) ?? children[0]

  return (
    <div className="space-y-5">
      {children.length > 1 && (
        <nav
          aria-label="Child selector"
          className="flex flex-wrap gap-2 border-b border-[var(--line)] pb-3"
        >
          {children.map((c) => (
            <button
              key={c.childId}
              type="button"
              onClick={() => setActiveChildId(c.childId)}
              aria-pressed={activeChildId === c.childId}
              className={`rounded-full px-4 py-1.5 text-sm font-semibold transition-colors ${
                activeChildId === c.childId
                  ? 'bg-[var(--navy)] text-white'
                  : 'bg-slate-100 text-[var(--slate)] hover:bg-slate-200'
              }`}
            >
              {c.childName}
            </button>
          ))}
        </nav>
      )}

      {activeChild ? (
        activeChild.assignments.length === 0 ? (
          <div className="rounded-[13px] border border-[var(--line)] bg-white p-6 text-center shadow-xs">
            <p className="text-sm text-[var(--slate)]">No published assignments yet.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {activeChild.assignments.map((entry) => (
              <AssignmentRow key={entry.id} entry={entry} />
            ))}
          </div>
        )
      ) : (
        <p className="text-sm text-[var(--slate)]">No children found.</p>
      )}
    </div>
  )
}
