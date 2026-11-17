import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { loadTypescript } from './helpers/load-typescript.mjs'

const file = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url))
const billing = loadTypescript(file('src/lib/billing.ts'))
const fbp = loadTypescript(file('src/lib/family-billing-profile.ts'), {
  '@/lib/billing': billing,
})

test('getDefaultBillingProfile returns default Tier 1 Full Tuition with no vouchers', () => {
  const profile = fbp.getDefaultBillingProfile('fam-123')
  assert.equal(profile.familyId, 'fam-123')
  assert.equal(profile.tier, 'tier_1_full')
  assert.equal(profile.discountPercent, 0)
  assert.equal(profile.voucherProgram, 'none')
  assert.equal(profile.monthlyVoucherAmount, 0)
})

test('serializeFamilyBillingProfile and parseFamilyBillingProfile roundtrip cleanly', () => {
  const original = {
    familyId: 'fam-everroot-1',
    tier: 'tier_2',
    tierLabel: 'Tier 2 - Indexed Aid (25% off)',
    discountPercent: 25,
    discountAmount: 0,
    voucherProgram: 'ma_eec',
    voucherProgramLabel: 'Massachusetts EEC State Childcare Voucher',
    voucherCaseNumber: 'EEC-2026-88',
    monthlyVoucherAmount: 650,
    currency: 'USD',
    notes: 'Approved for FY26 EEC Childcare Subsidy',
  }

  const serialized = fbp.serializeFamilyBillingProfile(original)
  assert.match(serialized, /^\[BILLING_PROFILE\]:/)

  const parsed = fbp.parseFamilyBillingProfile(serialized, 'fam-everroot-1')
  assert.equal(parsed.tier, 'tier_2')
  assert.equal(parsed.discountPercent, 25)
  assert.equal(parsed.voucherProgram, 'ma_eec')
  assert.equal(parsed.voucherCaseNumber, 'EEC-2026-88')
  assert.equal(parsed.monthlyVoucherAmount, 650)
  assert.equal(parsed.notes, 'Approved for FY26 EEC Childcare Subsidy')
})

test('parseFamilyBillingProfile handles null, undefined, empty, or legacy text notes safely', () => {
  // Null / empty
  const fromNull = fbp.parseFamilyBillingProfile(null, 'f-0')
  assert.equal(fromNull.tier, 'tier_1_full')
  assert.equal(fromNull.voucherProgram, 'none')

  // Legacy plain-text note (e.g. from existing database notes)
  const fromLegacy = fbp.parseFamilyBillingProfile('Parent requested split payments', 'f-1')
  assert.equal(fromLegacy.tier, 'tier_1_full')
  assert.equal(fromLegacy.voucherProgram, 'none')
  assert.equal(fromLegacy.notes, 'Parent requested split payments')

  // Malformed JSON
  const fromCorrupt = fbp.parseFamilyBillingProfile('[BILLING_PROFILE]:{broken json}', 'f-2')
  assert.equal(fromCorrupt.tier, 'tier_1_full')
})

test('calculateFamilyNetTuition computes Tier 1 full tuition with no discounts', () => {
  const profile = fbp.getDefaultBillingProfile()
  const result = fbp.calculateFamilyNetTuition({
    profile,
    baseTuitionPerChild: 1200,
    activeChildCount: 1,
  })

  assert.equal(result.baseTuition, 1200)
  assert.equal(result.discountAmount, 0)
  assert.equal(result.voucherAmount, 0)
  assert.equal(result.netParentDue, 1200)
  assert.match(result.breakdownText, /Base Tuition \(Monthly\): \$1200\.00/)
})

test('calculateFamilyNetTuition computes sliding-scale Tier 2 (25%), Tier 3 (50%), and Tier 4 (75%) correctly', () => {
  // Tier 2 (25% discount on $1000 base)
  const tier2Profile = {
    ...fbp.getDefaultBillingProfile(),
    tier: 'tier_2',
    discountPercent: 25,
  }
  const t2Result = fbp.calculateFamilyNetTuition({
    profile: tier2Profile,
    totalBaseTuition: 1000,
  })
  assert.equal(t2Result.baseTuition, 1000)
  assert.equal(t2Result.discountAmount, 250)
  assert.equal(t2Result.netParentDue, 750)

  // Tier 3 (50% discount on $1000 base)
  const tier3Profile = {
    ...fbp.getDefaultBillingProfile(),
    tier: 'tier_3',
    discountPercent: 50,
  }
  const t3Result = fbp.calculateFamilyNetTuition({
    profile: tier3Profile,
    totalBaseTuition: 1000,
  })
  assert.equal(t3Result.discountAmount, 500)
  assert.equal(t3Result.netParentDue, 500)

  // Tier 4 (75% discount on $1000 base)
  const tier4Profile = {
    ...fbp.getDefaultBillingProfile(),
    tier: 'tier_4',
    discountPercent: 75,
  }
  const t4Result = fbp.calculateFamilyNetTuition({
    profile: tier4Profile,
    totalBaseTuition: 1000,
  })
  assert.equal(t4Result.discountAmount, 750)
  assert.equal(t4Result.netParentDue, 250)
})

