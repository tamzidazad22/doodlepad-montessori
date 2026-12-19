/**
 * Doodlepad Campus Tiered Sibling Discount Engine (GG-104)
 *
 * Implements automated tiered sibling discount rules on family checkout & statements:
 * - Child 1 (Oldest): 0% discount (pays 100% full rate)
 * - Child 2: 10% discount
 * - Child 3+: 15% discount
 *
 * Consolidates all enrolled children onto a single family checkout statement and
 * unified invoice with transparent itemized line items and zero-penny-loss rounding.
 */

export const SIBLING_DISCOUNT_TIERS = {
  CHILD_1: 0,
  CHILD_2: 10,
  CHILD_3_PLUS: 15,
} as const

export const DEFAULT_SIBLING_TIER_PERCENTAGES: number[] = [0, 10, 15]

export interface SiblingChildInput {
  id: string
  name: string
  dateOfBirth?: string | null // YYYY-MM-DD (used to determine birth order)
  birthOrder?: number // 1, 2, 3...
  programName?: string
  tuitionAmount: number // monthly, weekly, or term base amount
  cadence?: 'weekly' | 'monthly' | 'term' | 'annual'
  customDiscountPct?: number
}

export interface SiblingDiscountItem {
  id: string
  description: string
  amount: number
  kind: 'tuition' | 'discount' | 'fee' | 'scholarship'
}

export interface ChildSiblingDiscountResult {
  childId: string
  childName: string
  birthOrder: number
  birthOrderLabel: string
  programName: string
  grossTuition: number
  discountPct: number
  discountAmount: number
  netTuition: number
  cadence: string
  lineItems: SiblingDiscountItem[]
}

export interface ConsolidatedFamilyInvoice {
  id: string
  title: string
  description: string
  amount: number
  currency: string
  due_date: string
  status: 'draft' | 'sent' | 'paid'
  line_items: SiblingDiscountItem[]
}

export interface FamilyCheckoutStatement {
  familyId: string
  familyName: string
  statementNumber: string
  statementDate: string
  dueDate: string
  currency: string
  children: ChildSiblingDiscountResult[]
  totalGrossTuition: number
  totalSiblingDiscounts: number
  totalNetDue: number
  effectiveDiscountPct: number
  summaryLines: string[]
  statementText: string
  consolidatedInvoice: ConsolidatedFamilyInvoice
}

const roundCents = (val: number): number => Math.round(Number(val || 0) * 100) / 100

/**
 * Returns the sibling discount percentage for a given 1-based birth order.
 * - 1st child: 0%
 * - 2nd child: 10%
 * - 3rd child and subsequent: 15%
 */
export function getSiblingDiscountRate(
  birthOrder: number,
  tiers: number[] = DEFAULT_SIBLING_TIER_PERCENTAGES,
): number {
  if (birthOrder <= 1) return tiers[0] ?? 0
  if (birthOrder === 2) return tiers[1] ?? 10
  return tiers[tiers.length - 1] ?? 15
}

/**
 * Sorts children by age / birth order:
 * Oldest (Child 1) to youngest (Child N).
 * Uses dateOfBirth (ascending) first, then explicit birthOrder, then original order.
 */
export function sortChildrenByBirthOrder(children: SiblingChildInput[]): SiblingChildInput[] {
  return [...children].sort((a, b) => {
    if (a.dateOfBirth && b.dateOfBirth) {
      return a.dateOfBirth.localeCompare(b.dateOfBirth)
    }
    if (typeof a.birthOrder === 'number' && typeof b.birthOrder === 'number') {
      return a.birthOrder - b.birthOrder
    }
    return 0
  })
}

/**
 * Calculates tiered sibling discount for an individual child based on birth order position.
 */
