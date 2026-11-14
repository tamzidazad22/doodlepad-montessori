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
import {
  parseGradeAndSection,
  formatClassSectionName,
  currentPersonIds,
  STANDARD_COHORT_GROUPS,
  ALL_COHORT_PRESETS,
  type ClassDraft,
  type ClassPerson,
  type ClassUnitActivity,
  type SchoolClass,
} from '@/lib/classes'
import {
  classifyCohortType,
  formatCohortBadge,
  getStudentCohorts,
  stripCohortTag,
  injectCohortTag,
  type CohortType,
} from '@/lib/dual-rostering'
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
  availableGrades?: string[]
  allClasses?: SchoolClass[]
  onSwitchClass?: (classId: string) => void
  onAddSiblingSection?: (gradeName: string) => void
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
  availableGrades = [],
  allClasses = [],
  onSwitchClass,
  onAddSiblingSection,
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

  const { grade, section } = parseGradeAndSection(d)

  const presetLabels = new Set(ALL_COHORT_PRESETS.map((p) => p.label.toLowerCase()))
  const customSchoolGrades = availableGrades.filter(
    (g) => g.trim() && !presetLabels.has(g.toLowerCase()),
  )
  const currentGrade = d.grade_notes || ''
  const matchingPreset = ALL_COHORT_PRESETS.find(
    (p) => p.label.toLowerCase() === currentGrade.toLowerCase(),
  )
  const matchingSchoolGrade = customSchoolGrades.find(
    (g) => g.toLowerCase() === currentGrade.toLowerCase(),
  )
  const [isCustomGrade, setIsCustomGrade] = useState(false)

  const selectGradeValue = isCustomGrade
    ? '__custom__'
    : matchingPreset
      ? matchingPreset.label
      : matchingSchoolGrade || (currentGrade ? '__custom__' : '')

  // Find other sections belonging to the same grade
  const siblingSections = allClasses.filter(
    (c) =>
      c.id !== editor.id &&
      !c.archived &&
      parseGradeAndSection(c).grade.toLowerCase() === grade.toLowerCase() &&
      grade.toLowerCase() !== 'general',
  )

  // Enrolled participants
  const enrolledTeachers = d.guide_ids
    .map((id) => teachers.find((t) => t.id === id))
    .filter(Boolean) as ClassPerson[]

  const enrolledStudents = d.student_ids
    .map((id) => students.find((s) => s.id === id))
    .filter(Boolean) as ClassPerson[]

  // Filtered roster for Canvas People tab
  const filteredRoster = [
    ...(roleFilter === 'students'
      ? []
      : enrolledTeachers.map((t, index) => ({
          ...t,
          roleType: 'teacher' as const,
          roleLabel: index === 0 ? 'Teacher (Lead)' : 'Teacher (Guide)',
        }))),
    ...(roleFilter === 'teachers'
      ? []
      : enrolledStudents.map((s) => ({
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
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onClose}
              className="flex items-center gap-1.5 text-slate-600 hover:text-[var(--navy)]"
            >
              <ArrowLeft className="h-4 w-4" />
              All grades & sections
            </Button>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold text-[var(--navy)]">
                {section || d.name.trim() || (isNew ? 'Untitled Section' : 'Section')}
              </h1>
              {grade && grade.toLowerCase() !== 'general' && (
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                  {grade}
                </span>
              )}
              {d.archived && (
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                  Archived
                </span>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span>
              {enrolledStudents.length} student(s) · {enrolledTeachers.length} teacher(s) ·{' '}
              {assignedPlanIds.length} subject(s)
            </span>
            {grade && grade.toLowerCase() !== 'general' && (
              <>
                <span className="text-slate-300">|</span>
                <span className="font-medium text-slate-600">
                  Grade: <strong className="text-[var(--navy)]">{grade}</strong>
                </span>
              </>
            )}
          </div>

          {/* Sibling Sections Quick-Switcher */}
          {grade && grade.toLowerCase() !== 'general' && (siblingSections.length > 0 || onAddSiblingSection) && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-[11px] font-medium text-slate-500">Sections in {grade}:</span>
              <span className="rounded bg-[var(--navy)] text-white px-2 py-0.5 text-[11px] font-semibold">
                {section || 'Current'}
              </span>
              {siblingSections.map((sib) => {
                const sibInfo = parseGradeAndSection(sib)
                return (
                  <button
                    key={sib.id}
                    type="button"
                    onClick={() => {
                      if (dirty && !window.confirm('Discard unsaved class changes?')) return
                      onSwitchClass?.(sib.id)
                    }}
                    className="rounded border border-[var(--line)] bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:bg-slate-100 hover:text-[var(--navy)] transition-colors"
                  >
                    {sibInfo.section}
                  </button>
                )
              })}
              {onAddSiblingSection && (
                <button
                  type="button"
                  onClick={() => onAddSiblingSection(grade)}
                  className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50 transition-colors ml-1"
                >
                  <Plus className="h-3 w-3" />
                  Add Section
                </button>
              )}
            </div>
          )}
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
            {saving ? 'Saving…' : isNew ? 'Create section' : 'Save changes'}
          </Button>
        </div>
      </div>

      {/* Alerts */}
      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-lg bg-red-50 p-3.5 text-sm text-red-700 border border-red-200"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-lg bg-emerald-50 p-3.5 text-sm text-emerald-800 border border-emerald-200"
        >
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
          Grade & Section Settings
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
                      ? 'bg-white text-[var(--navy)] shadow-xs'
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
                      ? 'bg-white text-[var(--navy)] shadow-xs'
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
                      ? 'bg-white text-[var(--navy)] shadow-xs'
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
              className="flex items-center gap-2 bg-[var(--navy)] text-white hover:bg-[var(--navy-hover)] text-xs"
            >
              <UserPlus className="h-4 w-4" />
              + Add People to Section
            </Button>
          </div>

          {/* Roster Table */}
          <div className="overflow-hidden rounded-[13px] border border-[var(--line)] bg-white shadow-xs">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[var(--line)] bg-slate-50/70 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th scope="col" className="px-5 py-3">
                    Name
                  </th>
                  <th scope="col" className="px-5 py-3">
                    Role in Section
                  </th>
                  <th scope="col" className="px-5 py-3">
                    Status
                  </th>
                  <th scope="col" className="px-5 py-3 text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {filteredRoster.map((person) => (
                  <tr key={person.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        <div
                          className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold text-white ${
                            person.roleType === 'teacher'
                              ? 'bg-[var(--navy)]'
                              : 'bg-[var(--emerald-dark)]'
                          }`}
                        >
                          {person.name.slice(0, 2).toUpperCase()}
                        </div>
                        <div>
                          <p className="font-semibold text-[var(--navy)]">{person.name}</p>
                          {person.roleType === 'student' && (
                            <div className="flex flex-wrap items-center gap-2 mt-0.5">
                              <Link
                                href={`/learners/${person.id}`}
                                className="text-[11px] text-emerald-700 hover:underline flex items-center gap-0.5"
                              >
                                View Learner Profile &rarr;
                              </Link>
                              {(() => {
                                const sc = getStudentCohorts(person.id, allClasses)
                                if (!sc.isDualRostered) return null
                                return (
                                  <span
                                    className="inline-flex items-center rounded-md bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 border border-indigo-200"
                                    title={sc.summaryText}
                                  >
                                    Dual-Rostered ({sc.homeroom ? 'Homeroom' : ''}
                                    {sc.skillGroups.length > 0 ? ` + ${sc.skillGroups.length} Skill Group${sc.skillGroups.length > 1 ? 's' : ''}` : ''}
                                    {sc.enrichmentGroups.length > 0 ? ` + ${sc.enrichmentGroups.length} Enrichment` : ''})
                                  </span>
                                )
                              })()}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>

                    <td className="px-5 py-3.5">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          person.roleType === 'teacher'
                            ? 'bg-blue-50 text-blue-700 border border-blue-200'
                            : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        }`}
                      >
                        {person.roleType === 'teacher' ? (
                          <Users className="h-3 w-3" />
                        ) : (
                          <GraduationCap className="h-3 w-3" />
                        )}
                        {person.roleLabel}
                      </span>
                    </td>

                    <td className="px-5 py-3.5 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                        Active
                      </span>
                    </td>

                    <td className="px-5 py-3.5 text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => handleRemovePerson(person.id, person.roleType)}
                        className="text-slate-400 hover:text-red-600 hover:bg-red-50 text-xs"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Remove
                      </Button>
                    </td>
                  </tr>
                ))}

                {filteredRoster.length === 0 && (
                  <tr>
                    <td colSpan={4} className="p-8 text-center text-slate-500">
                      {peopleSearch
                        ? 'No people match your search in this section.'
                        : 'No teachers or students enrolled yet. Click "+ Add People to Section" above.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: MODULES & CURRICULUM (Canvas Modules) */}
      {activeTab === 'modules' && (
        <div className="space-y-5">
          {/* Top Module Controls */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-[var(--navy)]">
                Assigned Curriculum Modules
              </h2>
              <p className="text-xs text-slate-500">
                Units, activities, and learning pacing assigned to this section.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setManageSubjectsOpen(true)}
                className="text-xs"
              >
                Assign / Remove Subjects ({assignedPlanIds.length})
              </Button>
              <Button asChild size="sm" variant="outline" className="text-xs">
                <Link href="/curriculum" className="flex items-center gap-1.5">
                  <ExternalLink className="h-3.5 w-3.5" />
                  Curriculum Studio
                </Link>
              </Button>
            </div>
          </div>

          {/* Canvas Modules Accordion List */}
          {assignedPlanIds.length === 0 ? (
            <div className="rounded-[13px] border border-dashed border-slate-300 p-10 text-center bg-white">
              <BookOpen className="mx-auto h-8 w-8 text-slate-400" />
              <h3 className="mt-2 text-sm font-semibold text-[var(--navy)]">
                No subjects assigned yet
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Attach curriculum outlines and unit plans to organize this section's learning pathway.
              </p>
              <Button
                type="button"
                size="sm"
                onClick={() => setManageSubjectsOpen(true)}
                className="mt-3 bg-[var(--navy)] text-white hover:bg-[var(--navy-hover)] text-xs"
              >
                Assign Subjects
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
              {assignedPlanIds.map((planId) => {
                const plan = plans.find((p) => p.id === planId)
                if (!plan) return null
                const subject = subjects.find((s) => s.id === plan.subject_id)
                const isExpanded = expandedPlans.has(planId)
                const unitCount = plan.units?.length || 0

                return (
                  <div
                    key={planId}
                    className="overflow-hidden rounded-[13px] border border-[var(--line)] bg-white shadow-xs"
                  >
                    {/* Module Header Bar */}
                    <div
                      onClick={() => toggleExpandPlan(planId)}
                      className="flex cursor-pointer items-center justify-between bg-slate-50/70 p-4 hover:bg-slate-100/60 transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          className="text-slate-400 hover:text-slate-700"
                          aria-label="Toggle module"
                        >
                          {isExpanded ? (
                            <ChevronDown className="h-4 w-4" />
                          ) : (
                            <ChevronRight className="h-4 w-4" />
                          )}
                        </button>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-[var(--navy)]">{plan.title}</span>
                            {subject && (
                              <span className="rounded bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-600 border border-[var(--line)]">
                                {subject.name}
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {unitCount} learning unit{unitCount === 1 ? '' : 's'}
                            {plan.overview ? ` · ${plan.overview.slice(0, 50)}` : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation()
                            handleTogglePlan(planId)
                          }}
                          className="text-xs text-slate-400 hover:text-red-600 hover:bg-red-50"
                        >
                          Unassign
                        </Button>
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

      {/* TAB 3: GRADE & SECTION SETTINGS */}
      {activeTab === 'settings' && (
        <div className="rounded-[13px] border border-[var(--line)] bg-white p-6 space-y-6">
          <div>
            <h2 className="text-base font-semibold text-[var(--navy)]">Grade & Section Settings</h2>
            <p className="text-xs text-slate-500">
              Configure the grade level, section name, cohort composition, and active status.
            </p>
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            <div className="space-y-2">
              <label htmlFor="settings-cohort-select" className="block text-xs font-semibold text-[var(--navy)]">
                Grade / Cohort *
              </label>
              <select
                id="settings-cohort-select"
                value={selectGradeValue}
                onChange={(e) => {
                  const val = e.target.value
                  if (val === '__custom__') {
                    setIsCustomGrade(true)
                  } else {
                    setIsCustomGrade(false)
                    const newFullName = formatClassSectionName(val, section)
                    const preset = ALL_COHORT_PRESETS.find((p) => p.label === val)
                    onUpdate({
                      grade_notes: val,
                      name: newFullName,
                      ...(preset && d.grouping === 'unspecified' ? { grouping: preset.grouping } : {}),
                    })
                  }
                }}
                className="w-full rounded-md border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--navy)] font-medium shadow-sm focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              >
                <option value="" disabled>
                  Select a grade or cohort...
                </option>
                {STANDARD_COHORT_GROUPS.map((group) => (
                  <optgroup key={group.category} label={group.category}>
                    {group.options.map((opt) => (
                      <option key={opt.label} value={opt.label}>
                        {opt.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
                {customSchoolGrades.length > 0 && (
                  <optgroup label="School Cohorts">
                    {customSchoolGrades.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </optgroup>
                )}
                <optgroup label="Custom">
                  <option value="__custom__">+ Build your own / Custom cohort...</option>
                </optgroup>
              </select>

              {(isCustomGrade || selectGradeValue === '__custom__') && (
                <div className="space-y-1 pt-1">
                  <label className="block text-[11px] font-medium text-slate-600">
                    Custom Cohort Name *
                  </label>
                  <Input
                    value={d.grade_notes || ''}
                    maxLength={100}
                    placeholder="e.g. Forest Pod, Mixed Studio, or STEM Explorers"
                    onChange={(e) => {
                      const newGrade = e.target.value
                      const newFullName = formatClassSectionName(newGrade, section)
                      onUpdate({
                        grade_notes: newGrade,
                        name: newFullName,
                      })
                    }}
                    className="text-sm font-medium"
                  />
                </div>
              )}
            </div>

            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[var(--navy)]">Section Name *</span>
              <Input
                value={section}
                maxLength={100}
                required
                placeholder="e.g. Section A, Room 101, Morning Cohort"
                onChange={(e) => {
                  const newSection = e.target.value
                  const newFullName = formatClassSectionName(d.grade_notes || '', newSection)
                  onUpdate({ name: newFullName })
                }}
              />
              <span className="block text-[11px] text-slate-500">
                Full class identifier:{' '}
                <code className="font-semibold text-slate-700 bg-slate-100 px-1.5 py-0.5 rounded">
                  {d.name || '(empty)'}
                </code>
              </span>
            </label>
          </div>

          {/* Sibling Sections in this grade */}
          {grade && grade.toLowerCase() !== 'general' && (
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <GraduationCap className="h-4 w-4 text-slate-600" />
                  <span className="text-xs font-semibold text-[var(--navy)]">
                    All Sections in {grade} ({siblingSections.length + 1})
                  </span>
                </div>
                {onAddSiblingSection && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => onAddSiblingSection(grade)}
                    className="text-xs h-7 text-emerald-700 hover:bg-white"
                  >
                    <Plus className="mr-1 h-3 w-3" />
                    Add section to {grade}
                  </Button>
                )}
              </div>

              <div className="grid gap-2 sm:grid-cols-2 md:grid-cols-3">
                {/* Current Section Card */}
                <div className="rounded-lg border-2 border-[var(--navy)] bg-white p-3 text-xs shadow-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[var(--navy)]">{section}</span>
                    <span className="rounded bg-[var(--navy)] text-white px-1.5 py-0.5 text-[9px] font-semibold">
                      Current
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">
                    {enrolledStudents.length} student(s) · {enrolledTeachers.length} teacher(s)
                  </p>
                </div>

                {/* Sibling Sections */}
                {siblingSections.map((sib) => {
                  const sibInfo = parseGradeAndSection(sib)
                  const sibStudentCount = currentPersonIds(sib.student_ids, students, true).length
                  const sibTeacherCount = currentPersonIds(sib.guide_ids, teachers, true).length
                  return (
                    <div
                      key={sib.id}
                      className="rounded-lg border border-[var(--line)] bg-white p-3 text-xs hover:border-slate-300 transition-colors"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-800">{sibInfo.section}</span>
                        <button
                          type="button"
                          onClick={() => {
                            if (dirty && !window.confirm('Discard unsaved class changes?')) return
                            onSwitchClass?.(sib.id)
                          }}
                          className="text-[11px] font-semibold text-emerald-700 hover:underline"
                        >
                          Switch &rarr;
                        </button>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-500">
                        {sibStudentCount} student(s) · {sibTeacherCount} teacher(s)
                      </p>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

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
                Same-age cohort (Standard grade level)
              </label>
              <label className="flex items-center gap-2 cursor-pointer text-sm">
                <input
                  type="radio"
                  name="cohort-composition"
                  checked={d.grouping === 'mixed_age'}
                  onChange={() => onUpdate({ grouping: 'mixed_age' })}
                  className="accent-[var(--navy)]"
                />
                Mixed-age cohort (Multi-age classroom)
              </label>
            </div>
          </div>

          <div className="space-y-3 pt-2 border-t border-[var(--line)]">
            <div>
              <span className="block text-xs font-semibold text-[var(--navy)]">
                Dual-Rostering Cohort Purpose
              </span>
              <p className="text-xs text-slate-500 mt-0.5">
                Designate whether this section is a social peer homeroom or a targeted cross-grade skill tutoring / enrichment pod.
              </p>
            </div>
            {(() => {
              const currentCohortType = classifyCohortType({
                name: d.name,
                grade_notes: d.grade_notes,
              })
              const handleSelectCohortType = (nextType: CohortType) => {
                const nextGradeNotes = injectCohortTag(d.grade_notes, nextType)
                onUpdate({ grade_notes: nextGradeNotes })
              }
              return (
                <div className="grid gap-3 sm:grid-cols-3">
                  <button
                    type="button"
                    onClick={() => handleSelectCohortType('homeroom')}
                    className={`rounded-lg border p-3 text-left transition-all ${
                      currentCohortType === 'homeroom'
                        ? 'border-blue-500 bg-blue-50/70 ring-1 ring-blue-500'
                        : 'border-[var(--line)] bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-blue-900">Homeroom</span>
                      {currentCohortType === 'homeroom' && (
                        <span className="h-2 w-2 rounded-full bg-blue-600" />
                      )}
                    </div>
                    <p className="mt-1 text-[11px] text-slate-600">
                      Primary social & multi-age classroom cohort (e.g. Grades 3–5, Lower Elementary).
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSelectCohortType('skill_tutoring')}
                    className={`rounded-lg border p-3 text-left transition-all ${
                      currentCohortType === 'skill_tutoring'
                        ? 'border-amber-500 bg-amber-50/70 ring-1 ring-amber-500'
                        : 'border-[var(--line)] bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-amber-900">Skill Tutoring</span>
                      {currentCohortType === 'skill_tutoring' && (
                        <span className="h-2 w-2 rounded-full bg-amber-600" />
                      )}
                    </div>
                    <p className="mt-1 text-[11px] text-slate-600">
                      Cross-grade literacy clinic, math intervention, or targeted foundational tutoring.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSelectCohortType('enrichment')}
                    className={`rounded-lg border p-3 text-left transition-all ${
                      currentCohortType === 'enrichment'
                        ? 'border-purple-500 bg-purple-50/70 ring-1 ring-purple-500'
                        : 'border-[var(--line)] bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-purple-900">Enrichment</span>
                      {currentCohortType === 'enrichment' && (
                        <span className="h-2 w-2 rounded-full bg-purple-600" />
                      )}
                    </div>
                    <p className="mt-1 text-[11px] text-slate-600">
                      Electives, STEM lab, robotics, visual arts, or after-school project pods.
                    </p>
                  </button>
                </div>
              )
            })()}
          </div>

          <div className="space-y-2 pt-2 border-t border-[var(--line)]">
            <label className="flex items-center gap-2 cursor-pointer text-sm font-medium text-[var(--navy)]">
              <input
                type="checkbox"
                checked={d.archived}
                onChange={(e) => onUpdate({ archived: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300 accent-[var(--navy)]"
              />
              Archive this section
            </label>
            <p className="text-xs text-slate-500">
              Archiving hides this section from active schedules and rosters, but retains all student records, curriculum history, and attendance.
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
