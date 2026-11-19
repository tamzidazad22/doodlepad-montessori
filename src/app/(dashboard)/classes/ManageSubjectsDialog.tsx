'use client'

import { useState } from 'react'
import Link from 'next/link'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Search, BookOpen, Check, Plus, ExternalLink, Trash2, Tag } from 'lucide-react'
import type { CurriculumPlan, Subject } from '@/lib/curriculum'
import type { CustomSubject } from '@/lib/classes'

const COLOR_OPTIONS = [
  { label: 'Emerald', bg: 'bg-emerald-100', text: 'text-emerald-800', border: 'border-emerald-300', dot: 'bg-emerald-500' },
  { label: 'Blue', bg: 'bg-blue-100', text: 'text-blue-800', border: 'border-blue-300', dot: 'bg-blue-500' },
  { label: 'Purple', bg: 'bg-purple-100', text: 'text-purple-800', border: 'border-purple-300', dot: 'bg-purple-500' },
  { label: 'Amber', bg: 'bg-amber-100', text: 'text-amber-800', border: 'border-amber-300', dot: 'bg-amber-500' },
  { label: 'Rose', bg: 'bg-rose-100', text: 'text-rose-800', border: 'border-rose-300', dot: 'bg-rose-500' },
  { label: 'Navy', bg: 'bg-slate-100', text: 'text-slate-800', border: 'border-slate-300', dot: 'bg-slate-700' },
]

interface ManageSubjectsDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  assignedPlanIds: string[]
  plans: CurriculumPlan[]
  subjects: Subject[]
  onTogglePlan: (planId: string) => void
  customSubjects?: CustomSubject[]
  onAddCustomSubject?: (subject: CustomSubject) => void
  onRemoveCustomSubject?: (subjectId: string) => void
  onSubjectCreated?: (subject: Subject, plan?: CurriculumPlan) => void
}