export function calculateChildSiblingDiscount(
  child: SiblingChildInput,
  positionIndex: number,
  options?: { customTiers?: number[] },
): ChildSiblingDiscountResult {
  const birthOrder = positionIndex + 1
  const tiers = options?.customTiers || DEFAULT_SIBLING_TIER_PERCENTAGES

  const discountPct =
    child.customDiscountPct !== undefined
      ? Math.max(0, Math.min(100, Number(child.customDiscountPct)))
      : getSiblingDiscountRate(birthOrder, tiers)

  const grossTuition = roundCents(child.tuitionAmount)
  const discountAmount = roundCents(grossTuition * (discountPct / 100))
  const netTuition = Math.max(0, roundCents(grossTuition - discountAmount))

  let birthOrderLabel = 'Child 1 (Oldest — Full Rate)'
  if (birthOrder === 2) birthOrderLabel = 'Child 2 (10% Sibling Discount)'
  else if (birthOrder >= 3) birthOrderLabel = `Child ${birthOrder} (15% Sibling Discount)`

  const programName = child.programName || 'Tuition Plan'
  const cadence = child.cadence || 'monthly'

  const lineItems: SiblingDiscountItem[] = [
    {
      id: `tuition-${child.id}`,
      description: `${child.name} — ${programName} (${birthOrderLabel})`,
      amount: grossTuition,
      kind: 'tuition',
    },
  ]

  if (discountAmount > 0) {
    lineItems.push({
      id: `sibling-discount-${child.id}`,
      description: `• Sibling Discount (${discountPct}% for ${child.name}): -$${discountAmount.toFixed(2)}`,
      amount: -discountAmount,
      kind: 'discount',
    })
  }

  return {
    childId: child.id,
    childName: child.name,
    birthOrder,
    birthOrderLabel,
    programName,
    grossTuition,
    discountPct,
    discountAmount,
    netTuition,
    cadence,
    lineItems,
  }
}

/**
 * Calculates family checkout statements and consolidates onto a unified family invoice (GG-104).
 */
export function calculateFamilyCheckoutStatement(params: {
  familyId?: string
  familyName: string
  children: SiblingChildInput[]
  currency?: string
  dueDate?: string
  statementNumber?: string
  customTiers?: number[]
}): FamilyCheckoutStatement {
  const {
    familyId = `fam-${Date.now()}`,
    familyName,
    children: rawChildren,
    currency = 'USD',
    dueDate = new Date().toISOString().split('T')[0],
    statementNumber = `STMT-${Date.now().toString().slice(-6)}`,
    customTiers,
  } = params

  const sortedChildren = sortChildrenByBirthOrder(rawChildren)

  let totalGross = 0
  let totalDiscounts = 0
  let totalNet = 0
  const consolidatedLineItems: SiblingDiscountItem[] = []

  const childResults: ChildSiblingDiscountResult[] = sortedChildren.map((child, idx) => {
    const result = calculateChildSiblingDiscount(child, idx, { customTiers })
    totalGross = roundCents(totalGross + result.grossTuition)
    totalDiscounts = roundCents(totalDiscounts + result.discountAmount)
    totalNet = roundCents(totalNet + result.netTuition)

    consolidatedLineItems.push(...result.lineItems)
    return result
  })

  const effectiveDiscountPct = totalGross > 0 ? roundCents((totalDiscounts / totalGross) * 100) : 0

  const summaryLines: string[] = [
    `==================================================`,
    `Family Tuition Statement · ${familyName}`,
    `Statement #: ${statementNumber} | Due Date: ${dueDate}`,
    `Enrolled Children: ${childResults.length}`,
    `--------------------------------------------------`,
  ]

  for (const c of childResults) {
    summaryLines.push(
      `• ${c.childName} (${c.birthOrderLabel}): $${c.grossTuition.toFixed(2)}${
        c.discountAmount > 0
          ? ` - $${c.discountAmount.toFixed(2)} (${c.discountPct}% off) = $${c.netTuition.toFixed(2)}`
          : ' (Full Rate)'
      }`,
    )
  }

  summaryLines.push(`--------------------------------------------------`)
  summaryLines.push(`Total Gross Tuition: $${totalGross.toFixed(2)}`)
  if (totalDiscounts > 0) {
    summaryLines.push(
      `Total Sibling Savings: -$${totalDiscounts.toFixed(2)} (${effectiveDiscountPct.toFixed(1)}% blended)`,
    )
  }
  summaryLines.push(`Total Net Family Due: $${totalNet.toFixed(2)}`)
  summaryLines.push(`==================================================`)

  const statementText = summaryLines.join('\n')

  const consolidatedInvoice: ConsolidatedFamilyInvoice = {
    id: `inv-${statementNumber.toLowerCase()}`,
    title: `Tuition Statement · ${familyName} (${childResults.length} Children)`,
    description: statementText,
    amount: totalNet,
    currency,
    due_date: dueDate,
    status: 'draft',
    line_items: consolidatedLineItems,
  }

  return {
    familyId,
    familyName,
    statementNumber,
    statementDate: dueDate,
    dueDate,
    currency,
    children: childResults,
    totalGrossTuition: totalGross,
    totalSiblingDiscounts: totalDiscounts,
    totalNetDue: totalNet,
    effectiveDiscountPct,
    summaryLines,
    statementText,
    consolidatedInvoice,
  }
}
