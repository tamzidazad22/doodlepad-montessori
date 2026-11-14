'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, Printer } from 'lucide-react'
import { PortalPage, EmptyNote } from '@/components/portal/PortalPage'
import MasteryRubricView, { type MasterySkill } from '@/components/mastery/MasteryRubricView'
import StudentPortfolioShowcase from '@/components/students/StudentPortfolioShowcase'
import type { PortfolioItem } from '@/lib/student-portfolio'

type Child = {
  id: string
  first_name: string
  last_name: string
  grade_level: string | null
  className: string | null
  teachers: string[]
}

// Isolates the report for printing: on paper, only #mastery-print shows, so the dashboard
// sidebar, nav and in-portal copilot never bleed onto the conference handout.
const PRINT_CSS = `
@media print {
  body * { visibility: hidden !important; }
  #mastery-print, #mastery-print * { visibility: visible !important; }
  #mastery-print { position: absolute; left: 0; top: 0; width: 100%; padding: 0 8mm; }
  .mastery-print-only { display: block !important; }
  @page { margin: 14mm; }
}
`

export default function ParentMasteryClient({
  school,
  children,
  masteryByChild,
  portfolioByChild = {},
  initialView = 'mastery',
}: {
  school: { name: string; logoUrl: string | null }
  children: Child[]
  masteryByChild: Record<string, MasterySkill[]>
  portfolioByChild?: Record<string, PortfolioItem[]>
  initialView?: 'mastery' | 'portfolio'
}) {
  const [activeId, setActiveId] = useState(children[0]?.id ?? '')
  const [activeView, setActiveView] = useState<'mastery' | 'portfolio'>(initialView)
  const active = children.find((c) => c.id === activeId) ?? children[0]
  const skills = active ? masteryByChild[active.id] : undefined
  const portfolioItems = active ? portfolioByChild[active.id] || [] : []
  const printedOn = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })

  return (
    <PortalPage
      school={school}
      title="Mastery & growth"
      subtitle="Skill progress on a 0–4 rubric and showcase growth portfolio"
    >
      <style>{PRINT_CSS}</style>

      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link
          href="/parents"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--slate)] hover:text-[var(--navy)]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to home
        </Link>
        {active && (
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-[10px] bg-[var(--navy)] px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[var(--navy-hover)]"
          >
            <Printer className="h-4 w-4" />
            {activeView === 'portfolio' ? 'Print showcase portfolio' : 'Print mastery growth report'}
          </button>
        )}
      </div>

      {children.length === 0 ? (
        <EmptyNote>
          <b className="mb-1 block text-[var(--navy)]">No children yet</b>
          Mastery and growth appear here once your child is enrolled and their teacher records
          progress.
        </EmptyNote>
      ) : (
        <>
          {/* Child selector (one tab per child) */}
          {children.length > 1 && (
            <div className="mb-5 flex flex-wrap gap-2 print:hidden">
              {children.map((c) => {
                const on = c.id === active?.id
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setActiveId(c.id)}
                    className={`rounded-full px-4 py-1.5 text-sm font-semibold transition-colors ${
                      on
                        ? 'bg-[var(--navy)] text-white'
                        : 'border border-[var(--line)] bg-white text-[var(--navy)] hover:bg-[var(--bg-soft)]'
                    }`}
                  >
                    {c.first_name}
                  </button>
                )
              })}
            </div>
          )}

          {/* View Tab Switcher: Skill Mastery vs Showcase Portfolio */}
          <nav
            aria-label="Mastery and portfolio views"
            className="mb-6 flex border-b border-[var(--line)] print:hidden"
          >
            <button
              type="button"
              onClick={() => setActiveView('mastery')}
              aria-pressed={activeView === 'mastery'}
              className={`-mb-px border-b-2 px-5 py-2.5 text-sm font-bold transition-colors ${
                activeView === 'mastery'
                  ? 'border-[var(--emerald)] text-[var(--emerald-dark)]'
                  : 'border-transparent text-[var(--slate)] hover:text-[var(--navy)]'
              }`}
            >
              Skill Mastery (0–4)
            </button>
            <button
              type="button"
              onClick={() => setActiveView('portfolio')}
              aria-pressed={activeView === 'portfolio'}
              className={`-mb-px border-b-2 px-5 py-2.5 text-sm font-bold transition-colors ${
                activeView === 'portfolio'
                  ? 'border-[var(--emerald)] text-[var(--emerald-dark)]'
                  : 'border-transparent text-[var(--slate)] hover:text-[var(--navy)]'
              }`}
            >
              Showcase Portfolio
            </button>
          </nav>

          <div id="mastery-print">
            {/* Print-only header for the conference handout */}
            <div className="mastery-print-only mb-4 hidden border-b border-[var(--line)] pb-3">
              <h1 className="text-xl font-bold text-[var(--navy)]">
                {activeView === 'portfolio' ? 'Student Showcase Portfolio' : 'Mastery & growth report'}
              </h1>
              <p className="text-sm text-[var(--slate)]">
                {school.name ? `${school.name} · ` : ''}
                {active ? `${active.first_name} ${active.last_name}` : ''}
                {active?.grade_level ? ` · ${active.grade_level}` : ''} · {printedOn}
              </p>
            </div>

            {active && (
              <p className="mb-4 text-sm text-[var(--slate)] print:hidden">
                {[active.grade_level, active.className, active.teachers.join(', ')]
                  .filter(Boolean)
                  .join(' · ') || 'Learner'}
              </p>
            )}

            {activeView === 'mastery' ? (
              active && skills && skills.length > 0 ? (
                <MasteryRubricView
                  skills={skills}
                  studentName={`${active.first_name} ${active.last_name}`}
                  title="Skill mastery"
                />
              ) : (
                <div className="rounded-[13px] border border-dashed border-[var(--line)] bg-white p-8 text-center">
                  <p className="font-semibold text-[var(--navy)]">No skills recorded yet</p>
                  <p className="mx-auto mt-1 max-w-md text-sm text-[var(--slate)]">
                    As {active?.first_name || 'your child'}’s teacher observes learning goals, each
                    skill will appear here with its 0–4 rubric level, growth over time, and work
                    evidence.
                  </p>
                </div>
              )
            ) : (
              <StudentPortfolioShowcase
                items={portfolioItems}
                studentName={active ? `${active.first_name} ${active.last_name}` : undefined}
                isParentView={true}
              />
            )}
          </div>
        </>
      )}
    </PortalPage>
  )
}
