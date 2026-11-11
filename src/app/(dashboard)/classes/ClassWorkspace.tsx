'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Users,
  GraduationCap,
  BookOpen,
  Settings,
  UserPlus,
  ArrowLeft,
  Trash2,
  ExternalLink,
  ChevronDown,
  ChevronRight,
  ShieldCheck,
  Calendar,
  AlertCircle,
  Save,
  FileText,
  Plus,
} from 'lucide-react'
import type { ClassDraft, ClassPerson, ClassUnitActivity } from '@/lib/classes'
import type { CurriculumPlan, Subject } from '@/lib/curriculum'
import AddPeopleDialog from './AddPeopleDialog'
import ManageSubjectsDialog from './ManageSubjectsDialog'

interface ClassWorkspaceProps {
  editor: {
    id?: string
    version?: number
    draft: ClassDraft
  }
  saving: boolean
  dirty: boolean
  error: string
  notice: string
  students: ClassPerson[]
  teachers: ClassPerson[]
  plans: CurriculumPlan[]
  subjects: Subject[]
  activities?: ClassUnitActivity[]
  onUpdate: (patch: Partial<ClassDraft>) => void
  onSave: (e: React.FormEvent) => void
  onClose: () => void
}

type TabKey = 'people' | 'modules' | 'settings'

