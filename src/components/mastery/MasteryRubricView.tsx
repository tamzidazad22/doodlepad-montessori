'use client'

import { useState } from 'react'
import { Camera, ImageIcon, Maximize2, MessageSquareText, TrendingUp, X } from 'lucide-react'

// Mastery is scored on a 0–4 rubric. The scale and its copy are the source of truth for
// the whole view, so badges, meters and the legend all read from one place.
export type MasteryLevel = 0 | 1 | 2 | 3 | 4

// Montessori-style developmental milestone, shown alongside the numeric rubric.
export type MasteryMilestone = 'Introduced' | 'Practicing' | 'Mastered'

export type MasteryArtifact = {
  id?: string
  url?: string
  caption?: string
  kind?: 'photo' | 'screenshot' | string
}

// A point in a skill's re-assessment history, for the growth trajectory.
export type MasteryCheckpoint = {
  label: string
  date?: string
  level: MasteryLevel
}

export type MasterySkill = {
  id?: string
  name: string
  level: MasteryLevel
  // Montessori developmental milestone.
  milestone?: MasteryMilestone
  // Teacher's note explaining why this level was chosen.
  rationale?: string
  // Longitudinal re-assessment trajectory (Initial submission, Attempt 2, date-stamped growth).
  trajectory?: MasteryCheckpoint[]
  // Photos or screenshots of the learner's work that evidence the level.
  artifacts?: MasteryArtifact[]
}

type LevelMeta = {
  label: string
  // Tailwind utility strings kept inline so each level owns its own tint.
  badge: string
  dot: string
  bar: string
}

export const MASTERY_LEVELS: Record<MasteryLevel, LevelMeta> = {
  0: {
    label: 'Incomplete',
    badge: 'bg-[var(--bg-soft)] text-[var(--slate)]',
    dot: 'bg-[var(--slate-light)]',
    bar: 'bg-[var(--slate-light)]',
  },
  1: {
    label: 'Emerging',
    badge: 'bg-amber-100 text-amber-700',
    dot: 'bg-amber-400',
    bar: 'bg-amber-400',
  },
  2: {
    label: 'Developing',
    badge: 'bg-sky-100 text-sky-700',
    dot: 'bg-sky-400',
    bar: 'bg-sky-400',
  },
  3: {
    label: 'Proficient',
    badge: 'bg-[var(--emerald-tint)] text-[var(--emerald-dark)]',
    dot: 'bg-[var(--emerald)]',
    bar: 'bg-[var(--emerald)]',
  },
  4: {
    label: 'Advanced / Mastery',
    badge: 'bg-[var(--emerald)] text-white',
    dot: 'bg-[var(--emerald-dark)]',
    bar: 'bg-[var(--emerald-dark)]',
  },
}

const MILESTONE_BADGE: Record<MasteryMilestone, string> = {
  Introduced: 'bg-[var(--bg-soft)] text-[var(--slate)]',
  Practicing: 'bg-amber-100 text-amber-700',
  Mastered: 'bg-[var(--emerald-tint)] text-[var(--emerald-dark)]',
}

const LEVEL_ORDER: MasteryLevel[] = [0, 1, 2, 3, 4]

// Schools report mastery on different scales. The numeric 0–4 rubric is the source of truth; the
// Montessori and traditional views are read-only translations of the same level.
export type MasteryScale = '0-4' | 'montessori' | 'traditional'

const SCALE_OPTIONS: { value: MasteryScale; label: string }[] = [
  { value: '0-4', label: '0–4 proficiency' },
  { value: 'montessori', label: 'Montessori' },
  { value: 'traditional', label: 'Traditional (A–F)' },
]

// Traditional letter / percentage report, one per rubric level.
const TRADITIONAL: Record<MasteryLevel, { grade: string; percent: string }> = {
  0: { grade: 'F', percent: '50%' },
  1: { grade: 'D', percent: '65%' },
  2: { grade: 'C', percent: '75%' },
  3: { grade: 'B', percent: '85%' },
  4: { grade: 'A', percent: '95%' },
}

