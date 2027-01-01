import { normalizeModuleVisibility } from '@/lib/modules'

/**
 * Screen-level capability gating for the Billing and Payroll screens.
 *
 * Inputs are normalized through the dual-read `normalizeModuleVisibility`, so legacy school records
 * (no submodule keys) and the default presets keep every capability on exactly as before.
 */

export type BillingTabKey = 'invoices' | 'receipts' | 'tuition_plans'

export interface BillingScreenCapabilities {
  /** Stripe checkout / auto-pay is available; when false the screen is manual-invoicing only. */
  onlinePayments: boolean
  tuitionPlans: boolean
  /** Childcare subsidies (such as MA EEC) and subsidy split-pay. */
  vouchers: boolean
  /** Tabs to render, in order. The plans & subsidies tab shows if either capability is on. */
  tabs: BillingTabKey[]
}

export function resolveBillingScreenCapabilities(visibility: unknown): BillingScreenCapabilities {
  const v = normalizeModuleVisibility(visibility)
  const onlinePayments = v['billing.online_payments'] !== false
  const tuitionPlans = v['billing.tuition_plans'] !== false
  const vouchers = v['vouchers.childcare_subsidies'] !== false
  const tabs: BillingTabKey[] = ['invoices', 'receipts']
  if (tuitionPlans || vouchers) tabs.push('tuition_plans')
  return { onlinePayments, tuitionPlans, vouchers, tabs }
}

/** The requested tab if it is visible, otherwise the first visible tab (always `invoices`). */
export function resolveBillingTab(requested: unknown, tabs: BillingTabKey[]): BillingTabKey {
  return tabs.find((tab) => tab === requested) ?? tabs[0] ?? 'invoices'
}

export interface PayrollScreenCapabilities {
  /** Gusto / Wave CSV export buttons. */
  externalExport: boolean
}

export function resolvePayrollScreenCapabilities(visibility: unknown): PayrollScreenCapabilities {
  const v = normalizeModuleVisibility(visibility)
  return { externalExport: v['payroll.external_export'] !== false }
}
