'use client'

import { useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Search, BookOpen, Check } from 'lucide-react'
import type { CurriculumPlan, Subject } from '@/lib/curriculum'

interface ManageSubjectsDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  assignedPlanIds: string[]
  plans: CurriculumPlan[]
  subjects: Subject[]
  onTogglePlan: (planId: string) => void
}

export default function ManageSubjectsDialog({
  open,
  onOpenChange,
  assignedPlanIds,
  plans,
  subjects,
  onTogglePlan,
}: ManageSubjectsDialogProps) {
  const [search, setSearch] = useState('')

  const filteredPlans = plans.filter((plan) => {
    const subjectName = subjects.find((s) => s.id === plan.subject_id)?.name || ''
    const term = search.toLowerCase()
    return (
      plan.title.toLowerCase().includes(term) ||
      subjectName.toLowerCase().includes(term) ||
      (plan.source_name && plan.source_name.toLowerCase().includes(term))
    )
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl font-bold text-[var(--navy)]">
            <BookOpen className="h-5 w-5 text-emerald-600" />
            Manage curriculum subjects
          </DialogTitle>
          <p className="text-sm text-slate-500">
            Select the subjects and learning outlines taught in this class.
          </p>
        </DialogHeader>

        {/* Search */}
        <div className="relative pt-2">
          <Search className="absolute left-3 top-4.5 h-4 w-4 text-slate-400" />
          <Input
            placeholder="Search subjects or curriculum plans..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>

        {/* Subject checklist */}
        <div className="max-h-80 space-y-2 overflow-y-auto rounded-lg border border-[var(--line)] p-2">
          {filteredPlans.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">
              {search
                ? `No subjects match "${search}".`
                : 'No curriculum plans created yet. Add subjects in Curriculum first.'}
            </p>
          ) : (
            filteredPlans.map((plan) => {
              const isAssigned = assignedPlanIds.includes(plan.id)
              const subjectName =
                subjects.find((s) => s.id === plan.subject_id)?.name || plan.title

              return (
                <div
                  key={plan.id}
                  onClick={() => onTogglePlan(plan.id)}
                  className={`flex cursor-pointer items-start justify-between rounded-lg p-3 transition-colors ${
                    isAssigned
                      ? 'border border-emerald-300 bg-emerald-50/60'
                      : 'border border-[var(--line)] bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={`mt-0.5 flex h-5 w-5 items-center justify-center rounded border transition-colors ${
                        isAssigned
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : 'border-slate-300 bg-white'
                      }`}
                    >
                      {isAssigned && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-[var(--navy)]">{subjectName}</span>
                        {plan.title !== subjectName && (
                          <span className="text-xs text-slate-500">· {plan.title}</span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        {plan.units?.length || 0} unit(s)
                        {plan.source_name && ` · Source: ${plan.source_name}`}
                      </p>
                      {plan.overview && (
                        <p className="mt-1 line-clamp-1 text-xs text-slate-400">
                          {plan.overview}
                        </p>
                      )}
                    </div>
                  </div>

                  <span
                    className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${
                      isAssigned
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {isAssigned ? 'Assigned' : 'Available'}
                  </span>
                </div>
              )
            })
          )}
        </div>

        {/* Footer */}
        <div className="flex justify-between items-center pt-3 border-t border-[var(--line)]">
          <span className="text-xs text-slate-500">
            {assignedPlanIds.length} subject(s) assigned to this class
          </span>
          <Button
            type="button"
            onClick={() => onOpenChange(false)}
            className="bg-[var(--navy)] text-white hover:bg-[var(--navy-hover)]"
          >
            Done
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
