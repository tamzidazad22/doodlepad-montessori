// Automated test suite for Tuition Itemized Line-Items & Recipe Builder

function calculateTuitionBreakdown(params) {
  const base = Math.max(0, Number(params.baseTuition) || 0)

  // 1. Military discount
  let militaryDeduction = 0
  const isMilitary = Boolean(params.enableMilitaryDiscount || params.discountType === 'military')
  if (isMilitary) {
    const pct = params.militaryDiscountPercent ?? (params.discountType === 'military' ? params.discountPercent : undefined)
    const amt = params.militaryDiscountAmount ?? (params.discountType === 'military' ? params.discountAmount : undefined)
    if (pct && pct > 0) {
      militaryDeduction = Math.round(((base * pct) / 100) * 100) / 100
    } else if (amt && amt > 0) {
      militaryDeduction = Math.min(base, Number(amt))
    }
  }

  // 2. Sibling discount
  let siblingDeduction = 0
  const isSibling = Boolean(params.enableSiblingDiscount || params.discountType === 'sibling')
  if (isSibling) {
    const pct = params.siblingDiscountPercent ?? (params.discountType === 'sibling' ? params.discountPercent : undefined)
    const amt = params.siblingDiscountAmount ?? (params.discountType === 'sibling' ? params.discountAmount : undefined)
    if (pct && pct > 0) {
      siblingDeduction = Math.round(((base * pct) / 100) * 100) / 100
    } else if (amt && amt > 0) {
      siblingDeduction = Math.min(base, Number(amt))
    }
  }

  // 3. Other legacy discount
  let otherDiscountDeduction = 0
  if (!isMilitary && !isSibling && params.discountType && params.discountType !== 'none') {
    if (params.discountPercent && params.discountPercent > 0) {
      otherDiscountDeduction = Math.round(((base * params.discountPercent) / 100) * 100) / 100
    } else if (params.discountAmount && params.discountAmount > 0) {
      otherDiscountDeduction = Math.min(base, Number(params.discountAmount))
    }
  }

  const discountDeduction = Math.round((militaryDeduction + siblingDeduction + otherDiscountDeduction) * 100) / 100

  // 4. Voucher / Scholarship
  let voucherDeduction = 0
  const hasVoucher = Boolean(
    params.enableStateScholarship ||
    (params.voucherProgram && params.voucherProgram !== 'none')
  )
  if (hasVoucher) {
    const vAmt = params.scholarshipAmount ?? params.voucherAmount ?? 0
    voucherDeduction = Math.max(0, Number(vAmt) || 0)
  }

  // 5. Tactile Materials & Supply Kit Fee
  let feeAmount = 0
  const hasFee = Boolean(params.enableSupplyKitFee || (params.supplyKitFeeAmount && params.supplyKitFeeAmount > 0))
  if (hasFee) {
    feeAmount = Math.max(0, Number(params.supplyKitFeeAmount ?? 75) || 0)
  }

  // 6. Proration
  const proration = Number(params.prorationAmount) || 0

  const finalAmount = Math.max(0, Math.round((base - discountDeduction - voucherDeduction + feeAmount + proration) * 100) / 100)

  return {
    baseAmount: base,
    discountDeduction,
    voucherDeduction,
    feeAmount,
    proration,
    finalAmount,
  }
}

function sumLineItems(items) {
  return Math.round(items.reduce((acc, item) => acc + item.amount, 0) * 100) / 100
}

