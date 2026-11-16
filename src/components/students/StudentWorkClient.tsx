'use client'

import { useMemo, useState } from 'react'
import StudentSessions, { type StudentSessionsData } from '@/components/StudentSessions'
import StudentPortfolioShowcase from '@/components/students/StudentPortfolioShowcase'
import { buildPortfolioItems } from '@/lib/student-portfolio'
import type { StudentInterfaceMode } from '@/lib/student-work-revisions'

export default function StudentWorkClient({
  initial,
  studentId,
  initialMode = 'standard',
  studentName,
  showPortfolio = true,
}: {
  initial: StudentSessionsData
  studentId?: string
  initialMode?: StudentInterfaceMode
  studentName?: string
  showPortfolio?: boolean
}) {
  const [activeTab, setActiveTab] = useState<'assignments' | 'portfolio'>('assignments')

  const portfolioItems = useMemo(() => {
    if (!showPortfolio) return []
    return buildPortfolioItems({
      sessions: initial.sessions,
      records: initial.records,
      work: initial.work,
    })
  }, [initial, showPortfolio])

  return (
    <div className="space-y-6">
      {showPortfolio && (
        <nav
          aria-label="Student work sections"
          className="flex border-b border-[var(--line)]"
        >
          <button
            type="button"
            onClick={() => setActiveTab('assignments')}
            aria-pressed={activeTab === 'assignments'}
            className={`-mb-px border-b-2 px-5 py-2.5 text-sm font-bold transition-colors ${
              activeTab === 'assignments'
                ? 'border-[var(--emerald)] text-[var(--emerald-dark)]'
                : 'border-transparent text-[var(--slate)] hover:text-[var(--navy)]'
            }`}
          >
            Weekly Assignments
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('portfolio')}
            aria-pressed={activeTab === 'portfolio'}
            className={`-mb-px border-b-2 px-5 py-2.5 text-sm font-bold transition-colors ${
              activeTab === 'portfolio'
                ? 'border-[var(--emerald)] text-[var(--emerald-dark)]'
                : 'border-transparent text-[var(--slate)] hover:text-[var(--navy)]'
            }`}
          >
            Showcase Portfolio
          </button>
        </nav>
      )}

      {/* Active Tab View */}
      {!showPortfolio || activeTab === 'assignments' ? (
        <StudentSessions
          initial={initial}
          studentId={studentId}
          initialMode={initialMode}
        />
      ) : (
        <StudentPortfolioShowcase
          items={portfolioItems}
          studentName={studentName}
          isParentView={false}
        />
      )}
    </div>
  )
}
