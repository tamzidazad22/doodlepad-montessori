'use client'

import { useState } from 'react'
import { Camera, ImageIcon, Maximize2, MessageSquareText, X } from 'lucide-react'

// Mastery is scored on a 0–4 rubric. The scale and its copy are the source of truth for
// the whole view, so badges, meters and the legend all read from one place.
export type MasteryLevel = 0 | 1 | 2 | 3 | 4

export type MasteryArtifact = {
  id?: string
  url?: string
  caption?: string
  kind?: 'photo' | 'screenshot' | string
}

export type MasterySkill = {
  id?: string
  name: string
  level: MasteryLevel
  // Teacher's note explaining why this level was chosen.
  rationale?: string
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

const LEVEL_ORDER: MasteryLevel[] = [0, 1, 2, 3, 4]

// A self-contained preview so the view renders meaningfully before live records exist.
const SAMPLE_SKILLS: MasterySkill[] = [
  {
    name: 'Place value to 1,000',
    level: 4,
    rationale:
      'Explained regrouping aloud and extended it to four-digit numbers without prompting.',
    artifacts: [{ caption: 'Base-ten block build', kind: 'photo' }],
  },
  {
    name: 'Reading fluency',
    level: 3,
    rationale: 'Reads grade-level passages smoothly; self-corrects most errors.',
    artifacts: [{ caption: 'Recording screenshot', kind: 'screenshot' }],
  },
  {
    name: 'Written reflection',
    level: 2,
    rationale: 'Organizes ideas with support; working on transitions between paragraphs.',
  },
]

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
        <button
          key={a.id || i}
          type="button"
          onClick={() => onOpen(a)}
          className="group relative flex h-20 w-24 shrink-0 flex-col items-center justify-center overflow-hidden rounded-lg border border-[var(--line)] bg-[var(--bg-soft)] text-[var(--slate)] transition-colors hover:border-[var(--emerald)]"
        >
          {a.url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={a.url}
              alt={a.caption || 'Learner work evidence'}
              className="h-full w-full object-cover"
            />
          ) : (
            <>
              {a.kind === 'screenshot' ? (
                <ImageIcon className="h-5 w-5" />
              ) : (
                <Camera className="h-5 w-5" />
              )}
              <span className="mt-1 max-w-[88px] truncate px-1 text-[10px] font-medium">
                {a.caption || (a.kind === 'screenshot' ? 'Screenshot' : 'Photo')}
              </span>
            </>
          )}
          <span className="absolute right-1 top-1 rounded bg-slate-900/60 p-0.5 text-white opacity-0 transition-opacity group-hover:opacity-100">
            <Maximize2 className="h-3 w-3" />
          </span>
        </button>
      ))}
    </div>
  )
}

export default function MasteryRubricView({
  skills = SAMPLE_SKILLS,
  studentName,
  title = 'Mastery progress',
}: {
  skills?: MasterySkill[]
  studentName?: string
  title?: string
}) {
  const [lightbox, setLightbox] = useState<MasteryArtifact | null>(null)

  return (
    <section className="space-y-4" aria-label="Mastery rubric">
      <header className="space-y-1">
        <h2 className="text-lg font-semibold text-[var(--navy)]">
          {title}
          {studentName ? ` · ${studentName}` : ''}
        </h2>
        <p className="text-sm text-[var(--slate)]">
          Each skill is scored on a 0–4 mastery rubric with a teacher rationale and work evidence.
        </p>
      </header>

      {/* Rubric legend */}
      <div className="flex flex-wrap gap-2 rounded-xl border border-[var(--line)] bg-white p-3">
        {LEVEL_ORDER.map((l) => {
          const meta = MASTERY_LEVELS[l]
          return (
            <span
              key={l}
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${meta.badge}`}
            >
              <span className={`h-2 w-2 rounded-full ${meta.dot}`} />
              {l} · {meta.label}
            </span>
          )
        })}
      </div>

      {/* Skill cards */}
      <div className="space-y-3">
        {skills.map((skill, i) => {
          const meta = MASTERY_LEVELS[skill.level]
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
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${meta.badge}`}
                    >
                      {skill.level} · {meta.label}
                    </span>
                  </div>
                  <Meter level={skill.level} />
                </div>
              </div>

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
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4"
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
                className="max-h-[70vh] w-full object-contain bg-[var(--bg-soft)]"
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