export default function ClassWorkspace({
  editor,
  saving,
  dirty,
  error,
  notice,
  students,
  teachers,
  plans,
  subjects,
  activities = [],
  onUpdate,
  onSave,
  onClose,
}: ClassWorkspaceProps) {
  const [activeTab, setActiveTab] = useState<TabKey>('people')
  const [peopleSearch, setPeopleSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState<'all' | 'teachers' | 'students'>('all')
  const [addPeopleOpen, setAddPeopleOpen] = useState(false)
  const [manageSubjectsOpen, setManageSubjectsOpen] = useState(false)
  const [expandedPlans, setExpandedPlans] = useState<Set<string>>(new Set())

  const d = editor.draft
  const isNew = !editor.id

  // Enrolled participants
  const enrolledTeachers = d.guide_ids
    .map((id) => teachers.find((t) => t.id === id))
    .filter(Boolean) as ClassPerson[]

  const enrolledStudents = d.student_ids
    .map((id) => students.find((s) => s.id === id))
    .filter(Boolean) as ClassPerson[]

  // Filtered roster for Canvas People tab
  const filteredRoster = [
    ...(roleFilter === 'students' ? [] : enrolledTeachers.map((t, index) => ({
      ...t,
      roleType: 'teacher' as const,
      roleLabel: index === 0 ? 'Teacher (Lead)' : 'Teacher (Guide)',
    }))),
    ...(roleFilter === 'teachers' ? [] : enrolledStudents.map((s) => ({
      ...s,
      roleType: 'student' as const,
      roleLabel: 'Student',
    }))),
  ].filter((p) => p.name.toLowerCase().includes(peopleSearch.toLowerCase()))

  // Add people handlers
  const handleAddStudents = (newIds: string[]) => {
    const updated = [...new Set([...d.student_ids, ...newIds])]
    onUpdate({ student_ids: updated })
  }

  const handleAddTeachers = (newIds: string[]) => {
    const updated = [...new Set([...d.guide_ids, ...newIds])]
    onUpdate({ guide_ids: updated })
  }

  const handleRemovePerson = (id: string, role: 'teacher' | 'student') => {
    if (role === 'teacher') {
      onUpdate({ guide_ids: d.guide_ids.filter((gId) => gId !== id) })
    } else {
      onUpdate({
        student_ids: d.student_ids.filter((sId) => sId !== id),
        assignments: d.assignments.map((a) => ({
          ...a,
          overrides: a.overrides.filter((o) => o.student_id !== id),
        })),
      })
    }
  }

  // Curriculum handlers
  const assignedPlanIds = d.assignments.map((a) => a.plan_id)

  const handleTogglePlan = (planId: string) => {
    const exists = assignedPlanIds.includes(planId)
    if (exists) {
      onUpdate({
        assignments: d.assignments.filter((a) => a.plan_id !== planId),
      })
    } else {
      onUpdate({
        assignments: [
          ...d.assignments,
          { plan_id: planId, approach: 'together', overrides: [] },
        ],
      })
    }
  }

  const toggleExpandPlan = (planId: string) => {
    setExpandedPlans((prev) => {
      const next = new Set(prev)
      if (next.has(planId)) next.delete(planId)
      else next.add(planId)
      return next
    })
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 md:p-8">
      {/* Top Breadcrumb & Action Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--line)] pb-5">
        <div className="flex items-center gap-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClose}
            className="flex items-center gap-1.5 text-slate-600 hover:text-[var(--navy)]"
          >
            <ArrowLeft className="h-4 w-4" />
            All classes
          </Button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold text-[var(--navy)]">
                {d.name.trim() || (isNew ? 'Untitled Class' : 'Class')}
              </h1>
              {d.grade_notes && (
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                  {d.grade_notes}
                </span>
              )}
              {d.archived && (
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                  Archived
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              {enrolledStudents.length} student(s) · {enrolledTeachers.length} teacher(s) ·{' '}
              {assignedPlanIds.length} subject(s)
            </p>
          </div>
        </div>

        {/* Save Bar */}
        <div className="flex items-center gap-3">
          {dirty && (
            <span className="text-xs font-medium text-amber-600 flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-amber-500 animate-pulse" />
              Unsaved changes
            </span>
          )}
          <Button
            type="button"
            onClick={onSave}
            disabled={saving || (!dirty && !isNew)}
            className="flex items-center gap-2 bg-[var(--navy)] text-white hover:bg-[var(--navy-hover)] disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Saving…' : isNew ? 'Create class' : 'Save changes'}
          </Button>
        </div>
      </div>

      {/* Alerts */}
      {error && (
        <div role="alert" className="flex items-center gap-2 rounded-lg bg-red-50 p-3.5 text-sm text-red-700 border border-red-200">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div role="status" className="flex items-center gap-2 rounded-lg bg-emerald-50 p-3.5 text-sm text-emerald-800 border border-emerald-200">
          <ShieldCheck className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Canvas-Style Tab Navigation */}
      <nav aria-label="Class sections" className="flex border-b border-[var(--line)]">
        <button
          type="button"
          onClick={() => setActiveTab('people')}
          className={`flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition-all ${
            activeTab === 'people'
              ? 'border-[var(--navy)] text-[var(--navy)]'
              : 'border-transparent text-slate-500 hover:text-[var(--navy)]'
          }`}
        >
          <Users className="h-4 w-4" />
          People (Roster)
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
            {enrolledStudents.length + enrolledTeachers.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('modules')}
          className={`flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition-all ${
            activeTab === 'modules'
              ? 'border-[var(--navy)] text-[var(--navy)]'
              : 'border-transparent text-slate-500 hover:text-[var(--navy)]'
          }`}
        >
          <BookOpen className="h-4 w-4" />
          Curriculum & Modules
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
            {assignedPlanIds.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('settings')}
          className={`flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition-all ${
            activeTab === 'settings'
              ? 'border-[var(--navy)] text-[var(--navy)]'
              : 'border-transparent text-slate-500 hover:text-[var(--navy)]'
          }`}
        >
          <Settings className="h-4 w-4" />
          Settings & Cohort
        </button>
      </nav>

      {/* TAB 1: PEOPLE / ROSTER (Canvas Classic) */}
      {activeTab === 'people' && (
        <div className="space-y-4">
          {/* Action Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <Input
                placeholder="Filter roster by name..."
                value={peopleSearch}
                onChange={(e) => setPeopleSearch(e.target.value)}
                className="w-64"
              />
              <div className="flex rounded-lg border border-[var(--line)] bg-[var(--bg-soft)] p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setRoleFilter('all')}
                  className={`rounded-md px-2.5 py-1.5 font-medium transition-all ${
                    roleFilter === 'all'
                      ? 'bg-white text-[var(--navy)] shadow-sm'
                      : 'text-slate-500 hover:text-[var(--navy)]'
                  }`}
                >
                  All ({enrolledTeachers.length + enrolledStudents.length})
                </button>
                <button
                  type="button"
                  onClick={() => setRoleFilter('teachers')}
                  className={`rounded-md px-2.5 py-1.5 font-medium transition-all ${
                    roleFilter === 'teachers'
                      ? 'bg-white text-[var(--navy)] shadow-sm'
                      : 'text-slate-500 hover:text-[var(--navy)]'
                  }`}
                >
                  Teachers ({enrolledTeachers.length})
                </button>
                <button
                  type="button"
                  onClick={() => setRoleFilter('students')}
                  className={`rounded-md px-2.5 py-1.5 font-medium transition-all ${
                    roleFilter === 'students'
                      ? 'bg-white text-[var(--navy)] shadow-sm'
                      : 'text-slate-500 hover:text-[var(--navy)]'
                  }`}
                >
                  Students ({enrolledStudents.length})
                </button>
              </div>
            </div>

            <Button
              type="button"
              onClick={() => setAddPeopleOpen(true)}
              className="flex items-center gap-2 bg-[var(--navy)] text-white hover:bg-[var(--navy-hover)]"
            >
              <UserPlus className="h-4 w-4" />
              + Add People
            </Button>
          </div>

          {/* Roster Table */}
          <div className="overflow-hidden rounded-[13px] border border-[var(--line)] bg-white shadow-sm">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[var(--line)] bg-[var(--bg-soft)] text-xs font-semibold text-slate-500">
                <tr>
                  <th scope="col" className="px-5 py-3">Name</th>
                  <th scope="col" className="px-5 py-3">Role</th>
                  <th scope="col" className="px-5 py-3">Section / Cohort</th>
                  <th scope="col" className="px-5 py-3">Status</th>
                  <th scope="col" className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {filteredRoster.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-12 text-center text-slate-400">
                      {peopleSearch
                        ? `No roster members match "${peopleSearch}".`
                        : 'No people assigned to this class yet. Click "+ Add People" to get started.'}
                    </td>
                  </tr>
                ) : (
                  filteredRoster.map((person) => {
                    const initials = person.name
                      .split(' ')
                      .map((n) => n[0])
                      .slice(0, 2)
                      .join('')
                      .toUpperCase()

                    return (
                      <tr key={person.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-3">
                            <div
                              className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-semibold ${
                                person.roleType === 'teacher'
                                  ? 'bg-blue-100 text-blue-800'
                                  : 'bg-violet-100 text-violet-800'
                              }`}
                            >
                              {initials}
                            </div>
                            <div>
                              <p className="font-semibold text-[var(--navy)]">
                                {person.name}
                              </p>
                              <p className="text-xs text-slate-400">
                                {person.roleType === 'teacher'
                                  ? person.email || 'Teacher'
                                  : person.gradeLevel
                                    ? `Grade ${person.gradeLevel}`
                                    : 'Student'}
                              </p>
                            </div>
                          </div>
                        </td>

                        <td className="px-5 py-3.5">
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                              person.roleType === 'teacher'
                                ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                : 'bg-purple-50 text-purple-700 border border-purple-200'
                            }`}
                          >
                            {person.roleLabel}
                          </span>
                        </td>

                        <td className="px-5 py-3.5 text-slate-600 text-xs">
                          {d.name.trim() || 'Class'}
                          {d.grade_notes && ` (${d.grade_notes})`}
                        </td>

                        <td className="px-5 py-3.5">
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                            Active
                          </span>
                        </td>

                        <td className="px-5 py-3.5 text-right">
                          <div className="flex items-center justify-end gap-2">
                            {person.roleType === 'student' && (
                              <Link
                                href={`/teacher-learners/${person.id}`}
                                className="rounded p-1 text-slate-400 hover:text-[var(--navy)]"
                                title="View learner profile"
                              >
                                <ExternalLink className="h-4 w-4" />
                              </Link>
                            )}
                            <button
                              type="button"
                              onClick={() => handleRemovePerson(person.id, person.roleType)}
                              className="rounded p-1 text-slate-400 hover:text-red-600 transition-colors"
                              title="Remove from class"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: CURRICULUM & MODULES (Canvas Modules) */}
      {activeTab === 'modules' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-[var(--navy)]">
                Assigned Curriculum Modules
              </h2>
              <p className="text-xs text-slate-500">
                Subjects and unit learning blocks attached to this class.
              </p>
            </div>
            <Button
              type="button"
              onClick={() => setManageSubjectsOpen(true)}
              variant="outline"
              className="flex items-center gap-2 border-[var(--line)]"
            >
              <BookOpen className="h-4 w-4 text-emerald-600" />
              Manage Subjects
            </Button>
          </div>

          {assignedPlanIds.length === 0 ? (
            <div className="rounded-[13px] border border-dashed border-slate-300 p-12 text-center">
              <BookOpen className="mx-auto h-8 w-8 text-slate-400" />
              <h3 className="mt-2 text-sm font-semibold text-[var(--navy)]">
                No subjects assigned yet
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Attach subjects and curriculum plans to make them accessible to this class's teachers.
              </p>
              <Button
                type="button"
                onClick={() => setManageSubjectsOpen(true)}
                className="mt-4 bg-[var(--navy)] text-white hover:bg-[var(--navy-hover)]"
                size="sm"
              >
                + Assign Subjects
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              {assignedPlanIds.map((planId) => {
                const plan = plans.find((p) => p.id === planId)
                if (!plan) return null
                const subjectName =
                  subjects.find((s) => s.id === plan.subject_id)?.name || plan.title
                const isExpanded = expandedPlans.has(planId)
                const unitCount = plan.units?.length || 0

                return (
                  <div
                    key={planId}
                    className="overflow-hidden rounded-[13px] border border-[var(--line)] bg-white shadow-sm transition-all"
                  >
                    {/* Module Header */}
                    <div
                      onClick={() => toggleExpandPlan(planId)}
                      className="flex cursor-pointer items-center justify-between p-4 hover:bg-slate-50/70"
                    >
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          className="text-slate-400 hover:text-[var(--navy)]"
                          aria-label={isExpanded ? 'Collapse' : 'Expand'}
                        >
                          {isExpanded ? (
                            <ChevronDown className="h-5 w-5" />
                          ) : (
                            <ChevronRight className="h-5 w-5" />
                          )}
                        </button>
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="font-semibold text-[var(--navy)]">{subjectName}</h3>
                            {plan.title !== subjectName && (
                              <span className="text-xs text-slate-500">({plan.title})</span>
                            )}
                          </div>
                          <p className="text-xs text-slate-400">
                            {unitCount} unit(s)
                            {plan.source_name && ` · ${plan.source_name}`}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                          Assigned
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            handleTogglePlan(planId)
                          }}
                          className="rounded p-1 text-slate-400 hover:text-red-600"
                          title="Remove from class"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    {/* Collapsible Units List (Canvas module outline) */}
                    {isExpanded && (
                      <div className="border-t border-[var(--line)] bg-[var(--bg-soft)] p-4 space-y-3">
                        {unitCount === 0 ? (
                          <p className="text-xs text-slate-400 italic">
                            No learning units defined in this outline.
                          </p>
                        ) : (
                          plan.units.map((unit, uIdx) => {
                            const unitActivities = activities.filter(
                              (act) => act.plan_id === planId && act.unit_index === uIdx,
                            )

                            return (
                              <div
                                key={uIdx}
                                className="space-y-2 rounded-lg border border-[var(--line)] bg-white p-3.5 text-xs shadow-xs"
                              >
                                <div className="flex items-start gap-3">
                                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-slate-100 font-semibold text-slate-600">
                                    {uIdx + 1}
                                  </span>
                                  <div className="flex-1 space-y-1">
                                    <div className="flex items-center justify-between gap-2">
                                      <p className="font-semibold text-[var(--navy)]">{unit.title}</p>
                                      {unitActivities.length > 0 && (
                                        <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700 border border-blue-200">
                                          {unitActivities.length}{' '}
                                          {unitActivities.length === 1 ? 'activity' : 'activities'}
                                        </span>
                                      )}
                                    </div>
                                    {unit.goals && (
                                      <p className="text-slate-500">{unit.goals}</p>
                                    )}
                                  </div>
                                </div>

                                {/* Canvas Module Activities list */}
                                {unitActivities.length > 0 && (
                                  <div className="ml-8 space-y-1.5 border-t border-slate-100 pt-2.5">
                                    <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                                      Unit Activities
                                    </span>
                                    <div className="space-y-1.5">
                                      {unitActivities.map((act) => (
                                        <div
                                          key={act.id}
                                          className="flex items-center justify-between rounded-md border border-[var(--line)] bg-slate-50/70 px-3 py-1.5 text-xs hover:bg-slate-100/70 transition-colors"
                                        >
                                          <div className="flex items-center gap-2">
                                            <FileText className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                                            <span className="font-medium text-[var(--navy)]">
                                              {act.title}
                                            </span>
                                          </div>
                                          <Link
                                            href="/activities"
                                            className="text-[11px] font-semibold text-emerald-700 hover:text-emerald-800 hover:underline flex items-center gap-1"
                                          >
                                            View in Activities &rarr;
                                          </Link>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )}

                                <div className="ml-8 pt-1">
                                  <Link
                                    href="/activities"
                                    className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-[var(--navy)] transition-colors"
                                  >
                                    <Plus className="h-3 w-3" />
                                    Create activity for this unit
                                  </Link>
                                </div>
                              </div>
                            )
                          })
                        )}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: SETTINGS & COHORT (Canvas Settings) */}
      {activeTab === 'settings' && (
        <div className="rounded-[13px] border border-[var(--line)] bg-white p-6 space-y-6">
          <div>
            <h2 className="text-base font-semibold text-[var(--navy)]">Class & Cohort Settings</h2>
            <p className="text-xs text-slate-500">
              Configure class naming, age bracket, and active status.
            </p>
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[var(--navy)]">Class Name *</span>
              <Input
                value={d.name}
                maxLength={100}
                required
                placeholder="e.g. Casa 1 or Lower Elementary"
                onChange={(e) => onUpdate({ name: e.target.value })}
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[var(--navy)]">
                Cohort / Age Bracket (optional)
              </span>
              <Input
                value={d.grade_notes}
                maxLength={300}
                placeholder="e.g. Ages 3–6, Grades 1–3, or Morning Session"
                onChange={(e) => onUpdate({ grade_notes: e.target.value })}
              />
            </label>
          </div>

          <div className="space-y-3 pt-2 border-t border-[var(--line)]">
            <span className="block text-xs font-semibold text-[var(--navy)]">
              Cohort Composition
            </span>
            <div className="flex gap-4">
              <label className="flex items-center gap-2 cursor-pointer text-sm">
                <input
                  type="radio"
                  name="cohort-composition"
                  checked={d.grouping === 'same_age'}
                  onChange={() => onUpdate({ grouping: 'same_age' })}
                  className="accent-[var(--navy)]"
                />
                Same-age cohort
              </label>
              <label className="flex items-center gap-2 cursor-pointer text-sm">
                <input
                  type="radio"
                  name="cohort-composition"
                  checked={d.grouping === 'mixed_age'}
                  onChange={() => onUpdate({ grouping: 'mixed_age' })}
                  className="accent-[var(--navy)]"
                />
                Mixed-age cohort
              </label>
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-[var(--line)]">
            <label className="flex items-center gap-2 cursor-pointer text-sm font-medium text-[var(--navy)]">
              <input
                type="checkbox"
                checked={d.archived}
                onChange={(e) => onUpdate({ archived: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300 accent-[var(--navy)]"
              />
              Archive this class
            </label>
            <p className="text-xs text-slate-500">
              Archiving hides this class from active schedules and rosters, but retains all student records, curriculum history, and attendance.
            </p>
          </div>
        </div>
      )}

      {/* Dialogs */}
      <AddPeopleDialog
        open={addPeopleOpen}
        onOpenChange={setAddPeopleOpen}
        currentStudentIds={d.student_ids}
        currentGuideIds={d.guide_ids}
        allStudents={students}
        allTeachers={teachers}
        onAddStudents={handleAddStudents}
        onAddTeachers={handleAddTeachers}
      />

      <ManageSubjectsDialog
        open={manageSubjectsOpen}
        onOpenChange={setManageSubjectsOpen}
        assignedPlanIds={assignedPlanIds}
        plans={plans}
        subjects={subjects}
        onTogglePlan={handleTogglePlan}
      />
    </div>
  )
}
