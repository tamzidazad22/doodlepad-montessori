import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'

test('formatEmploymentClassification returns clear labels', async () => {
  const { formatEmploymentClassification } = await import('../src/lib/payroll.ts')
  assert.equal(formatEmploymentClassification('w2'), 'W-2 Employee')
  assert.equal(formatEmploymentClassification('1099_contractor'), '1099 Contractor')
  assert.equal(formatEmploymentClassification(undefined), 'W-2 Employee')
})

test('formatPayoutMethod returns human readable disbursement labels', async () => {
  const { formatPayoutMethod } = await import('../src/lib/payroll.ts')
  assert.equal(formatPayoutMethod('direct_deposit_ach'), 'Direct Deposit (ACH)')
  assert.equal(formatPayoutMethod('stripe_connect'), 'Stripe Connect')
  assert.equal(formatPayoutMethod('check'), 'Paper Check')
  assert.equal(formatPayoutMethod(undefined), 'Not Configured')
})

test('validatePayoutAccount correctly validates ACH, Stripe, and Check configurations', async () => {
  const { validatePayoutAccount } = await import('../src/lib/payroll.ts')

  // Valid Direct Deposit ACH
  const validAch = validatePayoutAccount({
    payout_method: 'direct_deposit_ach',
    bank_name: 'Chase',
    routing_last_4: '4921',
    account_last_4: '8812',
  })
  assert.equal(validAch.valid, true)
  assert.equal(validAch.errors.length, 0)

  // Incomplete Direct Deposit ACH
  const invalidAch = validatePayoutAccount({
    payout_method: 'direct_deposit_ach',
    bank_name: '',
    routing_last_4: '49',
    account_last_4: '',
  })
  assert.equal(invalidAch.valid, false)
  assert.ok(invalidAch.errors.some((e) => e.includes('Bank name')))
  assert.ok(invalidAch.errors.some((e) => e.includes('Routing number')))
  assert.ok(invalidAch.errors.some((e) => e.includes('Account number')))

  // Valid Stripe Connect
  const validStripe = validatePayoutAccount({
    payout_method: 'stripe_connect',
    stripe_connect_account_id: 'acct_1N0123456789ABCD',
  })
  assert.equal(validStripe.valid, true)

  // Invalid Stripe Connect ID
  const invalidStripe = validatePayoutAccount({
    payout_method: 'stripe_connect',
    stripe_connect_account_id: 'invalid_id_format',
  })
  assert.equal(invalidStripe.valid, false)
  assert.ok(invalidStripe.errors.some((e) => e.includes('acct_')))

  // Valid Check
  const validCheck = validatePayoutAccount({
    payout_method: 'check',
  })
  assert.equal(validCheck.valid, true)
})

test('serializeStaffHrProfile and deserializeStaffHrProfile roundtrip cleanly', async () => {
  const { serializeStaffHrProfile, deserializeStaffHrProfile } = await import('../src/lib/payroll.ts')

  const inputProfile = {
    staff_id: 'staff_101',
    compensation_type: 'salary',
    salary_amount: 5000,
    salary_frequency: 'monthly',
    employment_classification: 'w2',
    reporting_to_staff_id: 'lead_guide_01',
    supervisor_name: 'Elena Rostova',
    benefits: {
      health_stipend: 450,
      monthly_supply_allowance: 150,
      pto_days_annual: 15,
      retirement_match_pct: 4,
    },
    payout_account: {
      payout_method: 'direct_deposit_ach',
      bank_name: 'First Republic / Chase',
      routing_last_4: '1234',
      account_last_4: '5678',
    },
  }

  const serialized = serializeStaffHrProfile(inputProfile)
  assert.equal(serialized.employment_classification, 'w2')
  assert.equal(serialized.reporting_to_staff_id, 'lead_guide_01')
  assert.equal(serialized.supervisor_name, 'Elena Rostova')
  assert.equal(serialized.benefits?.health_stipend, 450)
  assert.equal(serialized.payout_account?.payout_method, 'direct_deposit_ach')
  assert.equal(serialized.payout_account?.routing_last_4, '1234')

  const deserialized = deserializeStaffHrProfile(serialized)
  assert.equal(deserialized.employment_classification, 'w2')
  assert.equal(deserialized.benefits?.health_stipend, 450)
  assert.equal(deserialized.benefits?.monthly_supply_allowance, 150)
  assert.equal(deserialized.benefits?.pto_days_annual, 15)
  assert.equal(deserialized.payout_account?.bank_name, 'First Republic / Chase')
})

