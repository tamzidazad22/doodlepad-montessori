/**
 * Persistent Family Sliding-Scale & State Voucher Profiles
 * 
 * Manages saved billing configurations per family so operators (Ed Stanford @ Sage Montessori,
 * Katelynn Stone @ Everroot) don't have to manually re-type sliding-scale discounts
 * or MA EEC / FL Step Up voucher remittance amounts every month.
 */

import {
  calculateTuitionBreakdown,
  type TuitionCalculationParams,
  type TuitionCalculationResult,
} from '@/lib/billing'

export type SlidingTier = 'tier_1_full' | 'tier_2' | 'tier_3' | 'tier_4' | 'custom'

export type VoucherProgramType =
  | 'none'
  | 'ma_eec'
  | 'fl_step_up_pep'
  | 'fl_fes_ua'
  | 'private_scholarship'
  | 'custom'

export interface FamilyBillingProfile {
  familyId?: string
  tier: SlidingTier
  tierLabel?: string
  discountPercent?: number
  discountAmount?: number
  slidingScaleMonthlyRate?: number
  voucherProgram: VoucherProgramType
  voucherProgramLabel?: string
  voucherCaseNumber?: string
  monthlyVoucherAmount?: number
  currency?: string
  notes?: string
  updatedAt?: string
}

export const SLIDING_SCALE_TIERS: Record<
  SlidingTier,
  { label: string; defaultDiscountPercent: number; description: string }
> = {
  tier_1_full: {
    label: 'Tier 1 - Full Tuition (Standard)',
    defaultDiscountPercent: 0,
    description: 'Standard full-price tuition with no sliding-scale reduction.',
  },
  tier_2: {
    label: 'Tier 2 - Indexed Aid (25% off)',
    defaultDiscountPercent: 25,
    description: '25% sliding-scale aid for families with moderate financial need.',
  },
  tier_3: {
    label: 'Tier 3 - Indexed Aid (50% off)',
    defaultDiscountPercent: 50,
    description: '50% sliding-scale aid for families with significant financial need.',
  },
  tier_4: {
    label: 'Tier 4 - Maximum Aid (75% off)',
    defaultDiscountPercent: 75,
    description: '75% sliding-scale aid for families with maximum financial need.',
  },
  custom: {
    label: 'Custom Tier / Flat Aid',
    defaultDiscountPercent: 0,
    description: 'Custom percentage discount or flat monthly dollar adjustment.',
  },
}

export const VOUCHER_PROGRAMS: Record<
  VoucherProgramType,
  { label: string; defaultName: string; defaultCode: string; description: string }
> = {
  none: {
    label: 'None / Private Pay Only',
    defaultName: '',
    defaultCode: 'NONE',
    description: 'Family pays private parent copay with no state or scholarship subsidies.',
  },
  ma_eec: {
    label: 'Massachusetts EEC State Childcare Voucher',
    defaultName: 'Massachusetts EEC State Childcare Voucher',
    defaultCode: 'MA-EEC',
    description: 'Massachusetts Department of Early Education and Care direct subsidy.',
  },
  fl_step_up_pep: {
    label: 'Florida Step Up / PEP Scholarship',
    defaultName: 'Florida Step Up / PEP Scholarship',
    defaultCode: 'FL-PEP',
    description: 'Florida Personalized Education Program (PEP) ESA scholarship remittance.',
  },
  fl_fes_ua: {
    label: 'Florida FES-UA Unique Abilities Scholarship',
    defaultName: 'Florida FES-UA Unique Abilities Scholarship',
    defaultCode: 'FL-FES-UA',
    description: 'Florida Family Empowerment Scholarship for Students with Unique Abilities.',
  },
  private_scholarship: {
    label: 'Private Foundation Scholarship',
    defaultName: 'Private Foundation Scholarship',
    defaultCode: 'SCHOLARSHIP',
    description: 'Third-party foundation grant, endowment, or institutional aid.',
  },
  custom: {
    label: 'Custom State Voucher / Subsidy',
    defaultName: 'State Voucher Remittance',
    defaultCode: 'VOUCHER',
    description: 'Other municipal, state, or regional education subsidy program.',
  },
}