test('calculateFamilyNetTuition deducts state voucher (MA EEC) with reference number', () => {
  const profile = {
    ...fbp.getDefaultBillingProfile(),
    tier: 'tier_1_full',
    voucherProgram: 'ma_eec',
    voucherCaseNumber: 'EEC-MA-9921',
    monthlyVoucherAmount: 650,
  }

  const result = fbp.calculateFamilyNetTuition({
    profile,
    totalBaseTuition: 1200,
  })

  assert.equal(result.baseTuition, 1200)
  assert.equal(result.discountAmount, 0)
  assert.equal(result.voucherAmount, 650)
  assert.equal(result.netParentDue, 550) // $1200 - $650
  assert.match(result.breakdownText, /Massachusetts EEC State Childcare Voucher \(Ref: EEC-MA-9921\): -\$650\.00/)
})

test('calculateFamilyNetTuition combines sliding-scale aid AND Florida Step Up voucher without going below zero', () => {
  const profile = {
    ...fbp.getDefaultBillingProfile(),
    tier: 'tier_2',
    discountPercent: 25, // 25% of $1000 = $250
    voucherProgram: 'fl_step_up_pep',
    voucherCaseNumber: 'SU-2026-778',
    monthlyVoucherAmount: 700, // $700 voucher
  }

  // Base: $1000. Less $250 aid = $750. Less $700 voucher = $50 net parent due.
  const result = fbp.calculateFamilyNetTuition({
    profile,
    totalBaseTuition: 1000,
  })

  assert.equal(result.baseTuition, 1000)
  assert.equal(result.discountAmount, 250)
  assert.equal(result.voucherAmount, 700)
  assert.equal(result.netParentDue, 50)

  // When voucher + discount exceeds base, net parent balance is bounded at 0
  const fullCoverProfile = {
    ...profile,
    monthlyVoucherAmount: 850, // $250 + $850 = $1100 > $1000
  }
  const zeroResult = fbp.calculateFamilyNetTuition({
    profile: fullCoverProfile,
    totalBaseTuition: 1000,
  })
  assert.equal(zeroResult.netParentDue, 0)
})

test('calculateFamilyDraftTuition reflects per-child draft vouchers and discounts', () => {
  const tuitionPlans = loadTypescript(file('src/lib/tuition-plans.ts'))
  const preview = loadTypescript(file('src/lib/family-tuition-preview.ts'), {
    '@/lib/family-billing-profile': fbp,
    '@/lib/tuition-plans': tuitionPlans,
  })
  const profile = fbp.getDefaultBillingProfile('fam-1')
  const base = { profile, activeChildCount: 2 }

  assert.equal(preview.calculateFamilyDraftTuition({ ...base, children: [{}, {}] }).netParentDue, 2400)

  const noAid = preview.calculateFamilyDraftTuition({
    ...base,
    children: [{ planAmount: 1000 }, { planAmount: 800 }],
  })
  assert.equal(noAid.netParentDue, 1800)

  const withVoucher = preview.calculateFamilyDraftTuition({
    ...base,
    children: [{ planAmount: 1000, stateVoucherAmount: 300 }, { planAmount: 800 }],
  })
  assert.equal(withVoucher.netParentDue, 1500)
  assert.equal(withVoucher.voucherAmount, 300)

  const withDiscount = preview.calculateFamilyDraftTuition({
    ...base,
    children: [{ planAmount: 1000 }, { planAmount: 800, siblingDiscountPct: 10 }],
  })
  assert.equal(withDiscount.netParentDue, 1720)
  assert.equal(withDiscount.discountAmount, 80)

  const stacked = preview.calculateFamilyDraftTuition({
    profile: { ...profile, tier: 'tier_2', voucherProgram: 'custom', monthlyVoucherAmount: 100 },
    activeChildCount: 2,
    children: [{ planAmount: 1000, stateVoucherAmount: 200 }, { planAmount: 800 }],
  })
  assert.equal(stacked.netParentDue, 1600 * 0.75 - 100)
})
