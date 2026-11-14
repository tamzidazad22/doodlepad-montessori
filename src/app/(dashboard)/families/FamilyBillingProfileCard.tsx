'use client'

import { useState } from 'react'
import {
  BadgePercent,
  Building2,
  Check,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Edit2,
  FileCheck,
  HelpCircle,
  Receipt,
  ShieldCheck,
  Phone,
  Mail,
} from 'lucide-react'
import { formatSecondaryGuardianPickup } from '@/lib/operations-command'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  parseFamilyBillingProfile,
  serializeFamilyBillingProfile,
  calculateFamilyNetTuition,
  SLIDING_SCALE_TIERS,
  VOUCHER_PROGRAMS,
  type FamilyBillingProfile,
  type SlidingTier,
  type VoucherProgramType,
} from '@/lib/family-billing-profile'
import { activeChildren, type FamilyView } from '@/lib/families'

interface FamilyBillingProfileCardProps {
  family: FamilyView
  onUpdate?: (updated: FamilyView) => void
  currency?: string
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

  // Current saved profile
  const profile = parseFamilyBillingProfile(family.payment_split_notes, family.id)

  // Draft profile for editing
  const [draft, setDraft] = useState<FamilyBillingProfile>(profile)

  const childCount = Math.max(1, activeChildren(family).length)

  // Live breakdown of current saved profile
  const savedBreakdown = calculateFamilyNetTuition({
    profile,
    activeChildCount: childCount,
    currency,
  })

  // Live breakdown of draft profile
  const draftBreakdown = calculateFamilyNetTuition({
    profile: draft,
    activeChildCount: childCount,
    currency,
  })

  const openEditor = () => {
    setDraft(parseFamilyBillingProfile(family.payment_split_notes, family.id))
    setError('')
    setSavedNotice(false)
    setEditing(true)
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const serialized = serializeFamilyBillingProfile(draft)
      const res = await fetch(`/api/families/${family.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ payment_split_notes: serialized }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.family) {
        setError(data.error || 'Failed to save billing profile.')
        return
      }
      onUpdate?.(data.family)
      setEditing(false)
      setSavedNotice(true)
      setTimeout(() => setSavedNotice(false), 3000)
    } catch {
      setError('Connection error saving billing profile. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  const hasSlidingDiscount = profile.tier !== 'tier_1_full'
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
              Tuition Tier & State Voucher Profile
            </h4>
            <p className="text-[11px] text-slate-500">
              Persistent sliding scale & monthly voucher subsidy presets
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
            Configure Tier & Vouchers
          </Button>
        </div>
      </div>

      {/* Main Badges & Summary */}
      <div className="grid gap-3 sm:grid-cols-2">
        {/* Tier Card */}
        <div className="rounded-lg border border-[var(--line)] bg-slate-50/70 p-3 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider flex items-center gap-1">
              <BadgePercent className="h-3 w-3 text-slate-400" />
              Sliding-Scale Tier
            </span>
            <span
              className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold ${
                hasSlidingDiscount
                  ? 'bg-purple-100 text-purple-800 border border-purple-200'
                  : 'bg-slate-200/80 text-slate-700'
              }`}
            >
              {SLIDING_SCALE_TIERS[profile.tier]?.label || 'Tier 1 - Full'}
            </span>
          </div>
          <p className="text-xs text-slate-600">
            {SLIDING_SCALE_TIERS[profile.tier]?.description ||
              'Standard full-price tuition.'}
          </p>
          {profile.discountPercent ? (
            <p className="text-[11px] font-semibold text-purple-700">
              Effective discount: {profile.discountPercent}% off
            </p>
          ) : profile.discountAmount ? (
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
              Voucher / Subsidy Program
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
              Family pays full private copay; no third-party state or scholarship subsidies.
            </p>
          )}
        </div>
      </div>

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
        <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-[var(--navy)]">
              <Receipt className="h-5 w-5 text-emerald-600" />
              Configure Tuition Tier & State Voucher Profile
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleSave} className="space-y-4 pt-1">
            <p className="text-xs text-slate-500">
              Pre-populate recurring tuition and invoice splits for {family.name} so you never
              have to re-type sliding-scale percentages or state agency voucher amounts.
            </p>

            {/* SECTION 1: SLIDING SCALE TIER */}
            <fieldset className="space-y-2 rounded-lg border border-[var(--line)] p-3.5">
              <legend className="text-xs font-bold uppercase tracking-wider text-[var(--navy)] px-1">
                1. Tuition Tier & Sliding Scale
              </legend>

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
                      placeholder="e.g. 35"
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
                      Or Flat Dollar Reduction ($/mo)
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
            </fieldset>

            {/* SECTION 2: STATE VOUCHER & SUBSIDIES */}
            <fieldset className="space-y-3 rounded-lg border border-[var(--line)] p-3.5">
              <legend className="text-xs font-bold uppercase tracking-wider text-[var(--navy)] px-1">
                2. State Voucher & Scholarship Remittance
              </legend>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">
                  Voucher / Subsidy Program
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