export default function ManageSubjectsDialog({
  open,
  onOpenChange,
  assignedPlanIds,
  plans,
  subjects,
  onTogglePlan,
  customSubjects = [],
  onAddCustomSubject,
  onRemoveCustomSubject,
}: ManageSubjectsDialogProps) {
  const [search, setSearch] = useState('')
  const [newSubjectName, setNewSubjectName] = useState('')
  const [selectedColor, setSelectedColor] = useState('emerald')
  const [activeTab, setActiveTab] = useState<'all' | 'custom' | 'curriculum'>('all')

  const handleCreateCustomSubject = (e: React.FormEvent) => {
    e.preventDefault()
    const name = newSubjectName.trim()
    if (!name) return

    const newSub: CustomSubject = {
      id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `subj_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name,
      color: selectedColor,
    }

    onAddCustomSubject?.(newSub)
    setNewSubjectName('')
  }

  const filteredPlans = plans.filter((plan) => {
    const subjectName = subjects.find((s) => s.id === plan.subject_id)?.name || ''
    const term = search.toLowerCase()
    return (
      plan.title.toLowerCase().includes(term) ||
      subjectName.toLowerCase().includes(term) ||
      (plan.source_name && plan.source_name.toLowerCase().includes(term))
    )
  })

  const filteredCustomSubjects = customSubjects.filter((s) =>
    s.name.toLowerCase().includes(search.toLowerCase()),
  )

  const totalSubjectsCount = customSubjects.length + assignedPlanIds.length

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl max-h-[90vh] flex flex-col p-6">
        <DialogHeader className="shrink-0">
          <DialogTitle className="flex items-center gap-2 text-xl font-bold text-[var(--navy)]">
            <BookOpen className="h-5 w-5 text-emerald-600" />
            Class Subjects & Planning
          </DialogTitle>
          <p className="text-xs text-slate-500">
            Add custom subjects directly for this class, or link existing Doodlepad curriculum plans.
          </p>
        </DialogHeader>

        {/* Quick Add Custom Subject Form */}
        <div className="shrink-0 rounded-xl border border-[var(--line)] bg-slate-50/70 p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--navy)] flex items-center gap-1.5">
              <Plus className="h-3.5 w-3.5 text-emerald-600" />
              Add custom subject to class
            </span>
            <span className="text-[11px] text-slate-400">Independent from curriculum</span>
          </div>

          <form onSubmit={handleCreateCustomSubject} className="space-y-2">
            <div className="flex gap-2">
              <Input
                placeholder="e.g. Studio Art, Nature Study, Geometry, French..."
                value={newSubjectName}
                onChange={(e) => setNewSubjectName(e.target.value)}
                maxLength={100}
                className="text-xs bg-white"
              />
              <Button
                type="submit"
                disabled={!newSubjectName.trim()}
                className="bg-[var(--navy)] text-white hover:bg-[var(--navy-hover)] shrink-0 text-xs px-3"
              >
                <Plus className="h-3.5 w-3.5 mr-1" />
                Add Subject
              </Button>
            </div>

            {/* Color Tag Picker */}
            <div className="flex items-center gap-1.5 pt-0.5">
              <span className="text-[11px] text-slate-500 mr-1">Badge:</span>
              {COLOR_OPTIONS.map((c) => {
                const isSelected = selectedColor === c.label.toLowerCase()
                return (
                  <button
                    key={c.label}
                    type="button"
                    onClick={() => setSelectedColor(c.label.toLowerCase())}
                    className={`h-5 px-2 rounded-full text-[10px] font-medium transition-all flex items-center gap-1 border ${c.border} ${c.bg} ${c.text} ${
                      isSelected ? 'ring-2 ring-[var(--navy)] ring-offset-1 font-bold' : 'opacity-70 hover:opacity-100'
                    }`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${c.dot}`} />
                    {c.label}
                  </button>
                )
              })}
            </div>
          </form>
        </div>

        {/* Filter bar & search */}
        <div className="shrink-0 flex items-center gap-2 pt-1">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <Input
              placeholder="Filter subjects..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-8 text-xs h-8"
            />
          </div>
          <div className="flex rounded-lg border border-[var(--line)] bg-slate-100 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setActiveTab('all')}
              className={`px-2 py-1 rounded font-medium transition-colors ${
                activeTab === 'all' ? 'bg-white text-[var(--navy)] shadow-xs' : 'text-slate-600'
              }`}
            >
              All ({totalSubjectsCount})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('custom')}
              className={`px-2 py-1 rounded font-medium transition-colors ${
                activeTab === 'custom' ? 'bg-white text-[var(--navy)] shadow-xs' : 'text-slate-600'
              }`}
            >
              Custom ({customSubjects.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('curriculum')}
              className={`px-2 py-1 rounded font-medium transition-colors ${
                activeTab === 'curriculum' ? 'bg-white text-[var(--navy)] shadow-xs' : 'text-slate-600'
              }`}
            >
              Curriculum ({assignedPlanIds.length})
            </button>
          </div>
        </div>

        {/* Subjects List Scroll Area */}
        <div className="flex-1 overflow-y-auto min-h-0 space-y-3 rounded-lg border border-[var(--line)] p-3">
          {/* Section: Custom Class Subjects */}
          {(activeTab === 'all' || activeTab === 'custom') && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-500 px-1">
                <span>Custom Class Subjects ({customSubjects.length})</span>
                <span className="text-[10px] font-normal text-slate-400">Class-level standalone</span>
              </div>

              {filteredCustomSubjects.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 p-3 text-center text-xs text-slate-400">
                  {customSubjects.length === 0
                    ? 'No custom subjects added yet. Type a subject name above to create one.'
                    : 'No custom subjects match your filter.'}
                </div>
              ) : (
                <div className="grid gap-1.5 sm:grid-cols-2">
                  {filteredCustomSubjects.map((sub) => {
                    const colorStyle = COLOR_OPTIONS.find((c) => c.label.toLowerCase() === (sub.color || '').toLowerCase()) || COLOR_OPTIONS[0]
                    return (
                      <div
                        key={sub.id}
                        className={`flex items-center justify-between rounded-lg border p-2 text-xs ${colorStyle.bg} ${colorStyle.border}`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className={`h-2 w-2 rounded-full shrink-0 ${colorStyle.dot}`} />
                          <span className={`font-semibold truncate ${colorStyle.text}`}>{sub.name}</span>
                        </div>
                        {onRemoveCustomSubject && (
                          <button
                            type="button"
                            onClick={() => onRemoveCustomSubject(sub.id)}
                            className="p-1 text-slate-400 hover:text-red-600 rounded transition-colors ml-1 shrink-0"
                            title="Remove subject from this class"
                            aria-label={`Remove subject ${sub.name}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )}

          {/* Section: Assigned / Available Curriculum Plans */}
          {(activeTab === 'all' || activeTab === 'curriculum') && (
            <div className="space-y-1.5 pt-2">
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-500 px-1">
                <span>Curriculum Plans ({filteredPlans.length})</span>
                <Link
                  href="/curriculum"
                  className="text-[10px] text-emerald-700 hover:underline flex items-center gap-1 font-medium"
                >
                  <ExternalLink className="h-3 w-3" />
                  Curriculum Studio
                </Link>
              </div>

              {filteredPlans.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500 space-y-1">
                  <p className="font-medium text-slate-700">No curriculum outlines available.</p>
                  <p className="text-[11px] text-slate-400">
                    You can operate classes completely with custom subjects, or create shared curriculum in Curriculum Studio.
                  </p>
                </div>
              ) : (
                <div className="space-y-1.5">
                  {filteredPlans.map((plan) => {
                    const isAssigned = assignedPlanIds.includes(plan.id)
                    const subjectName =
                      subjects.find((s) => s.id === plan.subject_id)?.name || plan.title

                    return (
                      <div
                        key={plan.id}
                        onClick={() => onTogglePlan(plan.id)}
                        className={`flex cursor-pointer items-start justify-between rounded-lg p-2.5 transition-colors border ${
                          isAssigned
                            ? 'border-emerald-300 bg-emerald-50/70'
                            : 'border-[var(--line)] bg-white hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          <div
                            className={`mt-0.5 flex h-4 w-4 items-center justify-center rounded border transition-colors ${
                              isAssigned
                                ? 'border-emerald-600 bg-emerald-600 text-white'
                                : 'border-slate-300 bg-white'
                            }`}
                          >
                            {isAssigned && <Check className="h-3 w-3 stroke-[3]" />}
                          </div>
                          <div>
                            <div className="flex items-center gap-1.5">
                              <span className="font-semibold text-xs text-[var(--navy)]">
                                {subjectName}
                              </span>
                              {plan.title !== subjectName && (
                                <span className="text-[11px] text-slate-500">· {plan.title}</span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-500">
                              {plan.units?.length || 0} unit(s)
                              {plan.source_name && ` · ${plan.source_name}`}
                            </p>
                          </div>
                        </div>

                        <span
                          className={`text-[10px] font-medium px-2 py-0.5 rounded-full shrink-0 ${
                            isAssigned
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {isAssigned ? 'Assigned' : 'Available'}
                        </span>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="shrink-0 flex justify-between items-center pt-3 border-t border-[var(--line)]">
          <span className="text-xs text-slate-500">
            {customSubjects.length} custom subject(s) · {assignedPlanIds.length} curriculum plan(s)
          </span>
          <Button
            type="button"
            onClick={() => onOpenChange(false)}
            className="bg-[var(--navy)] text-white hover:bg-[var(--navy-hover)] text-xs"
          >
            Done
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
