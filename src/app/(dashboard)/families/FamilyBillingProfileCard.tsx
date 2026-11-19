'use client'

import { useEffect, useState } from 'react'
import {
  BadgePercent,
  Building2,
  CreditCard,
  Receipt,
  SlidersHorizontal,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  parseFamilyBillingProfile,
  SLIDING_SCALE_TIERS,
  VOUCHER_PROGRAMS,
} from '@/lib/family-billing-profile'
import { type FamilyView } from '@/lib/families'
import TuitionAndVoucherModal from './TuitionAndVoucherModal'

interface FamilyBillingProfileCardProps {
  family: FamilyView
  onUpdate?: (updated: FamilyView) => void
  currency?: string
}

type CreditAccount = {
  family_id: string
  currency: string
  credit_balance: number
}

const formatMoney = (amount: number, currency: string) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(amount)

export default function FamilyBillingProfileCard({
  family,
  onUpdate,
  currency = 'USD',
}: FamilyBillingProfileCardProps) {
  const [modalOpen, setModalOpen] = useState(false)
  const [creditAccounts, setCreditAccounts] = useState<CreditAccount[]>([])

  useEffect(() => {
    let active = true
    fetch(`/api/families/${family.id}/credit`, { cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => {
        if (active && Array.isArray(data.accounts)) {
          setCreditAccounts(data.accounts)
        }
      })
      .catch(() => {
        // Non-fatal
      })
    return () => {
      active = false
    }
  }, [family.id])

  const profile = parseFamilyBillingProfile(family.payment_split_notes, family.id)

  // Credit calculation
  const totalCredit = creditAccounts.reduce(
    (sum, a) => sum + Number(a.credit_balance || 0),
    0,
  )
  const creditText = creditAccounts.length
    ? formatMoney(totalCredit, creditAccounts[0]?.currency || currency)
    : formatMoney(0, currency)

  // Tier label
  const tierLabel =
    profile.slidingScaleMonthlyRate !== undefined
      ? `${formatMoney(profile.slidingScaleMonthlyRate, currency)}/mo`
      : SLIDING_SCALE_TIERS[profile.tier]?.label || 'Tier 1 (Full)'

  // Voucher label
  const childVoucherCount = family.children.filter(
    (c) => c.state_voucher_program && c.state_voucher_program !== 'none',
  ).length

  const voucherLabel =
    childVoucherCount > 0
      ? `${childVoucherCount} State Voucher${childVoucherCount === 1 ? '' : 's'}`
      : profile.voucherProgram !== 'none'
        ? VOUCHER_PROGRAMS[profile.voucherProgram]?.defaultCode || 'Voucher'
        : 'Private Pay'

  const hasDiscount =
    profile.slidingScaleMonthlyRate !== undefined || profile.tier !== 'tier_1_full'
  const hasVoucher =
    childVoucherCount > 0 || profile.voucherProgram !== 'none'

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[11px] border border-[var(--line)] bg-slate-50/70 px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold text-slate-500 uppercase tracking-wider flex items-center gap-1 text-[11px]">
            <Receipt className="h-3.5 w-3.5 text-slate-400" />
            Billing Profile
          </span>

          <span className="text-slate-300">·</span>

          <span className="inline-flex items-center gap-1 font-medium text-[var(--navy)]">
            <CreditCard className="h-3 w-3 text-slate-400" />
            Credit: <span className="font-mono font-semibold">{creditText}</span>
          </span>

          <span className="text-slate-300">·</span>

          <span
            className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium ${
              hasDiscount
                ? 'bg-purple-100 text-purple-800 border border-purple-200'
                : 'bg-white text-slate-700 border border-slate-200'
            }`}
          >
            <BadgePercent className="h-3 w-3" />
            {tierLabel}
          </span>

          <span className="text-slate-300">·</span>

          <span
            className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium ${
              hasVoucher
                ? 'bg-amber-100 text-amber-800 border border-amber-200'
                : 'bg-white text-slate-700 border border-slate-200'
            }`}
          >
            <Building2 className="h-3 w-3" />
            {voucherLabel}
          </span>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setModalOpen(true)}
          className="h-7 text-xs flex items-center gap-1.5 text-slate-700 hover:text-[var(--navy)] bg-white"
        >
          <SlidersHorizontal className="h-3 w-3" />
          Configure Billing & Vouchers
        </Button>
      </div>

      <TuitionAndVoucherModal
        family={family}
        open={modalOpen}
        onOpenChange={setModalOpen}
        onUpdate={onUpdate}
        currency={currency}
      />
    </>
  )
}
