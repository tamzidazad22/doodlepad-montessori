'use client'

import { useEffect, useState } from 'react'
import {
  BadgePercent,
  Building2,
  Check,
  CreditCard,
  Edit2,
  GraduationCap,
  HelpCircle,
  Receipt,
  ShieldCheck,
  Phone,
  Mail,
  UserCheck,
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
  STATE_VOUCHER_PROGRAMS,
  calculateTuitionBreakdown,
  type TuitionPlan,
} from '@/lib/tuition-plans'

interface FamilyBillingProfileCardProps {
  family: FamilyView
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

export default function FamilyBillingProfileCard({
  family,
  onUpdate,
  currency = 'USD',
}: FamilyBillingProfileCardProps) {
  const [editing, setEditing] = useState(false)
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

  const childCount = Math.max(1, activeChildren(family).length)

  const planAmountFor = (planId: string | null | undefined) =>
    availablePlans.find((p) => p.id === planId)?.amount || 0

  // Live breakdown of current saved profile (including saved per-child plans/vouchers)
  const savedBreakdown = calculateFamilyDraftTuition({
    profile,
    activeChildCount: childCount,
    currency,
    children: activeChildren(family).map((c) => ({
      planAmount: planAmountFor(c.tuition_plan_id),
      siblingDiscountPct: Number(c.sibling_discount_pct || 0),
      stateVoucherAmount: Number(c.state_voucher_amount || 0),
    })),
  })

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

  const openEditor = () => {
    setDraft(parseFamilyBillingProfile(family.payment_split_notes, family.id))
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
    setEditing(true)
  }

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

      // 2. Save each child's tuition plan and state voucher settings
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
      setEditing(false)
      setSavedNotice(true)
      setTimeout(() => setSavedNotice(false), 3000)
    } catch {
      setError('Connection error saving billing profile. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  const customRate = profile.slidingScaleMonthlyRate
  const hasSlidingDiscount = customRate === undefined && profile.tier !== 'tier_1_full'
  const hasVoucher = profile.voucherProgram !== 'none'

  const secondaryPickup = formatSecondaryGuardianPickup({
    secondary_parent_name: family.secondary_parent_name,
    secondary_guardian_name: family.secondary_guardian_name,
    secondary_parent_email: family.secondary_parent_email,
    secondary_guardian_email: family.secondary_guardian_email,
    secondary_parent_phone: family.secondary_parent_phone,
    secondary_guardian_phone: family.secondary_guardian_phone,
  })

  return (
    <div className="rounded-[13px] border border-[var(--line)] bg-white p-4 shadow-xs space-y-3.5">
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] pb-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200">
            <Receipt className="h-4 w-4" />
          </div>
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--navy)]">
              Tuition Plans & State Voucher Profile
            </h4>
            <p className="text-[11px] text-slate-500">
              Multi-tier pod tuition, sibling discounts & state voucher reconciliations
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {savedNotice && (
            <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">
              <Check className="h-3 w-3" /> Saved
            </span>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={openEditor}
            className="h-7 text-xs flex items-center gap-1.5 text-slate-700 hover:text-[var(--navy)]"
          >
            <Edit2 className="h-3 w-3" />
            Configure Plans & Vouchers
          </Button>
        </div>
      </div>

      <FamilyCreditCard key={family.id} operatorFamily={family} defaultCurrency={currency} />

      {/* Main Badges & Summary */}
      <div className="grid gap-3 sm:grid-cols-2">
        {/* Tier Card */}
        <div className="rounded-lg border border-[var(--line)] bg-slate-50/70 p-3 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider flex items-center gap-1">
              <BadgePercent className="h-3 w-3 text-slate-400" />
              {customRate === undefined ? 'Sliding-scale tier' : 'Sliding scale monthly tuition rate'}
            </span>
            <span
              className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold ${
                hasSlidingDiscount
                  ? 'bg-purple-100 text-purple-800 border border-purple-200'
                  : 'bg-slate-200/80 text-slate-700'
              }`}
            >
              {customRate === undefined
                ? SLIDING_SCALE_TIERS[profile.tier]?.label || 'Tier 1 - Full'
                : `${new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(customRate)}/month`}
            </span>
          </div>
          <p className="text-xs text-slate-600">
            {customRate === undefined
              ? SLIDING_SCALE_TIERS[profile.tier]?.description || 'Standard full-price tuition.'
              : 'Monthly tuition for the whole family.'}
          </p>
          {hasSlidingDiscount && profile.discountPercent ? (
            <p className="text-[11px] font-semibold text-purple-700">
              Effective discount: {profile.discountPercent}% off
            </p>
          ) : hasSlidingDiscount && profile.discountAmount ? (
            <p className="text-[11px] font-semibold text-purple-700">
              Flat discount: ${profile.discountAmount}/month off
            </p>
          ) : null}
        </div>

        {/* Voucher Subsidy Card */}
        <div className="rounded-lg border border-[var(--line)] bg-slate-50/70 p-3 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider flex items-center gap-1">
              <Building2 className="h-3 w-3 text-slate-400" />
              Family Voucher Preset
            </span>
            <span
              className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold ${
                hasVoucher
                  ? 'bg-amber-100 text-amber-800 border border-amber-200'
                  : 'bg-slate-200/80 text-slate-700'
              }`}
            >
              {hasVoucher
                ? VOUCHER_PROGRAMS[profile.voucherProgram]?.defaultCode || 'VOUCHER'
                : 'None (Private Pay)'}
            </span>
          </div>
          {hasVoucher ? (
            <div className="space-y-0.5 text-xs text-slate-700">
              <p className="font-semibold text-[var(--navy)]">
                {profile.voucherProgramLabel ||
                  VOUCHER_PROGRAMS[profile.voucherProgram]?.label}
              </p>
              {profile.voucherCaseNumber && (
                <p className="text-[11px] text-slate-500">
                  Case / Ref #{' '}
                  <span className="font-mono font-medium text-slate-800">
                    {profile.voucherCaseNumber}
                  </span>
                </p>
              )}
              {profile.monthlyVoucherAmount ? (
                <p className="text-[11px] font-bold text-amber-800">
                  ${profile.monthlyVoucherAmount.toLocaleString()}/month direct remittance
                </p>
              ) : null}
            </div>
          ) : (
            <p className="text-xs text-slate-500">
              Family default pays private copay; per-child vouchers can be assigned below.
            </p>
          )}
        </div>
      </div>

      {/* Per-Child Assigned Tuition Plans & Voucher Subsidies */}
      {family.children.length > 0 && (
        <div className="rounded-lg border border-[var(--line)] bg-white p-3 space-y-2">
          <div className="flex items-center justify-between border-b border-[var(--line)] pb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--navy)] flex items-center gap-1.5">
              <GraduationCap className="h-3.5 w-3.5 text-slate-500" />
              Enrolled Children Tuition Plans & Voucher Allocations
            </span>
            <span className="text-[11px] text-slate-500">
              {family.children.length} child{family.children.length === 1 ? '' : 'ren'}
            </span>
          </div>

          <div className="divide-y divide-[var(--line)]">
            {family.children.map((child) => {
              const assignedPlan = availablePlans.find((p) => p.id === child.tuition_plan_id)
              const planName = assignedPlan ? assignedPlan.name : 'Unassigned (Ad-hoc)'
              const planAmount = assignedPlan ? assignedPlan.amount : 0
              const voucherOption = STATE_VOUCHER_PROGRAMS.find(
                (p) => p.value === child.state_voucher_program,
              )
              const voucherLabel =
                voucherOption && voucherOption.value !== 'none'
                  ? voucherOption.label
                  : child.state_voucher_program && child.state_voucher_program !== 'none'
                    ? child.state_voucher_program
                    : 'Private Pay (No Voucher)'

              const childBreakdown = calculateTuitionBreakdown({
                grossAmount: planAmount,
                siblingDiscountPct: child.sibling_discount_pct || 0,
                stateVoucherAmount: child.state_voucher_amount || 0,
              })

              return (
                <div key={child.id} className="py-2.5 first:pt-1 last:pb-1 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-[var(--navy)]">{childName(child)}</span>
                      {child.grade_level && (
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">
                          {child.grade_level}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Plan: <span className="font-semibold text-slate-700">{planName}</span>
                      {assignedPlan && ` ($${assignedPlan.amount.toFixed(2)}/mo • ${assignedPlan.schedule_days} days)`}
                    </p>
                    {child.state_voucher_program && child.state_voucher_program !== 'none' && (
                      <p className="text-[11px] text-emerald-800 font-medium">
                        State Voucher: {voucherLabel}{' '}
                        {child.state_voucher_id && `(Ref: ${child.state_voucher_id})`}
                        {child.state_voucher_amount ? ` -$${child.state_voucher_amount.toFixed(2)}/mo` : ''}
                      </p>
                    )}
                  </div>

                  <div className="text-right">
                    <span className="text-xs font-bold text-[var(--navy)]">
                      ${childBreakdown.parent_copay.toFixed(2)}
                    </span>
                    <span className="text-[11px] text-slate-500"> /mo copay</span>
                    {child.sibling_discount_pct ? (
                      <p className="text-[10px] text-purple-700 font-medium">
                        {child.sibling_discount_pct}% sibling discount applied
                      </p>
                    ) : null}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Net Copay Computation Bar */}
      <div className="rounded-lg border border-emerald-100 bg-emerald-50/40 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-0.5">
            <div className="flex items-center gap-1.5">
              <CreditCard className="h-3.5 w-3.5 text-emerald-700" />
              <span className="text-xs font-semibold text-[var(--navy)]">
                Estimated Monthly Parent Due ({childCount} student{childCount === 1 ? '' : 's'})
              </span>
            </div>
            <p className="text-[11px] text-slate-500 font-mono">
              {savedBreakdown.breakdownText}
            </p>
          </div>

          <div className="text-right">
            <span className="text-lg font-bold text-emerald-800">
              ${savedBreakdown.netParentDue.toLocaleString()}
            </span>
            <span className="text-xs text-slate-500"> /month</span>
          </div>
        </div>
      </div>

      {/* Household 360 & Authorized Pickup Display */}
      <div className="rounded-lg border border-[var(--line)] bg-slate-50/70 p-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-[var(--navy)]" />
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--navy)]">
              Authorized Pickup & Secondary Guardian
            </span>
          </div>
          {secondaryPickup.hasSecondary ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 border border-emerald-200">
              <ShieldCheck className="h-3 w-3 text-emerald-600" />
              Authorized for Pickup
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800 border border-amber-200">
              Contact Pending
            </span>
          )}
        </div>

        {secondaryPickup.hasSecondary ? (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700">
            <div>
              <p className="font-semibold text-[var(--navy)]">{secondaryPickup.name}</p>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
              {secondaryPickup.phone && (
                <span className="inline-flex items-center gap-1 text-slate-700">
                  <Phone className="h-3 w-3 text-slate-400" />
                  {secondaryPickup.phone}
                </span>
              )}
              {secondaryPickup.email && (
                <span className="inline-flex items-center gap-1 text-slate-700">
                  <Mail className="h-3 w-3 text-slate-400" />
                  {secondaryPickup.email}
                </span>
              )}
            </div>
          </div>
        ) : (
          <p className="text-xs text-slate-500 italic">
            No secondary pickup guardian on file. Add secondary contact.
          </p>
        )}
      </div>

      {/* Edit Profile Modal Dialog */}
      <Dialog open={editing} onOpenChange={setEditing}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-[var(--navy)]">
              <Receipt className="h-5 w-5 text-emerald-600" />
              Configure Tuition Plans & State Voucher Profile
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleSave} className="space-y-4 pt-1">
            <p className="text-xs text-slate-500">
              Pre-populate recurring tuition and state voucher allocations for {family.name} so you never
              have to manually re-type sliding-scale percentages or state agency voucher amounts.
            </p>

            {/* SECTION 1: SLIDING SCALE TIER */}
            <fieldset className="space-y-2 rounded-lg border border-[var(--line)] p-3.5">
              <legend className="text-xs font-bold uppercase tracking-wider text-[var(--navy)] px-1">
                1. Tuition Tier & Sliding Scale
              </legend>
              <label className="block space-y-1 text-xs font-semibold text-slate-700">
                <span>Sliding scale monthly tuition rate ({currency})</span>
                <Input
                  type="number"
                  min="0.01"
                  max="999999.99"
                  step="0.01"
                  placeholder="Leave blank to use tuition tiers"
                  value={draft.slidingScaleMonthlyRate ?? ''}
                  onChange={(e) => setDraft({
                    ...draft,
                    slidingScaleMonthlyRate: e.target.value === '' ? undefined : e.target.valueAsNumber,
                  })}
                />
              </label>
              {draft.slidingScaleMonthlyRate === undefined && (
                <div className="space-y-2">
                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-slate-700">Tuition Tier Preset</span>
                    <select
                      value={draft.tier}
                      onChange={(e) => {
                        const nextTier = e.target.value as SlidingTier
                        const preset = SLIDING_SCALE_TIERS[nextTier]
                        setDraft({
                          ...draft,
                          tier: nextTier,
                          tierLabel: preset?.label,
                          discountPercent: preset?.defaultDiscountPercent ?? 0,
                        })
                      }}
                      className="w-full rounded-md border border-[var(--line)] bg-white px-3 py-2 text-xs font-medium text-[var(--navy)]"
                    >
                      {Object.entries(SLIDING_SCALE_TIERS).map(([key, info]) => (
                        <option key={key} value={key}>
                          {info.label}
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
                  2. Child Tuition Plans & State Voucher Allocations
                </legend>

                <p className="text-xs text-slate-500">
                  Assign each child to a micro-school pod plan (5-Day, 3-Day, 2-Day) and specify state voucher details.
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
                              State Voucher Program
                            </span>
                            <select
                              value={cd.state_voucher_program}
                              onChange={(e) => updateChild({ state_voucher_program: e.target.value })}
                              className="w-full rounded-md border border-[var(--line)] bg-white px-2.5 py-1.5 text-xs font-medium text-[var(--navy)]"
                            >
                              {STATE_VOUCHER_PROGRAMS.map((vp) => (
                                <option key={vp.value} value={vp.value}>
                                  {vp.label}
                                </option>
                              ))}
                            </select>
                          </label>

                          <label className="block space-y-1">
                            <span className="text-xs font-semibold text-slate-700">
                              Voucher Case / ID #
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
                              {childCalc.sibling_discount_amount.toFixed(2)} - Voucher $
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

            {/* SECTION 3: FAMILY VOUCHER FALLBACK */}
            <fieldset className="space-y-3 rounded-lg border border-[var(--line)] p-3.5">
              <legend className="text-xs font-bold uppercase tracking-wider text-[var(--navy)] px-1">
                3. Family-Level Voucher Preset (Fallback)
              </legend>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">
                  Family Voucher / Subsidy Program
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
                      Voucher / Case Reference #
                    </span>
                    <Input
                      value={draft.voucherCaseNumber || ''}
                      maxLength={60}
                      placeholder="e.g. EEC-94821 or PEP-2026-04"
                      onChange={(e) =>
                        setDraft({ ...draft, voucherCaseNumber: e.target.value })
                      }
                      className="text-xs font-mono"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-slate-700">
                      Monthly Voucher Remittance ($/mo)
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

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setEditing(false)}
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
        </DialogContent>
      </Dialog>
    </div>
  )
}
