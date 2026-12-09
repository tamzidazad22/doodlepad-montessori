'use client'

import { useMemo, useState, useEffect } from 'react'
import StudentSessions, { type StudentSessionsData } from '@/components/StudentSessions'
import StudentPortfolioShowcase from '@/components/students/StudentPortfolioShowcase'
import CommunityPinboard from '@/components/students/CommunityPinboard'
import { buildPortfolioItems } from '@/lib/student-portfolio'
import type { StudentInterfaceMode } from '@/lib/student-work-revisions'
import { formatGalleryCard, type CommunityGalleryCard } from '@/types/assignments'
import { Globe } from 'lucide-react'

function PeerShowcaseSection({ studentId }: { studentId?: string }) {
  const [assignments, setAssignments] = useState<Array<{ id: string; title: string; due_date: string | null }>>([])
  const [selectedAssignmentId, setSelectedAssignmentId] = useState<string | null>(null)
  const [cards, setCards] = useState<CommunityGalleryCard[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetch('/api/assignments')
      .then(async (res) => {
        if (!res.ok) return []
        const data = await res.json()
        return (data.assignments || []).filter((a: { allow_peer_showcase?: boolean }) => a.allow_peer_showcase)
      })
      .then((showcaseList: Array<{ id: string; title: string; due_date: string | null }>) => {
        setAssignments(showcaseList)
        if (showcaseList.length > 0) {
          setSelectedAssignmentId(showcaseList[0].id)
        } else {
          setLoading(false)
        }
      })
      .catch(() => setLoading(false))
  }, [])

  useEffect(() => {
    if (!selectedAssignmentId) return
    setLoading(true)
    setError(null)

    fetch(`/api/assignments/${selectedAssignmentId}/submissions?showcase=true`)
      .then(async (res) => {
        const data = await res.json()
        if (!res.ok) throw new Error(data.error || 'Failed to load submissions')
        const subs = data.submissions || []
        const formatted = subs.map(
          (s: {
            id: string
            student_id: string
            studentName?: string
            response?: string | null
            attachments?: unknown[] | null
            quiz_answers?: Record<string, unknown> | null
            submitted_at?: string | null
          }) => formatGalleryCard(s, s.studentName || 'Classmate'),
        )
        setCards(formatted)
      })
      .catch((err) => {
        setError(err.message || 'Could not load showcase cards.')
        setCards([])
      })
      .finally(() => setLoading(false))
  }, [selectedAssignmentId])

  if (assignments.length === 0 && !loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-slate-500 shadow-2xs">
        <Globe className="mx-auto h-8 w-8 text-slate-300" />
        <p className="mt-2 text-sm font-semibold text-slate-700">No Peer Showcase Projects Active</p>
        <p className="mt-1 text-xs text-slate-500">
          When your teacher assigns a community investigation with peer showcase enabled, classmates&apos; work will appear here.
        </p>
      </div>
    )
  }

  const currentAssignment = assignments.find((a) => a.id === selectedAssignmentId)

  return (
    <div className="space-y-6">
      {assignments.length > 1 && (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <label className="text-xs font-semibold text-slate-600">Select Project:</label>
          <select
            value={selectedAssignmentId || ''}
            onChange={(e) => setSelectedAssignmentId(e.target.value)}
            className="min-h-11 min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800"
          >
            {assignments.map((a) => (
              <option key={a.id} value={a.id}>
                {a.title}
              </option>
            ))}
          </select>
        </div>
      )}

      {loading ? (
        <div className="flex h-48 flex-col items-center justify-center gap-2 text-slate-400">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-slate-300 border-t-slate-800" />
          <span className="text-xs">Loading classmate projects...</span>
        </div>
      ) : error ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-center">
          <p className="text-sm font-semibold text-amber-900">{error}</p>
          <p className="mt-1 text-xs text-amber-700">
            Submit your work first or wait until the due date to explore peer submissions.
          </p>
        </div>
      ) : (
        <CommunityPinboard
          cards={cards}
          assignmentTitle={currentAssignment?.title}
          currentStudentId={studentId}
        />
      )}
    </div>
  )
}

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
  const [activeTab, setActiveTab] = useState<'assignments' | 'portfolio' | 'showcase'>('assignments')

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
      <nav
        aria-label="Student work sections"
        className="grid grid-cols-1 gap-2 sm:flex sm:gap-0 sm:border-b sm:border-[var(--line)]"
      >
        <button
          type="button"
          onClick={() => setActiveTab('assignments')}
          aria-pressed={activeTab === 'assignments'}
          className={`min-h-11 w-full rounded-lg border-2 px-4 py-2.5 text-left text-sm font-bold transition-colors sm:-mb-px sm:w-auto sm:rounded-none sm:border-x-0 sm:border-t-0 sm:px-5 sm:text-center ${
            activeTab === 'assignments'
              ? 'border-[var(--emerald)] text-[var(--emerald-dark)]'
              : 'border-transparent text-[var(--slate)] hover:text-[var(--navy)]'
          }`}
        >
          Weekly Assignments
        </button>
        {showPortfolio && (
          <button
            type="button"
            onClick={() => setActiveTab('portfolio')}
            aria-pressed={activeTab === 'portfolio'}
            className={`min-h-11 w-full rounded-lg border-2 px-4 py-2.5 text-left text-sm font-bold transition-colors sm:-mb-px sm:w-auto sm:rounded-none sm:border-x-0 sm:border-t-0 sm:px-5 sm:text-center ${
              activeTab === 'portfolio'
                ? 'border-[var(--emerald)] text-[var(--emerald-dark)]'
                : 'border-transparent text-[var(--slate)] hover:text-[var(--navy)]'
            }`}
          >
            Showcase Portfolio
          </button>
        )}
        <button
          type="button"
          onClick={() => setActiveTab('showcase')}
          aria-pressed={activeTab === 'showcase'}
          className={`min-h-11 w-full rounded-lg border-2 px-4 py-2.5 text-left text-sm font-bold transition-colors sm:-mb-px sm:w-auto sm:rounded-none sm:border-x-0 sm:border-t-0 sm:px-5 sm:text-center ${
            activeTab === 'showcase'
              ? 'border-[var(--emerald)] text-[var(--emerald-dark)]'
              : 'border-transparent text-[var(--slate)] hover:text-[var(--navy)]'
          }`}
        >
          Peer Showcase Gallery
        </button>
      </nav>

      {/* Active Tab View */}
      {activeTab === 'assignments' ? (
        <StudentSessions
          initial={initial}
          studentId={studentId}
          initialMode={initialMode}
        />
      ) : activeTab === 'portfolio' ? (
        <StudentPortfolioShowcase
          items={portfolioItems}
          studentName={studentName}
          isParentView={false}
        />
      ) : (
        <PeerShowcaseSection studentId={studentId} />
      )}
    </div>
  )
}
