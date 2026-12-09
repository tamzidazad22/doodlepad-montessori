'use client'

import { useMemo, useState } from 'react'
import {
  ExternalLink,
  FileText,
  Image as ImageIcon,
  CheckCircle2,
  Calendar,
  X,
  Maximize2,
  FolderOpen,
  Award,
  BookOpen,
} from 'lucide-react'
import {
  calculatePortfolioSummary,
  filterPortfolioItems,
  getSubjectBadgeStyle,
  KNOWN_SUBJECTS,
  type PortfolioAttachment,
  type PortfolioItem,
} from '@/lib/student-portfolio'

function formatDate(iso: string): string {
  if (!iso) return ''
  try {
    const d = new Date(iso)
    if (Number.isNaN(d.getTime())) return ''
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(d)
  } catch {
    return ''
  }
}

function getMasteryBadge(rating: number) {
  if (rating >= 4) {
    return {
      label: 'Level 4 · Mastered',
      className: 'bg-[var(--emerald-tint)] text-[var(--emerald-dark)] border-emerald-200',
    }
  }
  if (rating === 3) {
    return {
      label: 'Level 3 · Proficient',
      className: 'bg-emerald-50 text-[var(--emerald-dark)] border-emerald-200',
    }
  }
  if (rating === 2) {
    return {
      label: 'Level 2 · Developing',
      className: 'bg-blue-50 text-blue-700 border-blue-200',
    }
  }
  if (rating === 1) {
    return {
      label: 'Level 1 · Emerging',
      className: 'bg-amber-50 text-amber-800 border-amber-200',
    }
  }
  return null
}