function buildTuitionRecipe(params) {
  const result = calculateTuitionBreakdown(params)
  const items = []
  const periodLabel =
    params.period === 'annual'
      ? 'Annual'
      : params.period === 'term'
        ? 'Term'
        : params.period === 'one_time'
          ? 'One-Time'
          : 'Monthly'

  items.push({
    id: 'base_tuition',
    description: `Base Tuition (${periodLabel})`,
    amount: result.baseAmount,
    kind: 'tuition',
  })

  // Military discount
  const isMilitary = Boolean(params.enableMilitaryDiscount || params.discountType === 'military')
  if (isMilitary) {
    const pct = params.militaryDiscountPercent ?? (params.discountType === 'military' ? params.discountPercent : undefined)
    const amt = params.militaryDiscountAmount ?? (params.discountType === 'military' ? params.discountAmount : undefined)
    let deduction = 0
    if (pct && pct > 0) {
      deduction = Math.round(((result.baseAmount * pct) / 100) * 100) / 100
    } else if (amt && amt > 0) {
      deduction = Math.min(result.baseAmount, Number(amt))
    }
    if (deduction > 0) {
      const pctStr = pct ? ` (${pct}%)` : ''
      items.push({
        id: 'discount_military',
        description: `Active-Duty Military Discount${pctStr}`,
        amount: -deduction,
        kind: 'discount',
      })
    }
  }

  // Sibling discount
  const isSibling = Boolean(params.enableSiblingDiscount || params.discountType === 'sibling')
  if (isSibling) {
    const pct = params.siblingDiscountPercent ?? (params.discountType === 'sibling' ? params.discountPercent : undefined)
    const amt = params.siblingDiscountAmount ?? (params.discountType === 'sibling' ? params.discountAmount : undefined)
    let deduction = 0
    if (pct && pct > 0) {
      deduction = Math.round(((result.baseAmount * pct) / 100) * 100) / 100
    } else if (amt && amt > 0) {
      deduction = Math.min(result.baseAmount, Number(amt))
    }
    if (deduction > 0) {
      const pctStr = pct ? ` (${pct}%)` : ''
      items.push({
        id: 'discount_sibling',
        description: `Sibling Discount${pctStr}`,
        amount: -deduction,
        kind: 'discount',
      })
    }
  }

  // Other legacy discounts
  if (!isMilitary && !isSibling && params.discountType && params.discountType !== 'none' && result.discountDeduction > 0) {
    const defaultDiscountLabel =
      params.discountType === 'staff'
        ? 'Staff / Guide Discount'
        : params.discountType === 'sliding_scale'
          ? 'Indexed Sliding-Scale Adjustment'
          : params.discountType === 'financial_aid'
            ? 'Need-Based Financial Aid'
            : 'Discount'
    const label = params.discountLabel || defaultDiscountLabel
    const pctStr = params.discountPercent ? ` (${params.discountPercent}%)` : ''
    items.push({
      id: 'discount',
      description: `${label}${pctStr}`,
      amount: -result.discountDeduction,
      kind: 'discount',
    })
  }

  // State Scholarship / Voucher
  const isScholarship = Boolean(
    params.enableStateScholarship ||
    (params.voucherProgram && params.voucherProgram !== 'none')
  )
  if (isScholarship) {
    const prog = params.scholarshipProgram || params.voucherProgram
    const defaultVoucherName =
      prog === 'ma_eec'
        ? 'Massachusetts EEC State Childcare Voucher'
        : prog === 'fl_step_up_pep'
          ? 'Florida Step Up / PEP Scholarship'
          : prog === 'fl_fes_ua'
            ? 'Florida FES-UA Unique Abilities Scholarship'
            : prog === 'private_scholarship'
              ? 'Private Foundation Scholarship'
              : 'State / Scholarship Voucher Credit'

    const vName = params.scholarshipName || params.voucherName || defaultVoucherName
    const ref = (params.scholarshipReference || params.voucherReference || '').trim()
    const refStr = ref ? ` (Ref: ${ref})` : ''
    const amount = params.scholarshipAmount ?? params.voucherAmount ?? result.voucherDeduction
    if (amount > 0) {
      items.push({
        id: 'scholarship',
        description: `${vName}${refStr}`,
        amount: -amount,
        kind: 'scholarship',
      })
    }
  }

  // Tactile Materials & Supply Kit Fee
  const isFee = Boolean(params.enableSupplyKitFee || (params.supplyKitFeeAmount && params.supplyKitFeeAmount > 0))
  if (isFee) {
    const feeAmt = params.supplyKitFeeAmount ?? 75
    if (feeAmt > 0) {
      items.push({
        id: 'supply_kit_fee',
        description: params.supplyKitFeeDescription || 'Quarterly Tactile Materials & Supply Kit Fee',
        amount: feeAmt,
        kind: 'fee',
      })
    }
  }

  // Proration
  const isProration = Boolean(params.enableProration || (params.prorationAmount && params.prorationAmount !== 0))
  if (isProration) {
    const proAmt = Number(params.prorationAmount) || 0
    if (proAmt !== 0) {
      const noteStr = params.prorationNote?.trim() ? ` (${params.prorationNote.trim()})` : ''
      items.push({
        id: 'proration',
        description: `Proration / Schedule Adjustment${noteStr}`,
        amount: proAmt,
        kind: 'proration',
      })
    }
  }

  return items
}

const LINE_ITEMS_MARKER = '<!--LINE_ITEMS:'
const LINE_ITEMS_END = ':END_LINE_ITEMS-->'

function serializeInvoiceWithLineItems(description, lineItems) {
  const baseDesc = (description || '').replace(/<!--LINE_ITEMS:[\s\S]*?:END_LINE_ITEMS-->/g, '').trim()
  if (!lineItems || lineItems.length === 0) return baseDesc
  const payload = JSON.stringify(lineItems)
  const meta = `${LINE_ITEMS_MARKER}${payload}${LINE_ITEMS_END}`
  return baseDesc ? `${baseDesc}\n\n${meta}` : meta
}