/**
 * Returns a clean default billing profile (Tier 1 Full tuition, no voucher).
 */
export function getDefaultBillingProfile(familyId?: string): FamilyBillingProfile {
  return {
    familyId,
    tier: 'tier_1_full',
    tierLabel: SLIDING_SCALE_TIERS.tier_1_full.label,
    discountPercent: 0,
    discountAmount: 0,
    voucherProgram: 'none',
    voucherProgramLabel: '',
    voucherCaseNumber: '',
    monthlyVoucherAmount: 0,
    currency: 'USD',
    notes: '',
  }
}

const PROFILE_TAG = '[BILLING_PROFILE]:'

function monthlyRate(value: unknown) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0 || value >= 1_000_000) return undefined
  return Math.round(value * 100) / 100 || undefined
}

/**
 * Serializes a FamilyBillingProfile to a safe string suitable for storing
 * in `payment_split_notes` or family metadata.
 */
export function serializeFamilyBillingProfile(profile: FamilyBillingProfile): string {
  const clean: FamilyBillingProfile = {
    familyId: profile.familyId,
    tier: profile.tier || 'tier_1_full',
    tierLabel: profile.tierLabel || SLIDING_SCALE_TIERS[profile.tier || 'tier_1_full']?.label,
    discountPercent: Number(profile.discountPercent) || 0,
    discountAmount: Number(profile.discountAmount) || 0,
    slidingScaleMonthlyRate: monthlyRate(profile.slidingScaleMonthlyRate),
    voucherProgram: profile.voucherProgram || 'none',
    voucherProgramLabel:
      profile.voucherProgramLabel || VOUCHER_PROGRAMS[profile.voucherProgram || 'none']?.defaultName || '',
    voucherCaseNumber: (profile.voucherCaseNumber || '').trim(),
    monthlyVoucherAmount: Number(profile.monthlyVoucherAmount) || 0,
    currency: (profile.currency || 'USD').toUpperCase(),
    notes: (profile.notes || '').trim(),
    updatedAt: new Date().toISOString(),
  }

  return `${PROFILE_TAG}${JSON.stringify(clean)}`
}

/**
 * Parses a FamilyBillingProfile from string (JSON, tagged envelope, or legacy plain text).
 * Never throws; returns sensible defaults on null or corrupted input.
 */
export function parseFamilyBillingProfile(
  raw: string | null | undefined,
  familyId?: string
): FamilyBillingProfile {
  const fallback = getDefaultBillingProfile(familyId)
  if (!raw || typeof raw !== 'string') return fallback

  const trimmed = raw.trim()
  if (!trimmed) return fallback

  let jsonStr = trimmed
  if (trimmed.startsWith(PROFILE_TAG)) {
    jsonStr = trimmed.slice(PROFILE_TAG.length).trim()
  }

  try {
    const parsed = JSON.parse(jsonStr)
    if (parsed && typeof parsed === 'object') {
      const tier = (parsed.tier in SLIDING_SCALE_TIERS ? parsed.tier : 'tier_1_full') as SlidingTier
      const voucherProgram = (
        parsed.voucherProgram in VOUCHER_PROGRAMS ? parsed.voucherProgram : 'none'
      ) as VoucherProgramType

      const tierPreset = SLIDING_SCALE_TIERS[tier]
      const discountPercent =
        parsed.discountPercent !== undefined && parsed.discountPercent !== null
          ? Number(parsed.discountPercent)
          : tierPreset.defaultDiscountPercent

      return {
        familyId: parsed.familyId || familyId,
        tier,
        tierLabel: parsed.tierLabel || tierPreset.label,
        discountPercent: isNaN(discountPercent) ? 0 : discountPercent,
        discountAmount: Number(parsed.discountAmount) || 0,
        slidingScaleMonthlyRate: monthlyRate(parsed.slidingScaleMonthlyRate),
        voucherProgram,
        voucherProgramLabel:
          parsed.voucherProgramLabel || VOUCHER_PROGRAMS[voucherProgram]?.defaultName || '',
        voucherCaseNumber: typeof parsed.voucherCaseNumber === 'string' ? parsed.voucherCaseNumber : '',
        monthlyVoucherAmount: Number(parsed.monthlyVoucherAmount) || 0,
        currency: (parsed.currency || 'USD').toUpperCase(),
        notes: typeof parsed.notes === 'string' ? parsed.notes : '',
        updatedAt: parsed.updatedAt || undefined,
      }
    }
  } catch {
    // If not JSON, it might be a legacy text note in payment_split_notes
    // Return default profile with preserved notes
    return {
      ...fallback,
      notes: trimmed,
    }
  }

  return fallback
}