test('calculateMonthlyBenefitsStipend sums monthly allowances', async () => {
  const { calculateMonthlyBenefitsStipend } = await import('../src/lib/payroll.ts')

  const benefits = {
    health_stipend: 350,
    monthly_supply_allowance: 125,
    pto_days_annual: 12,
    retirement_match_pct: 3.5,
  }

  const stipend = calculateMonthlyBenefitsStipend(benefits)
  assert.equal(stipend, 475)

  // Empty or undefined benefits
  assert.equal(calculateMonthlyBenefitsStipend(undefined), 0)
  assert.equal(calculateMonthlyBenefitsStipend({}), 0)
})

test('calculateTotalGrossWithBenefits calculates total compensation including benefits', async () => {
  const { calculateTotalGrossWithBenefits } = await import('../src/lib/payroll.ts')

  const total = calculateTotalGrossWithBenefits(
    4000,
    {
      health_stipend: 300,
      monthly_supply_allowance: 100,
    },
    'monthly'
  )

  // Monthly cycle receives full monthly stipend ($400)
  assert.equal(total.stipendAmount, 400)
  assert.equal(total.totalGrossWithBenefits, 4400)

  // Bi-weekly cycle receives pro-rated half monthly stipend ($200)
  const biweeklyTotal = calculateTotalGrossWithBenefits(
    2000,
    {
      health_stipend: 300,
      monthly_supply_allowance: 100,
    },
    'biweekly'
  )
  assert.equal(biweeklyTotal.stipendAmount, 200)
  assert.equal(biweeklyTotal.totalGrossWithBenefits, 2200)
})

test('UI in PayrollClient.tsx contains required HR tabs, fields, and staff badges', () => {
  const clientPath = path.resolve('src/app/(dashboard)/payroll/PayrollClient.tsx')
  const content = fs.readFileSync(clientPath, 'utf8')

  // Check 4 tabs in edit compensation modal
  assert.ok(content.includes('Compensation & Rates'), 'Modal must have "Compensation & Rates" tab')
  assert.ok(content.includes('HR & Reporting'), 'Modal must have "HR & Reporting" tab')
  assert.ok(content.includes('Benefits & Allowances'), 'Modal must have "Benefits & Allowances" tab')
  assert.ok(content.includes('Payout Account'), 'Modal must have "Payout Account" tab')

  // Check HR & Reporting options
  assert.ok(content.includes('W-2 Employee'), 'Modal must have W-2 Employee option')
  assert.ok(content.includes('1099 Contractor'), 'Modal must have 1099 Contractor option')
  assert.ok(content.includes('supervisor-select'), 'Modal must have supervisor select dropdown')

  // Check Benefits fields
  assert.ok(content.includes('health-stipend-input'), 'Modal must have health stipend input')
  assert.ok(content.includes('supply-allowance-input'), 'Modal must have supply allowance input')
  assert.ok(content.includes('pto-days-input'), 'Modal must have PTO days input')
  assert.ok(content.includes('retirement-match-input'), 'Modal must have retirement match input')

  // Check Payout Account methods & inputs
  assert.ok(content.includes('direct_deposit_ach'), 'Modal must support direct_deposit_ach')
  assert.ok(content.includes('stripe_connect'), 'Modal must support stripe_connect')
  assert.ok(content.includes('bank-name-input'), 'Modal must have bank name input')
  assert.ok(content.includes('routing-last-4-input'), 'Modal must have routing last 4 input')
  assert.ok(content.includes('account-last-4-input'), 'Modal must have account last 4 input')
  assert.ok(content.includes('stripe-account-id-input'), 'Modal must have stripe account id input')

  // Check Table Badges for classification, supervisor, and payout method
  assert.ok(content.includes('formatEmploymentClassification'), 'Staff table must format classification')
  assert.ok(content.includes('formatPayoutMethod'), 'Staff table must format payout method')
  assert.ok(content.includes('Supervisor:'), 'Staff table must display supervisor badge when present')
})

test('API in src/app/api/payroll/compensation/route.ts handles HR profile fields', () => {
  const apiPath = path.resolve('src/app/api/payroll/compensation/route.ts')
  const content = fs.readFileSync(apiPath, 'utf8')

  assert.ok(content.includes('employment_classification'), 'API must process employment_classification')
  assert.ok(content.includes('reporting_to_staff_id'), 'API must process reporting_to_staff_id')
  assert.ok(content.includes('supervisor_name'), 'API must process supervisor_name')
  assert.ok(content.includes('benefits'), 'API must process benefits')
  assert.ok(content.includes('payout_account'), 'API must process payout_account')
})
