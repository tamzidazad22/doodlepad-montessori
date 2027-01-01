'use client'

import { useEffect, useState } from 'react'
import {
  BadgePercent,
  Building2,
  Check,
  CreditCard,
  GraduationCap,
  Receipt,
  ShieldCheck,
  Phone,
  Mail,
  UserCheck,
  SlidersHorizontal,
} from 'lucide-react'
import FamilyCreditCard from '@/components/FamilyCreditCard'
import { formatSecondaryGuardianPickup } from '@/lib/operations-command'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  parseFamilyBillingProfile,
  serializeFamilyBillingProfile,
  SLIDING_SCALE_TIERS,
  VOUCHER_PROGRAMS,
  type FamilyBillingProfile,
  type SlidingTier,
  type VoucherProgramType,
} from '@/lib/family-billing-profile'
import { calculateFamilyDraftTuition } from '@/lib/family-tuition-preview'
import { activeChildren, childName, type FamilyView } from '@/lib/families'
import {
  STARTER_TUITION_PLANS,
  CHILDCARE_SUBSIDY_PROGRAMS,
  calculateTuitionBreakdown,
  type TuitionPlan,
} from '@/lib/tuition-plans'

interface TuitionAndVoucherModalProps {
  family: FamilyView
  open: boolean
  onOpenChange: (open: boolean) => void
  onUpdate?: (updated: FamilyView) => void
  currency?: string
}

interface ChildDraft {
  tuition_plan_id: string
  state_voucher_program: string
  state_voucher_id: string
  state_voucher_amount: number
  sibling_discount_pct: number
}

type TabKey = 'tuition' | 'credit' | 'pickup'