// Montessori developmental milestone a numeric level maps to, when no explicit milestone was logged.
function milestoneForLevel(level: MasteryLevel): MasteryMilestone {
  if (level >= 4) return 'Mastered'
  if (level >= 2) return 'Practicing'
  return 'Introduced'
}

// The badge text + tint for a level under the chosen scale. Color always follows the numeric level
// so the visual weight stays consistent as the labels change.
function scaleBadge(
  level: MasteryLevel,
  scale: MasteryScale,
  milestone?: MasteryMilestone,
): { text: string; className: string } {
  const meta = MASTERY_LEVELS[level]
  if (scale === 'montessori') {
    const m = milestone || milestoneForLevel(level)
    return { text: m, className: MILESTONE_BADGE[m] }
  }
  if (scale === 'traditional') {
    const t = TRADITIONAL[level]
    return { text: `${t.grade} · ${t.percent}`, className: meta.badge }
  }
  return { text: `${level} · ${meta.label}`, className: meta.badge }
}

// A self-contained preview so the view renders meaningfully before live records exist.
const SAMPLE_SKILLS: MasterySkill[] = [
  {
    name: 'Place value to 1,000',
    level: 4,
    milestone: 'Mastered',
    rationale:
      'Explained regrouping aloud and extended it to four-digit numbers without prompting.',
    trajectory: [
      { label: 'Initial', level: 2, date: '2026-09-18' },
      { label: 'Attempt 2', level: 3, date: '2026-10-09' },
      { label: 'Re-assessed', level: 4, date: '2026-11-06' },
    ],
    artifacts: [{ caption: 'Base-ten block build', kind: 'photo' }],
  },
  {
    name: 'Reading fluency',
    level: 3,
    milestone: 'Practicing',
    rationale: 'Reads grade-level passages smoothly; self-corrects most errors.',
    trajectory: [
      { label: 'Initial', level: 1, date: '2026-09-20' },
      { label: 'Attempt 2', level: 3, date: '2026-10-28' },
    ],
    artifacts: [{ caption: 'Recording screenshot', kind: 'screenshot' }],
  },
  {
    name: 'Written reflection',
    level: 2,
    milestone: 'Practicing',
    rationale: 'Organizes ideas with support; working on transitions between paragraphs.',
    trajectory: [{ label: 'Initial', level: 2, date: '2026-10-15' }],
  },
]

function formatDate(iso?: string): string {
  if (!iso) return ''
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso)
  if (Number.isNaN(d.getTime())) return ''
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(d)
}

function Meter({ level }: { level: MasteryLevel }) {
  const meta = MASTERY_LEVELS[level]
  return (
    <div className="flex items-center gap-1" aria-hidden="true">
      {LEVEL_ORDER.map((l) => (
        <span
          key={l}
          className={`h-1.5 w-6 rounded-full ${l <= level ? meta.bar : 'bg-[var(--line)]'}`}
        />
      ))}
    </div>
  )
}

// Date-stamped growth: Initial → Attempt 2 → re-assessment, each with its rubric level.
function Trajectory({ points }: { points: MasteryCheckpoint[] }) {
  return (
    <div className="mt-3 rounded-lg border border-[var(--line)] bg-white p-3">
      <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[var(--slate)]">
        <TrendingUp className="h-3.5 w-3.5 text-[var(--emerald)]" />
        Growth over time
      </p>
      <ol className="flex flex-wrap items-stretch gap-2">
        {points.map((p, i) => {
          const meta = MASTERY_LEVELS[p.level]
          return (
            <li key={i} className="flex items-center gap-2">
              <div className="rounded-lg bg-[var(--bg)] px-2.5 py-1.5 text-center">
                <div className="flex items-center gap-1.5">
                  <span className={`h-2 w-2 rounded-full ${meta.dot}`} />
                  <span className="text-xs font-semibold text-[var(--navy)]">
                    {p.label}
                  </span>
                </div>
                <p className="mt-0.5 text-[10px] text-[var(--slate)]">
                  {p.level} · {meta.label}
                  {p.date ? ` · ${formatDate(p.date)}` : ''}
                </p>
              </div>
              {i < points.length - 1 && (
                <span aria-hidden="true" className="text-[var(--slate-light)]">
                  →
                </span>
              )}
            </li>
          )
        })}
      </ol>
    </div>
  )
}

