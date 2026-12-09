/**
 * Live family tuition preview for the "Plans & Vouchers" editor.
 *
 * The preview must reflect the *draft* the operator is editing: per-child plans,
 * sibling discounts and state vouchers, plus the family-level sliding tier and
 * voucher preset. Previously only the family-level draft was used, so adding a
 * child voucher or discount never moved the preview.
 */

import {
  calculateFamilyNetTuition,
  type FamilyBillingProfile,
  type FamilyNetTuitionResult,
} from '@/lib/family-billing-profile'
import { calculateTuitionBreakdown } from '@/lib/tuition-plans'

export interface DraftChildTuition {
  /** Monthly plan amount; 0 or undefined when no plan is assigned yet. */
  planAmount?: number
  siblingDiscountPct?: number
  stateVoucherAmount?: number
}

export function calculateFamilyDraftTuition(options: {
  profile: FamilyBillingProfile
  children: DraftChildTuition[]
  activeChildCount: number
  currency?: string
}): FamilyNetTuitionResult {
  const { profile, children, activeChildCount, currency } = options
  const planned = children.filter((c) => Number(c.planAmount) > 0)

  // No plans assigned: keep the legacy estimate based on the family-level profile.
  if (profile.slidingScaleMonthlyRate !== undefined || planned.length === 0) {
    return calculateFamilyNetTuition({ profile, activeChildCount, currency })
  }

  let gross = 0
  let childDiscounts = 0
  let childVouchers = 0
  let childNet = 0
  for (const child of planned) {
    const b = calculateTuitionBreakdown({
      grossAmount: Number(child.planAmount),
      siblingDiscountPct: child.siblingDiscountPct,
      stateVoucherAmount: child.stateVoucherAmount,
    })
    gross += b.gross_amount
    childDiscounts += b.sibling_discount_amount
    childVouchers += b.voucher_covered_amount
    childNet += b.parent_copay
  }

  const family = calculateFamilyNetTuition({
    profile,
    totalBaseTuition: childNet,
    currency,
  })

  const round = (n: number) => Math.round(n * 100) / 100
  const parts = [`Plan tuition: $${round(gross).toFixed(2)}`]
  if (childDiscounts > 0) parts.push(`Sibling discounts: -$${round(childDiscounts).toFixed(2)}`)
  if (childVouchers > 0) parts.push(`Child vouchers: -$${round(childVouchers).toFixed(2)}`)
  if (family.discountAmount > 0) parts.push(`Family aid: -$${family.discountAmount.toFixed(2)}`)
  if (family.voucherAmount > 0) parts.push(`Family voucher: -$${family.voucherAmount.toFixed(2)}`)
  parts.push(`Net: $${family.netParentDue.toFixed(2)}`)

  return {
    baseTuition: round(gross),
    discountAmount: round(childDiscounts + family.discountAmount),
    voucherAmount: round(childVouchers + family.voucherAmount),
    netParentDue: family.netParentDue,
    currency: family.currency,
    breakdownText: parts.join(' | '),
    calculationResult: family.calculationResult,
  }
}