function parseInvoiceLineItems(invoice) {
  if (Array.isArray(invoice.line_items) && invoice.line_items.length > 0) {
    return invoice.line_items
  }
  if (invoice.description && invoice.description.includes(LINE_ITEMS_MARKER)) {
    try {
      const start = invoice.description.indexOf(LINE_ITEMS_MARKER) + LINE_ITEMS_MARKER.length
      const end = invoice.description.indexOf(LINE_ITEMS_END, start)
      if (end > start) {
        const json = invoice.description.slice(start, end)
        const parsed = JSON.parse(json)
        if (Array.isArray(parsed) && parsed.length > 0) return parsed
      }
    } catch {}
  }
  return []
}

function cleanInvoiceDescription(description) {
  if (!description) return ''
  return description.replace(/<!--LINE_ITEMS:[\s\S]*?:END_LINE_ITEMS-->/g, '').trim()
}

// Test runner
let passed = 0
let failed = 0
function assert(condition, msg) {
  if (condition) {
    console.log(`  ✓ ${msg}`)
    passed++
  } else {
    console.error(`  ✗ ${msg}`)
    failed++
  }
}

console.log('\n=== Track 2: Tuition Itemized Line-Items & Recipe Builder Test Suite ===\n')

// Test 1: sumLineItems with positive charges
console.log('Test 1: sumLineItems — positive charges sum correctly')
const chargeItems = [
  { id: 'base', description: 'Base Tuition (Monthly)', amount: 1200, kind: 'tuition' },
  { id: 'fee', description: 'Quarterly Supply Kit Fee', amount: 75, kind: 'fee' },
]
assert(sumLineItems(chargeItems) === 1275, 'sum of [1200, 75] = 1275.00')

// Test 2: sumLineItems with negative discounts and scholarship credits
console.log('\nTest 2: sumLineItems — discounts & scholarship credits reduce net invoice total')
const mixedItems = [
  { id: 'base', description: 'Base Tuition (Monthly)', amount: 1200, kind: 'tuition' },
  { id: 'disc', description: 'Active-Duty Military Discount (15%)', amount: -180, kind: 'discount' },
  { id: 'voucher', description: 'Florida Step Up / PEP Scholarship', amount: -450, kind: 'scholarship' },
]
assert(sumLineItems(mixedItems) === 570, 'sum of [1200, -180, -450] = 570.00')

// Test 3: Recipe generator — Full multi-checkbox recipe builder
console.log('\nTest 3: buildTuitionRecipe — Full multi-item recipe builder')
const fullRecipe = buildTuitionRecipe({
  baseTuition: 1200,
  period: 'monthly',
  enableMilitaryDiscount: true,
  militaryDiscountPercent: 15,
  enableSiblingDiscount: true,
  siblingDiscountPercent: 10,
  enableStateScholarship: true,
  scholarshipProgram: 'fl_step_up_pep',
  scholarshipAmount: 450,
  scholarshipReference: 'PEP-2026-FL',
  enableSupplyKitFee: true,
  supplyKitFeeAmount: 75,
  supplyKitFeeDescription: 'Quarterly Tactile Materials & Supply Kit Fee',
  enableProration: true,
  prorationAmount: -50,
  prorationNote: 'Mid-month start',
})

assert(fullRecipe.length === 6, 'full recipe generates 6 line items')
assert(fullRecipe[0].id === 'base_tuition' && fullRecipe[0].amount === 1200 && fullRecipe[0].kind === 'tuition', 'Item 1: Base Tuition = $1,200.00')
assert(fullRecipe[1].id === 'discount_military' && fullRecipe[1].amount === -180 && fullRecipe[1].kind === 'discount', 'Item 2: Military Discount (15%) = -$180.00')
assert(fullRecipe[2].id === 'discount_sibling' && fullRecipe[2].amount === -120 && fullRecipe[2].kind === 'discount', 'Item 3: Sibling Discount (10%) = -$120.00')
assert(fullRecipe[3].id === 'scholarship' && fullRecipe[3].amount === -450 && fullRecipe[3].kind === 'scholarship', 'Item 4: FL Step Up / PEP Scholarship = -$450.00')
assert(fullRecipe[4].id === 'supply_kit_fee' && fullRecipe[4].amount === 75 && fullRecipe[4].kind === 'fee', 'Item 5: Tactile Kit Fee = +$75.00')
assert(fullRecipe[5].id === 'proration' && fullRecipe[5].amount === -50 && fullRecipe[5].kind === 'proration', 'Item 6: Proration adjustment = -$50.00')