function ArtifactThumb({
  artifact,
  onOpen,
}: {
  artifact: MasteryArtifact
  onOpen: (a: MasteryArtifact) => void
}) {
  // When a URL fails (or a parent lacks file access) we fall back to a labeled tile.
  const [failed, setFailed] = useState(false)
  const showImg = Boolean(artifact.url) && !failed
  return (
    <button
      type="button"
      onClick={() => onOpen(artifact)}
      className="group relative flex h-20 w-24 shrink-0 flex-col items-center justify-center overflow-hidden rounded-lg border border-[var(--line)] bg-[var(--bg-soft)] text-[var(--slate)] transition-colors hover:border-[var(--emerald)]"
    >
      {showImg ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={artifact.url}
          alt={artifact.caption || 'Learner work evidence'}
          loading="lazy"
          className="h-full w-full object-cover"
          onError={() => setFailed(true)}
        />
      ) : (
        <>
          {artifact.kind === 'screenshot' ? (
            <ImageIcon className="h-5 w-5" />
          ) : (
            <Camera className="h-5 w-5" />
          )}
          <span className="mt-1 max-w-[88px] truncate px-1 text-[10px] font-medium">
            {artifact.caption || (artifact.kind === 'screenshot' ? 'Screenshot' : 'Photo')}
          </span>
        </>
      )}
      <span className="absolute right-1 top-1 rounded bg-slate-900/60 p-0.5 text-white opacity-0 transition-opacity group-hover:opacity-100">
        <Maximize2 className="h-3 w-3" />
      </span>
    </button>
  )
}

function ArtifactPreview({
  artifacts,
  onOpen,
}: {
  artifacts?: MasteryArtifact[]
  onOpen: (a: MasteryArtifact) => void
}) {
  if (!artifacts || artifacts.length === 0) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-dashed border-[var(--line)] bg-[var(--bg)] px-3 py-2.5 text-xs text-[var(--slate)]">
        <Camera className="h-4 w-4 shrink-0 text-[var(--slate-light)]" />
        No work photos or screenshots attached yet.
      </div>
    )
  }
  return (
    <div className="flex flex-wrap gap-2">
      {artifacts.map((a, i) => (
        <ArtifactThumb key={a.id || i} artifact={a} onOpen={onOpen} />
      ))}
    </div>
  )
}