export interface CalculateFamilyNetTuitionOptions {
  profile: FamilyBillingProfile
  baseTuitionPerChild?: number
  activeChildCount?: number
  totalBaseTuition?: number
  period?: 'monthly' | 'annual' | 'term' | 'one_time'
  currency?: string
}

export interface FamilyNetTuitionResult {
  baseTuition: number
  discountAmount: number
  voucherAmount: number
  netParentDue: number
  currency: string
  breakdownText: string
  calculationResult: TuitionCalculationResult
}

/**
 * Computes net monthly parent tuition using `calculateTuitionBreakdown` from `@/lib/billing`.
 * Combines sliding-scale discount percentage/amount with third-party state voucher deductions.
 */
export function calculateFamilyNetTuition(
  options: CalculateFamilyNetTuitionOptions
): FamilyNetTuitionResult {
  const {
    profile,
    baseTuitionPerChild = 1200,
    activeChildCount = 1,
    totalBaseTuition,
    period = 'monthly',
    currency = 'USD',
  } = options

  const agreedRate = period === 'monthly' ? monthlyRate(profile.slidingScaleMonthlyRate) : undefined
  const base = agreedRate ?? (
    totalBaseTuition !== undefined
      ? Math.max(0, Number(totalBaseTuition) || 0)
      : Math.max(0, (Number(baseTuitionPerChild) || 0) * Math.max(1, activeChildCount))
  )

  const tier = profile.tier || 'tier_1_full'
  const isSlidingScale = agreedRate === undefined && tier !== 'tier_1_full'

  let discountPercent = 0
  if (isSlidingScale) {
    if (profile.discountPercent !== undefined && profile.discountPercent > 0) {
      discountPercent = profile.discountPercent
    } else {
      discountPercent = SLIDING_SCALE_TIERS[tier]?.defaultDiscountPercent || 0
    }
  }

  const discountAmount = agreedRate === undefined ? profile.discountAmount || 0 : 0

  const hasVoucher = profile.voucherProgram && profile.voucherProgram !== 'none'
  const voucherAmount = hasVoucher ? Number(profile.monthlyVoucherAmount) || 0 : 0

  const params: TuitionCalculationParams = {
    baseTuition: base,
    period,
    discountType: isSlidingScale ? 'sliding_scale' : 'none',
    discountLabel: profile.tierLabel || SLIDING_SCALE_TIERS[tier]?.label,
    discountPercent: discountPercent > 0 ? discountPercent : undefined,
    discountAmount: discountPercent === 0 && discountAmount > 0 ? discountAmount : undefined,
    voucherProgram: hasVoucher ? profile.voucherProgram : 'none',
    voucherName:
      profile.voucherProgramLabel ||
      (hasVoucher ? VOUCHER_PROGRAMS[profile.voucherProgram]?.defaultName : undefined),
    voucherReference: hasVoucher ? profile.voucherCaseNumber : undefined,
    voucherAmount: voucherAmount > 0 ? voucherAmount : undefined,
  }

  const calculationResult = calculateTuitionBreakdown(params)

  return {
    baseTuition: calculationResult.baseAmount,
    discountAmount: calculationResult.discountDeduction,
    voucherAmount: calculationResult.voucherDeduction,
    netParentDue: calculationResult.finalAmount,
    currency: currency.toUpperCase(),
    breakdownText: calculationResult.breakdownText,
    calculationResult,
  }
}