export function StudentPortfolioShowcase({
  items,
  studentName,
  isParentView = false,
}: {
  items: PortfolioItem[]
  studentName?: string
  isParentView?: boolean
}) {
  const [selectedSubject, setSelectedSubject] = useState<string>('all')
  const [selectedTerm, setSelectedTerm] = useState<string>('all')
  const [viewFilter, setViewFilter] = useState<'all' | 'highlights'>('all')
  const [activeImage, setActiveImage] = useState<PortfolioAttachment | null>(null)

  // Derive unique subjects present in the data, in addition to standard subjects
  const availableSubjects = useMemo(() => {
    const subjects = new Set<string>(KNOWN_SUBJECTS)
    for (const item of items) {
      if (item.subject) subjects.add(item.subject)
    }
    return Array.from(subjects)
  }, [items])

  // Summary counts always reflect the full portfolio
  const summary = useMemo(() => calculatePortfolioSummary(items), [items])

  // Filtered showcase works
  const filteredItems = useMemo(() => {
    return filterPortfolioItems(items, {
      subject: selectedSubject,
      term: selectedTerm,
      highlightOnly: viewFilter === 'highlights',
    })
  }, [items, selectedSubject, selectedTerm, viewFilter])

  return (
    <div className="space-y-6">
      {/* Header Context */}
      <div>
        <h2 className="text-xl font-bold tracking-tight text-[var(--navy)]">
          {studentName ? `${studentName}’s Showcase Portfolio` : 'Showcase Portfolio'}
        </h2>
        <p className="mt-1 text-sm text-[var(--slate)]">
          {isParentView
            ? 'A curated record of completed works, teacher feedback, student reflections, and milestone growth over time.'
            : 'Your collection of proudest work, reflections, completed explorations, and milestones.'}
        </p>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        <div className="rounded-[13px] border border-[var(--line)] bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--slate)]">
            Completed Works
          </p>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-[var(--navy)]">
              {summary.total_projects}
            </span>
            <FolderOpen className="h-4 w-4 text-[var(--slate-light)]" />
          </div>
          <p className="mt-1 text-[11px] text-[var(--slate)]">Submissions &amp; explorations</p>
        </div>

        <div className="rounded-[13px] border border-[var(--line)] bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--slate)]">
            Subjects Explored
          </p>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-[var(--navy)]">
              {summary.subjects_covered}
            </span>
            <BookOpen className="h-4 w-4 text-[var(--slate-light)]" />
          </div>
          <p className="mt-1 text-[11px] text-[var(--slate)]">Across studio disciplines</p>
        </div>

        <div className="rounded-[13px] border border-[var(--line)] bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--slate)]">
            Milestones Reached
          </p>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-[var(--emerald-dark)]">
              {summary.milestones_reached}
            </span>
            <Award className="h-4 w-4 text-[var(--emerald)]" />
          </div>
          <p className="mt-1 text-[11px] text-[var(--slate)]">Proficient or mastered (3–4)</p>
        </div>

        <div className="rounded-[13px] border border-[var(--line)] bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--slate)]">
            Proud Reflections
          </p>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-[var(--navy)]">
              {summary.proud_moments_count}
            </span>
            <CheckCircle2 className="h-4 w-4 text-[var(--slate-light)]" />
          </div>
          <p className="mt-1 text-[11px] text-[var(--slate)]">Self-celebrated moments</p>
        </div>
      </div>

      {/* Filter Controls (Standard HTML Select Dropdowns per no-pill-filters rule) */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[13px] border border-[var(--line)] bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          {/* Subject Filter */}
          <label className="flex items-center gap-2 text-xs font-semibold text-[var(--slate)]">
            <span>Subject:</span>
            <select
              value={selectedSubject}
              onChange={(e) => setSelectedSubject(e.target.value)}
              className="h-9 rounded-[8px] border border-[var(--line)] bg-white px-3 text-xs font-semibold text-[var(--navy)] focus:outline-none focus:ring-2 focus:ring-[var(--emerald)]"
            >
              <option value="all">All subjects</option>
              {availableSubjects.map((subject) => (
                <option key={subject} value={subject}>
                  {subject}
                </option>
              ))}
            </select>
          </label>

          {/* Academic Term Filter */}
          <label className="flex items-center gap-2 text-xs font-semibold text-[var(--slate)]">
            <span>Term:</span>
            <select
              value={selectedTerm}
              onChange={(e) => setSelectedTerm(e.target.value)}
              className="h-9 rounded-[8px] border border-[var(--line)] bg-white px-3 text-xs font-semibold text-[var(--navy)] focus:outline-none focus:ring-2 focus:ring-[var(--emerald)]"
            >
              <option value="all">All terms</option>
              <option value="Fall">Fall</option>
              <option value="Winter">Winter</option>
              <option value="Spring">Spring</option>
              <option value="Summer">Summer</option>
            </select>
          </label>

          {/* Highlights Filter */}
          <label className="flex items-center gap-2 text-xs font-semibold text-[var(--slate)]">
            <span>View:</span>
            <select
              value={viewFilter}
              onChange={(e) => setViewFilter(e.target.value as 'all' | 'highlights')}
              className="h-9 rounded-[8px] border border-[var(--line)] bg-white px-3 text-xs font-semibold text-[var(--navy)] focus:outline-none focus:ring-2 focus:ring-[var(--emerald)]"
            >
              <option value="all">All works</option>
              <option value="highlights">Showcase highlights only</option>
            </select>
          </label>
        </div>

        <p className="text-xs text-[var(--slate)]">
          Showing <span className="font-semibold text-[var(--navy)]">{filteredItems.length}</span>{' '}
          of <span className="font-semibold text-[var(--navy)]">{items.length}</span> works
        </p>
      </div>

      {/* Showcase Cards Grid */}
      {filteredItems.length === 0 ? (
        <div className="rounded-[13px] border border-dashed border-[var(--line)] bg-white p-12 text-center">
          <FolderOpen className="mx-auto h-8 w-8 text-[var(--slate-light)]" />
          <p className="mt-3 font-semibold text-[var(--navy)]">No portfolio works found</p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-[var(--slate)]">
            {viewFilter === 'highlights'
              ? 'No showcase highlights found matching this filter. Switch to "All works" to see all explorations.'
              : 'As learning activities are completed and self-reflections are recorded, they will appear here.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {filteredItems.map((item) => {
            const badgeStyle = getSubjectBadgeStyle(item.subject)
            const mastery = getMasteryBadge(item.mastery_rating)
            const formattedDate = formatDate(item.completed_at)

            return (
              <article
                key={item.id}
                className="flex flex-col justify-between rounded-[13px] border border-[var(--line)] bg-white p-5 shadow-sm transition-shadow hover:shadow-md"
              >
                <div className="space-y-3.5">
                  {/* Card Header: Subject Badge + Date + Highlights Badge */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-md border px-2.5 py-0.5 text-xs font-bold ${badgeStyle.bg} ${badgeStyle.text} ${badgeStyle.border}`}
                      >
                        {item.subject}
                      </span>
                      {item.is_showcase_highlight && (
                        <span className="rounded-md border border-emerald-200 bg-[var(--emerald-tint)] px-2 py-0.5 text-[11px] font-bold text-[var(--emerald-dark)]">
                          Highlight
                        </span>
                      )}
                    </div>

                    {formattedDate && (
                      <div className="flex items-center gap-1 text-xs text-[var(--slate)]">
                        <Calendar className="h-3.5 w-3.5 text-[var(--slate-light)]" />
                        <span>{formattedDate}</span>
                      </div>
                    )}
                  </div>

                  {/* Title & Mastery Badge */}
                  <div>
                    <h3 className="text-base font-bold text-[var(--navy)]">{item.title}</h3>
                    {mastery && (
                      <div className="mt-1">
                        <span
                          className={`inline-block rounded-md border px-2 py-0.5 text-[11px] font-semibold ${mastery.className}`}
                        >
                          {mastery.label}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Student Submission Response excerpt (if any) */}
                  {item.student_response && (
                    <div className="text-xs text-[var(--slate)]">
                      <span className="font-semibold text-[var(--navy)]">Student work: </span>
                      <span className="italic line-clamp-3">&ldquo;{item.student_response}&rdquo;</span>
                    </div>
                  )}

                  {/* Student Reflection Highlight */}
                  {item.self_reflection.proud_of && (
                    <div className="rounded-[10px] border border-emerald-100 bg-emerald-50/70 p-3">
                      <p className="text-[11px] font-bold uppercase tracking-wide text-[var(--emerald-dark)]">
                        Proud of
                      </p>
                      <p className="mt-0.5 text-xs font-semibold text-emerald-950">
                        &ldquo;{item.self_reflection.proud_of}&rdquo;
                      </p>
                      {item.self_reflection.next_goal && (
                        <p className="mt-1.5 text-[11px] text-emerald-800">
                          <span className="font-semibold">Next goal: </span>
                          {item.self_reflection.next_goal}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Teacher Feedback Quote Card */}
                  {item.teacher_feedback && (
                    <div className="rounded-[10px] border border-[var(--line)] bg-[var(--bg-soft)] p-3">
                      <p className="text-[11px] font-bold uppercase tracking-wide text-[var(--slate)]">
                        Teacher Feedback
                      </p>
                      <blockquote className="mt-1 text-xs italic text-[var(--navy)]">
                        &ldquo;{item.teacher_feedback}&rdquo;
                      </blockquote>
                    </div>
                  )}
                </div>

                {/* Attachments / Artifacts Previews */}
                {item.attachments.length > 0 && (
                  <div className="mt-4 border-t border-[var(--line)] pt-3">
                    <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[var(--slate-light)]">
                      Artifacts &amp; Evidence ({item.attachments.length})
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {item.attachments.map((att, idx) => {
                        if (att.is_image && att.url) {
                          return (
                            <button
                              key={att.id || idx}
                              type="button"
                              onClick={() => setActiveImage(att)}
                              className="group relative flex h-14 w-14 items-center justify-center overflow-hidden rounded-[8px] border border-[var(--line)] bg-[var(--bg-soft)] transition-colors hover:border-[var(--emerald)]"
                              title={att.title}
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={att.url}
                                alt={att.title}
                                className="h-full w-full object-cover transition-transform group-hover:scale-105"
                              />
                              <div className="absolute inset-0 flex items-center justify-center bg-black/30 opacity-0 transition-opacity group-hover:opacity-100">
                                <Maximize2 className="h-3.5 w-3.5 text-white" />
                              </div>
                            </button>
                          )
                        }

                        return (
                          <a
                            key={att.id || idx}
                            href={att.url || '#'}
                            target={att.url ? '_blank' : undefined}
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--line)] bg-[var(--bg-soft)] px-2.5 py-1.5 text-xs font-semibold text-[var(--navy)] transition-colors hover:bg-white hover:border-[var(--slate-light)]"
                            title={att.title}
                          >
                            <FileText className="h-3.5 w-3.5 text-[var(--slate)]" />
                            <span className="max-w-[130px] truncate">{att.title}</span>
                            {att.url && <ExternalLink className="h-3 w-3 text-[var(--slate-light)]" />}
                          </a>
                        )
                      })}
                    </div>
                  </div>
                )}
              </article>
            )
          })}
        </div>
      )}

      {/* Lightbox / Modal for Artifact Images */}
      {activeImage && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={() => setActiveImage(null)}
        >
          <div
            className="relative max-h-[90vh] max-w-2xl overflow-hidden rounded-[13px] bg-white p-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between border-b border-[var(--line)] pb-2">
              <div className="flex items-center gap-2">
                <ImageIcon className="h-4 w-4 text-[var(--slate)]" />
                <h4 className="text-sm font-bold text-[var(--navy)] truncate max-w-md">
                  {activeImage.title}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setActiveImage(null)}
                className="rounded-full p-1 text-[var(--slate)] hover:bg-[var(--bg-soft)] hover:text-[var(--navy)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {activeImage.url && (
              <div className="max-h-[75vh] overflow-auto">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={activeImage.url}
                  alt={activeImage.title}
                  className="mx-auto h-auto max-w-full rounded-md object-contain"
                />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
export default StudentPortfolioShowcase