export default function MasteryRubricView({
  skills = SAMPLE_SKILLS,
  studentName,
  title = 'Mastery progress',
  defaultScale = '0-4',
  showScaleToggle = true,
}: {
  skills?: MasterySkill[]
  studentName?: string
  title?: string
  /** The scale shown first. Defaults to the numeric 0–4 rubric. */
  defaultScale?: MasteryScale
  /** Set false to hide the interactive scale switcher (e.g. a fixed parent report). */
  showScaleToggle?: boolean
}) {
  const [lightbox, setLightbox] = useState<MasteryArtifact | null>(null)
  const [scale, setScale] = useState<MasteryScale>(defaultScale)

  const legendItems =
    scale === 'montessori'
      ? (['Introduced', 'Practicing', 'Mastered'] as MasteryMilestone[]).map((m) => ({
          key: m,
          dot: MASTERY_LEVELS[m === 'Mastered' ? 4 : m === 'Practicing' ? 2 : 0].dot,
          className: MILESTONE_BADGE[m],
          text: m,
        }))
      : LEVEL_ORDER.map((l) => {
          const badge = scaleBadge(l, scale)
          return { key: String(l), dot: MASTERY_LEVELS[l].dot, className: badge.className, text: badge.text }
        })

  return (
    <section className="space-y-4" aria-label="Mastery rubric">
      <header className="space-y-2">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-lg font-semibold text-[var(--navy)]">
              {title}
              {studentName ? ` · ${studentName}` : ''}
            </h2>
            <p className="text-sm text-[var(--slate)]">
              Each skill is scored on a 0–4 mastery rubric with a teacher rationale and work evidence.
            </p>
          </div>
          {showScaleToggle && (
            <div
              role="group"
              aria-label="Mastery scale"
              className="inline-flex shrink-0 rounded-lg border border-[var(--line)] bg-[var(--bg-soft)] p-0.5"
            >
              {SCALE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={scale === opt.value}
                  onClick={() => setScale(opt.value)}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                    scale === opt.value
                      ? 'bg-white text-[var(--navy)] shadow-sm'
                      : 'text-[var(--slate)] hover:text-[var(--navy)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </header>

      {/* Rubric legend */}
      <div className="flex flex-wrap gap-2 rounded-xl border border-[var(--line)] bg-white p-3">
        {legendItems.map((item) => (
          <span
            key={item.key}
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${item.className}`}
          >
            <span className={`h-2 w-2 rounded-full ${item.dot}`} />
            {item.text}
          </span>
        ))}
      </div>

      {/* Skill cards */}
      <div className="space-y-3">
        {skills.map((skill, i) => {
          const badge = scaleBadge(skill.level, scale, skill.milestone)
          return (
            <article
              key={skill.id || i}
              className="rounded-[13px] border border-[var(--line)] bg-white p-4 shadow-[var(--shadow-rest)]"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold text-[var(--navy)]">{skill.name}</h3>
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${badge.className}`}
                    >
                      {badge.text}
                    </span>
                    {scale !== 'montessori' && skill.milestone && (
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${MILESTONE_BADGE[skill.milestone]}`}
                      >
                        {skill.milestone}
                      </span>
                    )}
                  </div>
                  <Meter level={skill.level} />
                </div>
              </div>

              {skill.trajectory && skill.trajectory.length > 0 && (
                <Trajectory points={skill.trajectory} />
              )}

              {skill.rationale && (
                <div className="mt-3 flex gap-2 rounded-lg bg-[var(--bg)] p-3 text-sm text-[var(--navy)]">
                  <MessageSquareText className="mt-0.5 h-4 w-4 shrink-0 text-[var(--slate-light)]" />
                  <p>{skill.rationale}</p>
                </div>
              )}

              <div className="mt-3 space-y-1.5">
                <p className="text-xs font-medium text-[var(--slate)]">Work evidence</p>
                <ArtifactPreview artifacts={skill.artifacts} onOpen={setLightbox} />
              </div>
            </article>
          )
        })}
      </div>

      {/* Evidence lightbox */}
      {lightbox && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lightbox.caption || 'Work evidence'}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4 print:hidden"
          onClick={() => setLightbox(null)}
        >
          <div
            className="relative max-h-[85vh] w-full max-w-2xl overflow-hidden rounded-2xl bg-white"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightbox(null)}
              aria-label="Close preview"
              className="absolute right-3 top-3 z-10 rounded-md bg-slate-900/60 p-1.5 text-white hover:bg-slate-900/80"
            >
              <X className="h-5 w-5" />
            </button>
            {lightbox.url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={lightbox.url}
                alt={lightbox.caption || 'Learner work evidence'}
                className="max-h-[70vh] w-full bg-[var(--bg-soft)] object-contain"
              />
            ) : (
              <div className="flex h-56 items-center justify-center bg-[var(--bg-soft)] text-[var(--slate)]">
                {lightbox.kind === 'screenshot' ? (
                  <ImageIcon className="h-10 w-10" />
                ) : (
                  <Camera className="h-10 w-10" />
                )}
              </div>
            )}
            {lightbox.caption && (
              <p className="px-4 py-3 text-sm text-[var(--navy)]">{lightbox.caption}</p>
            )}
          </div>
        </div>
      )}
    </section>
  )
}