export default function TuitionAndVoucherModal({
  family,
  open,
  onOpenChange,
  onUpdate,
  currency = 'USD',
}: TuitionAndVoucherModalProps) {
  const [activeTab, setActiveTab] = useState<TabKey>('tuition')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [savedNotice, setSavedNotice] = useState(false)

  // Plans available from server or starter templates
  const [availablePlans, setAvailablePlans] = useState<TuitionPlan[]>(STARTER_TUITION_PLANS)

  useEffect(() => {
    fetch('/api/tuition-plans')
      .then((res) => res.json())
      .then((data) => {
        if (data.plans && data.plans.length > 0) {
          setAvailablePlans(data.plans)
        }
      })
      .catch(() => {
        // Fallback to starter templates
      })
  }, [])

  // Current saved profile
  const profile = parseFamilyBillingProfile(family.payment_split_notes, family.id)

  // Draft profile for editing
  const [draft, setDraft] = useState<FamilyBillingProfile>(profile)

  // Per-child drafts for editing
  const [childDrafts, setChildDrafts] = useState<Record<string, ChildDraft>>({})

  // Reset drafts when modal opens
  useEffect(() => {
    if (open) {
      const currentProfile = parseFamilyBillingProfile(family.payment_split_notes, family.id)
      setDraft(currentProfile)
      const initialChildDrafts: Record<string, ChildDraft> = {}
      for (const c of family.children) {
        initialChildDrafts[c.id] = {
          tuition_plan_id: c.tuition_plan_id || '',
          state_voucher_program: c.state_voucher_program || 'none',
          state_voucher_id: c.state_voucher_id || '',
          state_voucher_amount: Number(c.state_voucher_amount || 0),
          sibling_discount_pct: Number(c.sibling_discount_pct || 0),
        }
      }
      setChildDrafts(initialChildDrafts)
      setError('')
      setSavedNotice(false)
    }
  }, [open, family])

  const childCount = Math.max(1, activeChildren(family).length)

  const planAmountFor = (planId: string | null | undefined) =>
    availablePlans.find((p) => p.id === planId)?.amount || 0

  // Live breakdown of the draft: family-level draft plus every per-child draft edit
  const draftBreakdown = calculateFamilyDraftTuition({
    profile: draft,
    activeChildCount: childCount,
    currency,
    children: activeChildren(family).map((c) => {
      const cd = childDrafts[c.id]
      return {
        planAmount: planAmountFor(cd ? cd.tuition_plan_id : c.tuition_plan_id),
        siblingDiscountPct: cd ? cd.sibling_discount_pct : Number(c.sibling_discount_pct || 0),
        stateVoucherAmount: cd ? cd.state_voucher_amount : Number(c.state_voucher_amount || 0),
      }
    }),
  })

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      // 1. Save family profile
      const serialized = serializeFamilyBillingProfile(draft)
      const res = await fetch(`/api/families/${family.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ payment_split_notes: serialized }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.family) {
        setError(data.error || 'Failed to save billing profile.')
        setBusy(false)
        return
      }

      // 2. Save each child's tuition plan and childcare subsidy settings
      const updatedChildren = [...family.children]
      await Promise.all(
        Object.entries(childDrafts).map(async ([studentId, childDraft]) => {
          try {
            await fetch('/api/tuition-plans', {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                student_id: studentId,
                ...childDraft,
              }),
            })
            const idx = updatedChildren.findIndex((c) => c.id === studentId)
            if (idx >= 0) {
              updatedChildren[idx] = {
                ...updatedChildren[idx],
                tuition_plan_id: childDraft.tuition_plan_id || null,
                state_voucher_program: childDraft.state_voucher_program,
                state_voucher_id: childDraft.state_voucher_id || null,
                state_voucher_amount: childDraft.state_voucher_amount,
                sibling_discount_pct: childDraft.sibling_discount_pct,
              }
            }
          } catch {
            // Log or ignore non-fatal child updates
          }
        }),
      )

      const finalFamily: FamilyView = {
        ...data.family,
        children: updatedChildren,
      }

      onUpdate?.(finalFamily)
      setSavedNotice(true)
      setTimeout(() => {
        setSavedNotice(false)
        onOpenChange(false)
      }, 750)
    } catch {
      setError('Connection error saving billing profile. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  const secondaryPickup = formatSecondaryGuardianPickup({
    secondary_parent_name: family.secondary_parent_name,
    secondary_guardian_name: family.secondary_guardian_name,
    secondary_parent_email: family.secondary_parent_email,
    secondary_guardian_email: family.secondary_guardian_email,
    secondary_parent_phone: family.secondary_parent_phone,
    secondary_guardian_phone: family.secondary_guardian_phone,
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader className="border-b border-[var(--line)] pb-3">
          <div className="flex items-center justify-between">
            <DialogTitle className="text-base font-bold text-[var(--navy)] flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-slate-500" />
              Configure Billing & Subsidies
            </DialogTitle>
          </div>
          <p className="text-xs text-[var(--slate)]">
            Tuition plans, childcare subsidy profiles, and credit accounts for{' '}
            <span className="font-semibold text-[var(--navy)]">{family.name || family.email}</span>.
          </p>

          {/* Navigation Tabs */}
          <div className="flex items-center gap-1.5 pt-2 border-b border-[var(--line)] -mb-3">
            <button
              type="button"
              onClick={() => setActiveTab('tuition')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-t-md transition-colors border-b-2 ${
                activeTab === 'tuition'
                  ? 'border-[var(--navy)] text-[var(--navy)] bg-slate-50'
                  : 'border-transparent text-[var(--slate)] hover:text-[var(--navy)]'
              }`}
            >
              Tuition & Subsidies
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('credit')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-t-md transition-colors border-b-2 ${
                activeTab === 'credit'
                  ? 'border-[var(--navy)] text-[var(--navy)] bg-slate-50'
                  : 'border-transparent text-[var(--slate)] hover:text-[var(--navy)]'
              }`}
            >
              Credit & Deposits
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('pickup')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-t-md transition-colors border-b-2 ${
                activeTab === 'pickup'
                  ? 'border-[var(--navy)] text-[var(--navy)] bg-slate-50'
                  : 'border-transparent text-[var(--slate)] hover:text-[var(--navy)]'
              }`}
            >
              Authorized Pickup
            </button>
          </div>
        </DialogHeader>

        {activeTab === 'tuition' && (
          <form onSubmit={handleSave} className="space-y-4 pt-2">
            {/* SECTION 1: SLIDING SCALE AID TIER OR CUSTOM RATE */}
            <fieldset className="space-y-3 rounded-lg border border-[var(--line)] p-3.5">
              <legend className="text-xs font-bold uppercase tracking-wider text-[var(--navy)] px-1">
                1. Sliding Scale Aid Tier or Family Rate
              </legend>

              {draft.slidingScaleMonthlyRate !== undefined ? (
                <div className="space-y-2 rounded-md bg-purple-50/70 p-3 border border-purple-200">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-purple-900">
                      Family Tuition Overridden by Custom Monthly Rate
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-6 text-[11px] text-purple-900 border-purple-300 hover:bg-purple-100"
                      onClick={() => setDraft({ ...draft, slidingScaleMonthlyRate: undefined })}
                    >
                      Reset to Standard Tiers
                    </Button>
                  </div>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-purple-800">
                      Monthly Tuition Rate ({currency}/month)
                    </span>
                    <Input
                      type="number"
                      min={0}
                      step="any"
                      value={draft.slidingScaleMonthlyRate ?? ''}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          slidingScaleMonthlyRate: e.target.value === '' ? undefined : Number(e.target.value) || 0,
                        })
                      }
                      className="text-xs bg-white"
                    />
                  </label>
                  <p className="text-[11px] text-purple-700">
                    This rate overrides child-specific plan totals as the family’s gross monthly tuition.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-slate-700">
                      Select Sliding-Scale Tier
                    </span>
                    <select
                      value={draft.tier}
                      onChange={(e) => {
                        const nextTier = e.target.value as SlidingTier
                        const info = SLIDING_SCALE_TIERS[nextTier]
                        setDraft({
                          ...draft,
                          tier: nextTier,
                          discountPercent: info?.defaultDiscountPercent || 0,
                          discountAmount: 0,
                        })
                      }}
                      className="w-full rounded-md border border-[var(--line)] bg-white px-3 py-2 text-xs font-medium text-[var(--navy)]"
                    >
                      {Object.entries(SLIDING_SCALE_TIERS).map(([key, info]) => (
                        <option key={key} value={key}>
                          {info.label} ({info.defaultDiscountPercent > 0 ? `${info.defaultDiscountPercent}% off` : 'Full rate'}) — {info.description}
                        </option>
                      ))}
                    </select>
                  </label>

                  {draft.tier === 'custom' && (
                    <div className="grid gap-3 sm:grid-cols-2 pt-2">
                      <label className="block space-y-1">
                        <span className="text-xs font-semibold text-slate-700">
                          Custom Discount Percentage (%)
                        </span>
                        <Input
                          type="number"
                          min={0}
                          max={100}
                          value={draft.discountPercent || ''}
                          placeholder="e.g. 15"
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              discountPercent: Number(e.target.value) || 0,
                              discountAmount: 0,
                            })
                          }
                          className="text-xs"
                        />
                      </label>

                      <label className="block space-y-1">
                        <span className="text-xs font-semibold text-slate-700">
                          Or Flat Monthly Reduction ($/mo)
                        </span>
                        <Input
                          type="number"
                          min={0}
                          value={draft.discountAmount || ''}
                          placeholder="e.g. 200"
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              discountAmount: Number(e.target.value) || 0,
                              discountPercent: 0,
                            })
                          }
                          className="text-xs"
                        />
                      </label>
                    </div>
                  )}
                </div>
              )}
            </fieldset>

            {/* SECTION 2: PER-CHILD TUITION PLAN & VOUCHER ASSIGNMENT */}
            {family.children.length > 0 && (
              <fieldset className="space-y-3 rounded-lg border border-[var(--line)] p-3.5">
                <legend className="text-xs font-bold uppercase tracking-wider text-[var(--navy)] px-1">
                  2. Child Tuition Plans & Childcare Subsidies
                </legend>

                <p className="text-xs text-slate-500">
                  Assign each child to a tuition plan and record any childcare subsidy or scholarship.
                </p>

                <div className="space-y-4 pt-1">
                  {family.children.map((child) => {
                    const cd = childDrafts[child.id] || {
                      tuition_plan_id: '',
                      state_voucher_program: 'none',
                      state_voucher_id: '',
                      state_voucher_amount: 0,
                      sibling_discount_pct: 0,
                    }

                    const updateChild = (patch: Partial<ChildDraft>) => {
                      setChildDrafts((prev) => ({
                        ...prev,
                        [child.id]: {
                          ...cd,
                          ...patch,
                        },
                      }))
                    }

                    const selectedPlan = availablePlans.find((p) => p.id === cd.tuition_plan_id)
                    const gross = selectedPlan ? selectedPlan.amount : 0
                    const childCalc = calculateTuitionBreakdown({
                      grossAmount: gross,
                      siblingDiscountPct: cd.sibling_discount_pct,
                      stateVoucherAmount: cd.state_voucher_amount,
                    })

                    return (
                      <div
                        key={child.id}
                        className="rounded-lg border border-slate-200 bg-slate-50/60 p-3 space-y-2.5"
                      >
                        <div className="flex items-center justify-between border-b border-slate-200 pb-1.5">
                          <span className="font-bold text-xs text-[var(--navy)]">
                            {childName(child)}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            {child.grade_level ? `Grade: ${child.grade_level}` : 'Student'}
                          </span>
                        </div>

                        <div className="grid gap-3 sm:grid-cols-2">
                          <label className="block space-y-1">
                            <span className="text-xs font-semibold text-slate-700">Tuition Plan</span>
                            <select
                              value={cd.tuition_plan_id}
                              onChange={(e) => updateChild({ tuition_plan_id: e.target.value })}
                              className="w-full rounded-md border border-[var(--line)] bg-white px-2.5 py-1.5 text-xs font-medium text-[var(--navy)]"
                            >
                              <option value="">Select a tuition plan…</option>
                              {availablePlans.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.name} (${p.amount.toFixed(2)}/mo • {p.schedule_days}d)
                                </option>
                              ))}
                            </select>
                          </label>

                          <label className="block space-y-1">
                            <span className="text-xs font-semibold text-slate-700">
                              Sibling Discount (%)
                            </span>
                            <Input
                              type="number"
                              min={0}
                              max={100}
                              value={cd.sibling_discount_pct || ''}
                              placeholder="e.g. 10"
                              onChange={(e) =>
                                updateChild({ sibling_discount_pct: Number(e.target.value) || 0 })
                              }
                              className="text-xs bg-white"
                            />
                          </label>
                        </div>

                        <div className="grid gap-3 sm:grid-cols-3">
                          <label className="block space-y-1">
                            <span className="text-xs font-semibold text-slate-700">
                              Childcare Subsidy Program
                            </span>
                            <select
                              value={cd.state_voucher_program}
                              onChange={(e) => updateChild({ state_voucher_program: e.target.value })}
                              className="w-full rounded-md border border-[var(--line)] bg-white px-2.5 py-1.5 text-xs font-medium text-[var(--navy)]"
                            >
                              {CHILDCARE_SUBSIDY_PROGRAMS.map((vp) => (
                                <option key={vp.value} value={vp.value}>
                                  {vp.label}
                                </option>
                              ))}
                            </select>
                          </label>

                          <label className="block space-y-1">
                            <span className="text-xs font-semibold text-slate-700">
                              Subsidy Case / ID #
                            </span>
                            <Input
                              value={cd.state_voucher_id}
                              placeholder="e.g. SU-9982"
                              onChange={(e) => updateChild({ state_voucher_id: e.target.value })}
                              className="text-xs bg-white font-mono"
                            />
                          </label>

                          <label className="block space-y-1">
                            <span className="text-xs font-semibold text-slate-700">
                              State Allocation ($/mo)
                            </span>
                            <Input
                              type="number"
                              min={0}
                              value={cd.state_voucher_amount || ''}
                              placeholder="e.g. 750"
                              onChange={(e) =>
                                updateChild({ state_voucher_amount: Number(e.target.value) || 0 })
                              }
                              className="text-xs bg-white"
                            />
                          </label>
                        </div>

                        {selectedPlan && (
                          <div className="flex items-center justify-between pt-1 text-[11px] text-slate-600 border-t border-slate-200">
                            <span>
                              Gross ${childCalc.gross_amount.toFixed(2)} - Disc $
                              {childCalc.sibling_discount_amount.toFixed(2)} - Subsidy $
                              {childCalc.voucher_covered_amount.toFixed(2)}
                            </span>
                            <span className="font-bold text-[var(--navy)]">
                              Copay: ${childCalc.parent_copay.toFixed(2)}/mo
                            </span>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </fieldset>
            )}

            {/* SECTION 3: FAMILY SUBSIDY FALLBACK */}
            <fieldset className="space-y-3 rounded-lg border border-[var(--line)] p-3.5">
              <legend className="text-xs font-bold uppercase tracking-wider text-[var(--navy)] px-1">
                3. Family-Level Subsidy Preset (Fallback)
              </legend>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">
                  Family Childcare Subsidy Program
                </span>
                <select
                  value={draft.voucherProgram}
                  onChange={(e) => {
                    const nextProg = e.target.value as VoucherProgramType
                    const info = VOUCHER_PROGRAMS[nextProg]
                    setDraft({
                      ...draft,
                      voucherProgram: nextProg,
                      voucherProgramLabel: info?.defaultName || '',
                    })
                  }}
                  className="w-full rounded-md border border-[var(--line)] bg-white px-3 py-2 text-xs font-medium text-[var(--navy)]"
                >
                  {Object.entries(VOUCHER_PROGRAMS).map(([key, info]) => (
                    <option key={key} value={key}>
                      {info.label}
                    </option>
                  ))}
                </select>
              </label>

              {draft.voucherProgram !== 'none' && (
                <div className="grid gap-3 sm:grid-cols-2 pt-1">
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-slate-700">
                      Subsidy Case Reference #
                    </span>
                    <Input
                      value={draft.voucherCaseNumber || ''}
                      maxLength={60}
                      placeholder="e.g. EEC-94821"
                      onChange={(e) =>
                        setDraft({ ...draft, voucherCaseNumber: e.target.value })
                      }
                      className="text-xs font-mono"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-slate-700">
                      Monthly Subsidy Remittance ($/mo)
                    </span>
                    <Input
                      type="number"
                      min={0}
                      step="any"
                      value={draft.monthlyVoucherAmount || ''}
                      placeholder="e.g. 650"
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          monthlyVoucherAmount: Number(e.target.value) || 0,
                        })
                      }
                      className="text-xs"
                    />
                  </label>
                </div>
              )}
            </fieldset>

            {/* LIVE PREVIEW BOX */}
            <div className="rounded-lg border border-indigo-200 bg-indigo-50/50 p-3 space-y-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-900 flex items-center gap-1">
                <Receipt className="h-3 w-3 text-indigo-600" />
                Live Parent Copay Calculation Preview
              </span>
              <p className="text-xs text-indigo-950 font-mono">
                {draftBreakdown.breakdownText}
              </p>
              <div className="flex items-center justify-between pt-1 border-t border-indigo-200/60 text-xs">
                <span className="text-indigo-800 font-medium">Net Monthly Parent Copay:</span>
                <span className="text-sm font-bold text-indigo-950">
                  ${draftBreakdown.netParentDue.toLocaleString()} /month
                </span>
              </div>
            </div>

            {error && (
              <p role="alert" className="text-xs text-red-700">
                {error}
              </p>
            )}

            {savedNotice && (
              <p className="text-xs text-emerald-700 font-semibold flex items-center gap-1">
                <Check className="h-3.5 w-3.5" /> Billing profile saved.
              </p>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[var(--line)]">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onOpenChange(false)}
                disabled={busy}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={busy}
                className="bg-[var(--navy)] text-white hover:bg-[var(--navy-hover)]"
              >
                {busy ? 'Saving…' : 'Save Billing Profile'}
              </Button>
            </div>
          </form>
        )}

        {activeTab === 'credit' && (
          <div className="pt-2 space-y-3">
            <FamilyCreditCard key={family.id} operatorFamily={family} defaultCurrency={currency} />
          </div>
        )}

        {activeTab === 'pickup' && (
          <div className="pt-2 space-y-3">
            <div className="rounded-lg border border-[var(--line)] bg-slate-50/80 p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-[var(--navy)] flex items-center gap-1.5">
                  <UserCheck className="h-4 w-4 text-emerald-600" />
                  Secondary Guardian Pickup Authorization
                </span>
                <span className="inline-flex items-center rounded-full bg-emerald-100 text-emerald-800 px-2 py-0.5 text-[10px] font-bold border border-emerald-200">
                  Authorized Sign-out
                </span>
              </div>
              <p className="text-xs text-slate-600">
                {secondaryPickup.note || secondaryPickup.fallbackNote}
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-slate-700">
                <span className="font-semibold text-[var(--navy)]">{secondaryPickup.name}</span>
                {secondaryPickup.email && (
                  <span className="inline-flex items-center gap-1 text-slate-500">
                    <Mail className="h-3 w-3" />
                    {secondaryPickup.email}
                  </span>
                )}
                {secondaryPickup.phone && (
                  <span className="inline-flex items-center gap-1 text-slate-500">
                    <Phone className="h-3 w-3" />
                    {secondaryPickup.phone}
                  </span>
                )}
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
