'use client'

import { useState } from 'react'
import { MAX_SKILLS_PER_SUBJECT, MAX_SKILL_LENGTH } from '@/lib/weekly-theme'
import type { SubjectDetail, ThemeFormState } from '@/lib/weekly-theme-view'

export type CurriculumSubject = { id: string; name: string }
export type CurriculumUnit = { title: string; goals: string[] }
export type CurriculumPlan = { id: string; subject_id: string; title: string; units: CurriculumUnit[] }

const fieldBase =
  'rounded-[10px] border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--navy)] focus-visible:border-[var(--emerald)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--emerald)] disabled:bg-[var(--bg-soft)]'
const field = `w-full ${fieldBase}`
const quietButton =
  'rounded-[10px] border border-[var(--line)] bg-white px-3 py-2 text-sm font-semibold text-[var(--navy)] hover:bg-[var(--bg-soft)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--emerald)] disabled:opacity-50'

export default function WeeklyThemeSubjectAligner({
  form,
  curriculumSubjects,
  curriculumPlans,
  onUpdateSubjectDetail,
  onAddSkill,
  onRemoveSkill,
}: {
  form: ThemeFormState
  curriculumSubjects: CurriculumSubject[]
  curriculumPlans: CurriculumPlan[]
  onUpdateSubjectDetail: (subject: string, patch: Partial<SubjectDetail>) => void
  onAddSkill: (subject: string, skill: string) => void
  onRemoveSkill: (subject: string, index: number) => void
}) {
  const [newSkillInputs, setNewSkillInputs] = useState<Record<string, string>>({})

  function plansForSubject(subjectName: string): CurriculumPlan[] {
    const cs = curriculumSubjects.find((s) => s.name.toLowerCase() === subjectName.toLowerCase())
    return cs ? curriculumPlans.filter((p) => p.subject_id === cs.id) : []
  }

  function handleUnitSelect(subject: string, value: string) {
    if (!value) {
      onUpdateSubjectDetail(subject, { plan_id: undefined, unit_index: undefined, unit_title: undefined })
      return
    }
    const sep = value.lastIndexOf(':')
    const plan = curriculumPlans.find((p) => p.id === value.slice(0, sep))
    const unit = plan?.units[parseInt(value.slice(sep + 1), 10)]
    if (!unit) return
    const goals = (Array.isArray(unit.goals) ? unit.goals : [])
      .map((g) => String(g).trim().slice(0, MAX_SKILL_LENGTH))
      .filter(Boolean)
      .slice(0, MAX_SKILLS_PER_SUBJECT)
    onUpdateSubjectDetail(subject, {
      focus: unit.title,
      plan_id: plan?.id,
      unit_index: parseInt(value.slice(sep + 1), 10),
      unit_title: unit.title,
      skills: goals,
    })
  }

  function submitSkill(subject: string) {
    const raw = (newSkillInputs[subject] ?? '').trim()
    if (!raw) return
    onAddSkill(subject, raw.slice(0, MAX_SKILL_LENGTH))
    setNewSkillInputs((prev) => ({ ...prev, [subject]: '' }))
  }

  return (
    <div className="mt-3 space-y-3">
      {form.subjects.map((subjectName) => {
        const detail = form.subjectDetails?.[subjectName] ?? { focus: '', skills: [] }
        const matchingPlans = plansForSubject(subjectName)
        const selectedUnitKey =
          detail.plan_id !== undefined && detail.unit_index !== undefined ? `${detail.plan_id}:${detail.unit_index}` : ''
        const newSkillText = newSkillInputs[subjectName] ?? ''

        return (
          <div key={subjectName} className="rounded-[10px] border border-[var(--line)] bg-[var(--bg-soft)] p-3 space-y-2.5">
            <p className="text-xs font-bold text-[var(--navy)]">{subjectName}</p>

            {matchingPlans.length > 0 && (
              <div>
                <label className="block text-xs font-semibold text-[var(--slate)]">
                  Link curriculum unit <span className="font-normal">(optional)</span>
                </label>
                <select
                  value={selectedUnitKey}
                  onChange={(e) => handleUnitSelect(subjectName, e.target.value)}
                  className={`${field} mt-1 text-xs`}
                >
                  <option value="">— None —</option>
                  {matchingPlans.map((plan) =>
                    plan.units.map((unit, i) => (
                      <option key={`${plan.id}:${i}`} value={`${plan.id}:${i}`}>
                        {plan.title} › {unit.title}
                      </option>
                    )),
                  )}
                </select>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[var(--slate)]">Focus</label>
              <input
                type="text"
                value={detail.focus}
                maxLength={300}
                onChange={(e) => onUpdateSubjectDetail(subjectName, { focus: e.target.value })}
                placeholder="What is the focus for this subject?"
                className={`${field} mt-1 text-xs`}
              />
            </div>

            <div>
              <p className="text-xs font-semibold text-[var(--slate)]">
                Skills <span className="font-normal">({detail.skills.length}/{MAX_SKILLS_PER_SUBJECT})</span>
              </p>
              {detail.skills.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {detail.skills.map((skill, i) => (
                    <span
                      key={i}
                      className="flex items-center gap-1 rounded-full border border-[var(--emerald)] bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-[var(--emerald-dark)]"
                    >
                      {skill}
                      <button
                        type="button"
                        onClick={() => onRemoveSkill(subjectName, i)}
                        aria-label={`Remove skill: ${skill}`}
                        className="ml-0.5 rounded-full text-[var(--emerald-dark)] hover:text-red-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--emerald)]"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              )}
              {detail.skills.length < MAX_SKILLS_PER_SUBJECT && (
                <div className="mt-1.5 flex gap-2">
                  <input
                    type="text"
                    value={newSkillText}
                    maxLength={MAX_SKILL_LENGTH}
                    onChange={(e) => setNewSkillInputs((prev) => ({ ...prev, [subjectName]: e.target.value }))}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        submitSkill(subjectName)
                      }
                    }}
                    placeholder="Add a skill…"
                    aria-label={`Add skill for ${subjectName}`}
                    className={`${fieldBase} flex-1 text-xs`}
                  />
                  <button
                    type="button"
                    onClick={() => submitSkill(subjectName)}
                    disabled={!newSkillText.trim()}
                    className={`${quietButton} text-xs`}
                  >
                    Add
                  </button>
                </div>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}