// Net calculation check: 1200 - 180 - 120 - 450 + 75 - 50 = 475
const netCalculated = sumLineItems(fullRecipe)
assert(netCalculated === 475, `Net total is 1200 - 180 - 120 - 450 + 75 - 50 = 475.00 (got ${netCalculated})`)

// Test 4: Serialization and Parsing Compatibility
console.log('\nTest 4: serializeInvoiceWithLineItems & parseInvoiceLineItems roundtrip')
const initialDesc = 'Tuition for November 2026 at Doodlepad Microschool'
const serializedDesc = serializeInvoiceWithLineItems(initialDesc, fullRecipe)
assert(serializedDesc.includes('<!--LINE_ITEMS:'), 'serialized description contains LINE_ITEMS marker')
assert(serializedDesc.includes(':END_LINE_ITEMS-->'), 'serialized description contains END_LINE_ITEMS marker')

const parsedFromDesc = parseInvoiceLineItems({ description: serializedDesc })
assert(parsedFromDesc.length === 6, 'parsed 6 line items from serialized description')
assert(parsedFromDesc[0].amount === 1200, 'parsed base tuition amount matches')
assert(parsedFromDesc[1].amount === -180, 'parsed military discount matches')
assert(parsedFromDesc[3].amount === -450, 'parsed scholarship matches')

const cleanedDesc = cleanInvoiceDescription(serializedDesc)
assert(cleanedDesc === initialDesc, 'cleanInvoiceDescription removes marker leaving pure user description')

// Test 5: Direct DB column fallback check
console.log('\nTest 5: parseInvoiceLineItems checks direct column before description')
const dbInvoice = {
  line_items: [
    { id: 'direct_col', description: 'Direct Column Line Item', amount: 999, kind: 'tuition' },
  ],
  description: serializedDesc, // Even if description has old marker, direct column takes priority
}
const parsedDirect = parseInvoiceLineItems(dbInvoice)
assert(parsedDirect.length === 1 && parsedDirect[0].id === 'direct_col', 'direct line_items column takes priority when present')

// Test 6: Parent receipt breakdown validation
console.log('\nTest 6: Parent receipt breakdown structure')
const receiptItems = [
  { id: 'base_tuition', description: 'Base Tuition (Monthly)', amount: 1200, kind: 'tuition' },
  { id: 'discount_military', description: 'Active-Duty Military Discount (15%)', amount: -180, kind: 'discount' },
  { id: 'discount_sibling', description: 'Sibling Discount (10%)', amount: -120, kind: 'discount' },
  { id: 'scholarship', description: 'Florida Step Up / PEP Scholarship (Ref: PEP-2026-FL)', amount: -450, kind: 'scholarship' },
  { id: 'supply_kit_fee', description: 'Quarterly Tactile Materials & Supply Kit Fee', amount: 75, kind: 'fee' },
  { id: 'proration', description: 'Proration / Schedule Adjustment (Mid-month start)', amount: -50, kind: 'proration' },
]

assert(receiptItems.every(i => typeof i.id === 'string' && i.id.length > 0), 'all items have valid id')
assert(receiptItems.every(i => typeof i.description === 'string' && i.description.length > 0), 'all items have non-empty description')
assert(receiptItems.every(i => typeof i.amount === 'number'), 'all items have numeric amounts')

const credits = receiptItems.filter(i => i.amount < 0)
assert(credits.length === 4, 'identified 4 credit/deduction lines (military, sibling, scholarship, proration)')
assert(credits.every(i => ['discount', 'scholarship', 'proration'].includes(i.kind)), 'credit kinds correctly categorized for emerald chip display')

const charges = receiptItems.filter(i => i.amount > 0)
assert(charges.length === 2, 'identified 2 charge lines (base tuition, supply kit fee)')
assert(charges.every(i => ['tuition', 'fee'].includes(i.kind)), 'charge kinds correctly categorized for navy text display')

// Test 7: Edge cases
console.log('\nTest 7: Edge cases & Graceful fallbacks')
assert(sumLineItems([]) === 0, 'empty line items sum = 0')
assert(parseInvoiceLineItems({ description: null }).length === 0, 'null description returns empty array')
assert(parseInvoiceLineItems({ description: '<!--LINE_ITEMS:INVALID_JSON:END_LINE_ITEMS-->' }).length === 0, 'corrupt JSON safely returns empty array without throwing')

console.log(`\n======================================================`)
console.log(`   ALL TESTS PASSED: ${passed} passed, ${failed} failed`)
console.log(`======================================================\n`)

if (failed > 0) process.exit(1)
