'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import {
  ChevronDown,
  Building,
  Calculator,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  Edit2,
  Layers,
  Plus,
  Search,
  Trash2,
  Users,
  Receipt,
  FileText,
  AlertCircle,
  RefreshCw,
  Copy,
} from 'lucide-react'
import { ReceiptSummary, type ReceiptInvoice } from '@/app/(dashboard)/parents/billing/ReceiptSummary'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {
  BILLING_FILTERS,
  FILTER_LABELS,
  calculateTuitionBreakdown,
  calculateFinancialMetrics,
  buildTuitionRecipe,
  calculateSplitPaySummary,
  countByFilter,
  dayString,
  exportInvoicesCsv,
  exportVoucherClaimsCsv,
  getInvoiceReceiptUrl,
  isOverdue,
  matchesFilter,
  searchInvoices,
  sortInvoices,
  sumLineItems,
  summarize,
  type BillingFilter,
  type InvoiceLineItem,
  type InvoiceSortDirection,
  type InvoiceSortField,
  type TuitionCalculationParams,
} from '@/lib/billing'
import { schoolToday } from '@/lib/recurring-billing'
import {
  resolveBillingTab,
  type BillingScreenCapabilities,
  type BillingTabKey,
} from '@/lib/screen-capabilities'
import {
  parseInvoiceLineItems,
  serializeInvoiceWithLineItems,
  cleanInvoiceDescription,
} from '@/lib/billing'
import { invoiceCoverageLabel, monthlyInvoiceCoverage } from '@/lib/invoice-coverage'
import { childName, type FamilyView } from '@/lib/families'
import { calculateFamilyNetTuition, parseFamilyBillingProfile, SLIDING_SCALE_TIERS, VOUCHER_PROGRAMS } from '@/lib/family-billing-profile'
import { invoiceBalanceDue, PAYMENT_CURRENCIES } from '@/lib/payments'
import { CHECK_PHOTO_MAX_BYTES, CHECK_PHOTO_TYPES, paymentMethodLabel, type OperatorOfflinePayment } from '@/lib/offline-payments'
import {
  STARTER_TUITION_PLANS,
  STATE_VOUCHER_PROGRAMS,
  calculateTuitionBreakdown as calculatePlanTuitionBreakdown,
  calculateFamilyTuitionBatch,
  formatVoucherReconciliationCsv,
  buildVoucherReconciliationRow,
  type TuitionPlan,
  type ChildTuitionProfile,
  type VoucherReconciliationRow,
} from '@/lib/tuition-plans'
import {
  BILLING_PROGRAM_OPTIONS,
  type BillingProgramFilter,
  matchesInvoiceProgram,
  matchesTuitionPlanProgram,
} from '@/lib/program-finance'

const invoiceSorts: Array<{ field: InvoiceSortField; direction: InvoiceSortDirection; label: string }> = [
  { field: 'due_date', direction: 'asc', label: 'Due date: earliest first' },
  { field: 'due_date', direction: 'desc', label: 'Due date: latest first' },
  { field: 'created_at', direction: 'desc', label: 'Issue date: newest first' },
  { field: 'created_at', direction: 'asc', label: 'Issue date: oldest first' },
  { field: 'amount', direction: 'desc', label: 'Amount: highest first' },
  { field: 'amount', direction: 'asc', label: 'Amount: lowest first' },
  { field: 'family', direction: 'asc', label: 'Family name: A to Z' },
  { field: 'family', direction: 'desc', label: 'Family name: Z to A' },
  { field: 'status', direction: 'asc', label: 'Status: A to Z' },
  { field: 'status', direction: 'desc', label: 'Status: Z to A' },
]

const billingMenuItem = 'flex cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-sm text-[var(--navy)] outline-none data-[highlighted]:bg-[var(--bg-soft)] data-[disabled]:pointer-events-none data-[disabled]:opacity-45'

export type OperatorInvoice = {
  id: string
  student_id: string | null
  parent_email: string
  title: string
  description: string | null
  amount: number
  currency: string | null
  due_date: string | null
  period_start?: string | null
  period_end?: string | null
  credit_applied_amount?: number | null
  status: 'draft' | 'sent' | 'paid' | 'void'
  paid_at: string | null
  stripe_checkout_session_id?: string | null
  last_reminder_at?: string | null
  offline_paid_amount?: number | null
  payment_reference?: string | null
  payment_note?: string | null
  payment_method?: string | null
  receipt_url?: string | null
  created_at: string
  line_items?: InvoiceLineItem[] | null
  students?: { first_name: string; last_name: string; grade_level: string | null } | null
}

const money = (amount: number | string, currency = 'USD') =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(Number(amount || 0))

const fieldClass = 'h-10 w-full rounded-lg border border-[var(--line)] bg-white px-3 text-sm'
const labelClass = 'mb-1 block text-sm font-medium text-gray-700'

type InvoiceForm = {
  family_id: string
  student_id: string
  title: string
  description: string
  amount: string
  currency: string
  due_date: string
  period_start: string
  period_end: string
  status: 'sent' | 'draft'
}
const emptyForm: InvoiceForm = {
  family_id: '',
  student_id: '',
  title: '',
  description: '',
  amount: '',
  currency: 'USD',
  due_date: '',
  period_start: '',
  period_end: '',
  status: 'sent',
}
function CoverageFields({
  start,
  end,
  onChange,
}: {
  start: string
  end: string
  onChange: (coverage: { period_start: string; period_end: string }) => void
}) {
  return (
    <fieldset className="grid grid-cols-2 gap-3">
      <legend className={labelClass}>Coverage period</legend>
      <label className="block space-y-1 text-sm">
        <span>Start date</span>
        <Input
          type="date"
          required={Boolean(end)}
          max={end || undefined}
          value={start}
          onChange={(e) => onChange({ period_start: e.target.value, period_end: end })}
        />
      </label>
      <label className="block space-y-1 text-sm">
        <span>End date</span>
        <Input
          type="date"
          required={Boolean(start)}
          min={start || undefined}
          value={end}
          onChange={(e) => onChange({ period_start: start, period_end: e.target.value })}
        />
      </label>
    </fieldset>
  )
}

function LineItemsEditor({
  lineItems,
  setLineItems,
  onAmountChange,
  currency = 'USD',
}: {
  lineItems: InvoiceLineItem[]
  setLineItems: (items: InvoiceLineItem[]) => void
  onAmountChange: (net: number) => void
  currency?: string
}) {
  const [desc, setDesc] = useState('')
  const [amt, setAmt] = useState('')
  const [kind, setKind] = useState<'fee' | 'discount' | 'scholarship' | 'tuition' | 'proration'>('fee')

  const handleAdd = () => {
    const rawVal = parseFloat(amt)
    if (!desc.trim() || isNaN(rawVal) || rawVal === 0) return
    const isCredit = kind === 'discount' || kind === 'scholarship'
    const finalAmt = isCredit ? -Math.abs(rawVal) : Math.abs(rawVal)
    const newItem: InvoiceLineItem = {
      id: `manual_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      description: desc.trim(),
      amount: Math.round(finalAmt * 100) / 100,
      kind,
    }
    const updated = [...lineItems, newItem]
    setLineItems(updated)
    onAmountChange(sumLineItems(updated))
    setDesc('')
    setAmt('')
  }

  const handleRemove = (id: string) => {
    const updated = lineItems.filter((i) => i.id !== id)
    setLineItems(updated)
    onAmountChange(sumLineItems(updated))
  }

  const handleUpdate = (id: string, updates: Partial<InvoiceLineItem>) => {
    const updated = lineItems.map((i) => {
      if (i.id !== id) return i
      return { ...i, ...updates }
    })
    setLineItems(updated)
    onAmountChange(sumLineItems(updated))
  }

  return (
    <div className="rounded-lg border border-[var(--line)] bg-[var(--bg-soft)] p-3.5 space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <p className="text-xs font-bold text-[var(--navy)] uppercase tracking-wider">Itemized Line Items</p>
          <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-bold text-slate-700">
            {lineItems.length}
          </span>
        </div>
        {lineItems.length > 0 && (
          <button
            type="button"
            className="text-xs text-[var(--slate)] hover:text-red-600 transition-colors"
            onClick={() => {
              setLineItems([])
              onAmountChange(0)
            }}
          >
            Clear all
          </button>
        )}
      </div>

      {lineItems.length > 0 ? (
        <div className="space-y-2">
          {lineItems.map((item) => {
            const isNegative = item.amount < 0
            return (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2.5 rounded-md bg-white px-3 py-2 text-xs border border-[var(--line)] shadow-2xs"
              >
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <span
                    className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                      isNegative
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        : 'bg-slate-100 text-[var(--navy)] border border-slate-200'
                    }`}
                  >
                    {item.kind}
                  </span>
                  <input
                    type="text"
                    value={item.description}
                    onChange={(e) => handleUpdate(item.id, { description: e.target.value })}
                    className="w-full bg-transparent font-medium text-[var(--navy)] focus:outline-none focus:ring-1 focus:ring-[var(--emerald)] rounded px-1"
                  />
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <div className="flex items-center">
                    <span className={`font-bold tabular-nums text-xs ${isNegative ? 'text-emerald-700' : 'text-[var(--navy)]'}`}>
                      {isNegative ? '-' : '+'}$
                    </span>
                    <input
                      type="number"
                      step="0.01"
                      value={Math.abs(item.amount)}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value) || 0
                        handleUpdate(item.id, { amount: isNegative ? -Math.abs(val) : Math.abs(val) })
                      }}
                      className={`w-20 bg-transparent text-right font-bold tabular-nums text-xs focus:outline-none focus:ring-1 focus:ring-[var(--emerald)] rounded px-1 ${
                        isNegative ? 'text-emerald-700' : 'text-[var(--navy)]'
                      }`}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemove(item.id)}
                    className="p-1 text-[var(--slate)] hover:text-red-600 transition-colors"
                    title="Remove item"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )
          })}
          <div className="flex items-center justify-between border-t border-[var(--line)] pt-2.5 text-xs font-bold">
            <span className="text-[var(--slate)]">Calculated Net Total</span>
            <span className="text-sm font-black text-[var(--navy)]">
              ${sumLineItems(lineItems).toFixed(2)} {currency}
            </span>
          </div>
        </div>
      ) : (
        <p className="text-xs text-[var(--slate)] italic">
          No itemized lines yet. Use the Tuition Calculator above to build recipe items or add lines manually below.
        </p>
      )}

      {/* Manual line item adder */}
      <details className="text-xs pt-1">
        <summary className="cursor-pointer font-medium text-[var(--navy)] hover:text-[var(--emerald-dark)] select-none">
          + Add custom line item
        </summary>
        <div className="mt-2.5 space-y-2 rounded-md border border-[var(--line)] bg-white p-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div>
              <label className="block text-[10px] font-semibold text-[var(--slate)] mb-1">Type</label>
              <select
                className="w-full h-8 text-xs rounded border border-gray-300 bg-white px-2 text-[var(--navy)]"
                value={kind}
                onChange={(e) => setKind(e.target.value as any)}
              >
                <option value="fee">Fee / Charge (+)</option>
                <option value="tuition">Tuition (+)</option>
                <option value="discount">Discount (-)</option>
                <option value="scholarship">Scholarship Credit (-)</option>
                <option value="proration">Proration</option>
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-semibold text-[var(--slate)] mb-1">Description</label>
              <Input
                placeholder="e.g. Tactile Materials Kit"
                className="h-8 text-xs"
                value={desc}
                onChange={(e) => setDesc(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-[10px] font-semibold text-[var(--slate)] mb-1">Amount ($)</label>
              <Input
                type="number"
                step="0.01"
                placeholder="75.00"
                className="h-8 text-xs"
                value={amt}
                onChange={(e) => setAmt(e.target.value)}
              />
            </div>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="w-full h-7 text-xs font-semibold text-[var(--navy)]"
            onClick={handleAdd}
          >
            Add Line Item
          </Button>
        </div>
      </details>
    </div>
  )
}

const emptyOffline = () => ({
  request_id: '',
  amount: '',
  method: 'bank_transfer',
  check_number: '',
  send_receipt: true,
  date: new Date().toISOString().slice(0, 10),
  reference: '',
  note: '',
})

const ALL_BILLING_CAPABILITIES: BillingScreenCapabilities = {
  onlinePayments: true,
  tuitionPlans: true,
  vouchers: true,
  tabs: ['invoices', 'receipts', 'tuition_plans'],
}

/** The school's billing page: every invoice by status, money totals, and the actions on each. */
export default function OperatorBilling({
  initialInvoices,
  initialOfflinePayments = [],
  families,
  defaultCurrency = 'USD',
  schoolTimeZone = 'UTC',
  initialPlans = STARTER_TUITION_PLANS,
  capabilities = ALL_BILLING_CAPABILITIES,
  initialTab,
  schoolProfile,
}: {
  initialInvoices: OperatorInvoice[]
  initialOfflinePayments?: OperatorOfflinePayment[]
  families: FamilyView[]
  defaultCurrency?: string
  schoolTimeZone?: string
  initialPlans?: TuitionPlan[]
  /** Which billing capabilities this school has on; omitted means everything (legacy behavior). */
  capabilities?: BillingScreenCapabilities
  /** Requested tab, e.g. from the URL; falls back to the first visible tab when hidden or unknown. */
  initialTab?: string
  schoolProfile?: { name: string; logoUrl: string | null }
}) {
  const [invoices, setInvoices] = useState(initialInvoices)
  const [offlinePayments, setOfflinePayments] = useState(initialOfflinePayments)
  const [filter, setFilter] = useState<BillingFilter>('all')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [copyingInvoiceId, setCopyingInvoiceId] = useState<string | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState<InvoiceForm>(emptyForm)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const [offlineInvoice, setOfflineInvoice] = useState<OperatorInvoice | null>(null)
  const [offline, setOffline] = useState(emptyOffline())
  const [offlineError, setOfflineError] = useState('')
  const [checkPhoto, setCheckPhoto] = useState<File | null>(null)
  const [checkPhotoPreview, setCheckPhotoPreview] = useState<string | null>(null)
  useEffect(() => {
    if (!checkPhoto) {
      setCheckPhotoPreview(null)
      return
    }
    const url = URL.createObjectURL(checkPhoto)
    setCheckPhotoPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [checkPhoto])
  const [editing, setEditing] = useState<OperatorInvoice | null>(null)
  const [edit, setEdit] = useState({ title: '', description: '', amount: '', due_date: '', period_start: '', period_end: '' })
  const [editError, setEditError] = useState('')

  // View switch: Invoices, Receipts & Payment History, or Tuition Plans & Voucher Ledger
  const [requestedTab, setBillingTab] = useState<BillingTabKey>(() => resolveBillingTab(initialTab, capabilities.tabs))
  // A hidden tab (capability turned off) always falls back to the first visible one.
  const billingTab = resolveBillingTab(requestedTab, capabilities.tabs)
  const { onlinePayments, tuitionPlans: showPlans, vouchers: showVouchers } = capabilities
  const plansTabLabel = showPlans ? 'Tuition Settings' : 'Vouchers & Aid'
  const [plans, setPlans] = useState<TuitionPlan[]>(initialPlans)
  const [selectedProgram, setSelectedProgram] = useState<BillingProgramFilter>('All Programs')

  // Auto-invoice generation state
  const [showAutoGenerateModal, setShowAutoGenerateModal] = useState(false)
  const [autoGenMonth, setAutoGenMonth] = useState(() => new Date().toISOString().slice(0, 7))
  const [autoGenDueDate, setAutoGenDueDate] = useState(() => `${new Date().toISOString().slice(0, 7)}-15`)
  const [autoGenStatus, setAutoGenStatus] = useState<'draft' | 'open'>('open')
  const [autoGenPreview, setAutoGenPreview] = useState<{
    cycle: { monthYear: string; cycleMonth: string; defaultDueDate: string; period_start: string; period_end: string }
    currency: string
    eligibleCount: number
    alreadyInvoicedCount: number
    totalAmount: number
    students: {
      student_id: string
      student_name: string
      grade_level: string | null
      family_id: string
      parent_email: string
      parent_name: string
      amount: number
      currency: string
      plan_name: string | null
      description: string
      already_invoiced: boolean
      existing_invoice_id: string | null
    }[]
  } | null>(null)
  const [autoGenLoading, setAutoGenLoading] = useState(false)
  const [autoGenSubmitting, setAutoGenSubmitting] = useState(false)
  const [autoGenError, setAutoGenError] = useState('')

  // Receipts search state
  const [receiptSearch, setReceiptSearch] = useState('')
  const [selectedReceipt, setSelectedReceipt] = useState<ReceiptInvoice | null>(null)

  function toReceiptInvoice(inv: OperatorInvoice): ReceiptInvoice {
    return {
      id: inv.id,
      title: inv.title,
      description: inv.description,
      amount: (inv as { amount_paid?: number }).amount_paid != null ? Number((inv as { amount_paid?: number }).amount_paid) : Number(inv.amount || 0),
      currency: inv.currency || 'USD',
      paid_at: inv.paid_at,
      payment_method: inv.payment_method,
      receipt_url: inv.receipt_url,
      students: inv.students ? { first_name: inv.students.first_name || '', last_name: inv.students.last_name || '' } : null,
      period_start: inv.period_start,
      period_end: inv.period_end,
      credit_applied_amount: inv.credit_applied_amount,
      line_items: parseInvoiceLineItems(inv),
    }
  }

  const fetchAutoInvoicePreview = async (month: string) => {
    setAutoGenLoading(true)
    setAutoGenError('')
    try {
      const res = await fetch(`/api/invoices/auto-generate?cycleMonth=${encodeURIComponent(month)}`)
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.error || 'Failed to fetch invoice preview')
      }
      const data = await res.json()
      setAutoGenPreview(data)
      if (data.cycle?.defaultDueDate && !autoGenDueDate) {
        setAutoGenDueDate(data.cycle.defaultDueDate)
      }
    } catch (err) {
      setAutoGenError(err instanceof Error ? err.message : 'Failed to preview invoices')
    } finally {
      setAutoGenLoading(false)
    }
  }

  const handleGenerateAutoInvoices = async () => {
    setAutoGenSubmitting(true)
    setAutoGenError('')
    try {
      const res = await fetch('/api/invoices/auto-generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cycleMonth: autoGenMonth,
          dueDate: autoGenDueDate,
          status: autoGenStatus,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data.error || 'Failed to auto-generate invoices')
      }
      if (Array.isArray(data.invoices) && data.invoices.length > 0) {
        setInvoices((prev) => [...data.invoices, ...prev])
      }
      setFilter(autoGenStatus === 'draft' ? 'draft' : 'open')
      setShowAutoGenerateModal(false)
      setNotice(
        `Generated ${data.count} tuition invoice${data.count === 1 ? '' : 's'} for ${data.cycle?.monthYear || autoGenMonth}.`,
      )
    } catch (err) {
      setAutoGenError(err instanceof Error ? err.message : 'Failed to auto-generate invoices')
    } finally {
      setAutoGenSubmitting(false)
    }
  }

  // Initialize student profiles from families
  const initialStudentProfiles = useMemo<ChildTuitionProfile[]>(() => {
    const list: ChildTuitionProfile[] = []
    for (const fam of families) {
      if (!fam.children) continue
      for (const ch of fam.children) {
        const plan = plans.find((p) => p.id === ch.tuition_plan_id) || null
        list.push({
          student_id: ch.id,
          student_name: `${ch.first_name || ''} ${ch.last_name || ''}`.trim() || 'Student',
          family_id: fam.id,
          family_name: fam.name,
          tuition_plan_id: ch.tuition_plan_id || null,
          plan,
          state_voucher_program: ch.state_voucher_program || 'none',
          state_voucher_id: ch.state_voucher_id || null,
          state_voucher_amount: Number(ch.state_voucher_amount || 0),
          sibling_discount_pct: Number(ch.sibling_discount_pct || 0),
        })
      }
    }
    return list
  }, [families, plans])

  const [studentProfiles, setStudentProfiles] = useState<ChildTuitionProfile[]>(initialStudentProfiles)
  const [schoolDefaultFee, setSchoolDefaultFee] = useState<number | null>(null)
  const [defaultFeeInput, setDefaultFeeInput] = useState<string>('')
  const [savingDefaultFee, setSavingDefaultFee] = useState(false)
  const [defaultFeeNotice, setDefaultFeeNotice] = useState('')

  // Synchronize tuition plans and student profiles from backend API
  useEffect(() => {
    let active = true
    fetch('/api/tuition-plans')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return
        if (Array.isArray(data.plans) && data.plans.length > 0) {
          setPlans(data.plans)
        }
        if (Array.isArray(data.students) && data.students.length > 0) {
          setStudentProfiles(data.students)
        }
        if (data.school_default_fee !== undefined) {
          setSchoolDefaultFee(data.school_default_fee)
          setDefaultFeeInput(data.school_default_fee != null ? String(data.school_default_fee) : '')
        }
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  // Plan Dialog State
  const [showPlanDialog, setShowPlanDialog] = useState(false)
  const [editingPlan, setEditingPlan] = useState<TuitionPlan | null>(null)
  const [planForm, setPlanForm] = useState({
    name: '',
    description: '',
    amount: '',
    currency: defaultCurrency,
    billing_frequency: 'monthly',
    schedule_days: 5,
  })
  const [planSaving, setPlanSaving] = useState(false)
  const [planError, setPlanError] = useState('')

  // Student Plan & Voucher Allocation Dialog State
  const [showStudentDialog, setShowStudentDialog] = useState(false)
  const [editingStudent, setEditingStudent] = useState<ChildTuitionProfile | null>(null)
  const [studentForm, setStudentForm] = useState({
    tuition_plan_id: '',
    state_voucher_program: 'none',
    state_voucher_id: '',
    state_voucher_amount: '',
    sibling_discount_pct: '',
  })
  const [studentSaving, setStudentSaving] = useState(false)
  const [studentError, setStudentError] = useState('')

  // Voucher Ledger Filters
  const [ledgerSearch, setLedgerSearch] = useState('')
  const [ledgerVoucherFilter, setLedgerVoucherFilter] = useState('all')
  const [ledgerScheduleFilter, setLedgerScheduleFilter] = useState('all')

  const handleSaveDefaultFee = async (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    setSavingDefaultFee(true)
    setDefaultFeeNotice('')
    try {
      const parsedFee = defaultFeeInput.trim() === '' ? null : parseFloat(defaultFeeInput)
      if (parsedFee !== null && (Number.isNaN(parsedFee) || parsedFee < 0)) {
        throw new Error('Please enter a valid monthly fee amount.')
      }
      const res = await fetch('/api/tuition-plans', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'set_default_fee',
          monthly_fee: parsedFee,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || 'Failed to update default fee')
      }
      setSchoolDefaultFee(data.school_default_fee)
      setDefaultFeeNotice('Default tuition fee saved.')
      setTimeout(() => setDefaultFeeNotice(''), 4000)
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to save default fee')
    } finally {
      setSavingDefaultFee(false)
    }
  }

  const handleOpenCreatePlan = () => {
    setEditingPlan(null)
    setPlanForm({
      name: '',
      description: '',
      amount: '',
      currency: defaultCurrency,
      billing_frequency: 'monthly',
      schedule_days: 5,
    })
    setPlanError('')
    setShowPlanDialog(true)
  }

  const handleOpenEditPlan = (plan: TuitionPlan) => {
    setEditingPlan(plan)
    setPlanForm({
      name: plan.name,
      description: plan.description || '',
      amount: String(plan.amount),
      currency: plan.currency || defaultCurrency,
      billing_frequency: plan.billing_frequency || 'monthly',
      schedule_days: plan.schedule_days ?? 5,
    })
    setPlanError('')
    setShowPlanDialog(true)
  }

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault()
    setPlanSaving(true)
    setPlanError('')
    try {
      const amountVal = parseFloat(planForm.amount)
      if (Number.isNaN(amountVal) || amountVal < 0) {
        throw new Error('Please enter a valid tuition amount.')
      }
      const payload: Record<string, unknown> = {
        name: planForm.name.trim(),
        description: planForm.description.trim() || null,
        amount: amountVal,
        currency: planForm.currency,
        billing_frequency: planForm.billing_frequency,
        schedule_days: Number(planForm.schedule_days),
      }
      if (editingPlan) {
        payload.id = editingPlan.id
      }
      const res = await fetch('/api/tuition-plans', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || 'Failed to save tuition plan')
      }
      if (data.plan) {
        setPlans((prev) => {
          const idx = prev.findIndex((p) => p.id === data.plan.id)
          if (idx >= 0) {
            const next = [...prev]
            next[idx] = data.plan
            return next
          }
          return [...prev, data.plan]
        })
      }
      setShowPlanDialog(false)
      setNotice(editingPlan ? 'Tuition plan updated.' : 'Tuition plan created.')
    } catch (err) {
      setPlanError(err instanceof Error ? err.message : 'Failed to save plan')
    } finally {
      setPlanSaving(false)
    }
  }

  const handleDeletePlan = async (plan: TuitionPlan) => {
    const assignedCount = studentProfiles.filter((s) => s.tuition_plan_id === plan.id).length
    if (assignedCount > 0) {
      setError('Cannot delete plan with enrolled students.')
      return
    }

    if (!window.confirm(`Are you sure you want to delete the plan "${plan.name}"?`)) {
      return
    }

    try {
      const res = await fetch(`/api/tuition-plans?id=${encodeURIComponent(plan.id)}`, {
        method: 'DELETE',
      })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || 'Failed to delete plan')
      }
      setPlans((prev) => prev.filter((p) => p.id !== plan.id))
      setNotice(`Tuition plan "${plan.name}" deleted.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete plan')
    }
  }

  const handleOpenEditStudent = (profile: ChildTuitionProfile) => {
    setEditingStudent(profile)
    setStudentForm({
      tuition_plan_id: profile.tuition_plan_id || '',
      state_voucher_program: profile.state_voucher_program || 'none',
      state_voucher_id: profile.state_voucher_id || '',
      state_voucher_amount: profile.state_voucher_amount ? String(profile.state_voucher_amount) : '',
      sibling_discount_pct: profile.sibling_discount_pct ? String(profile.sibling_discount_pct) : '',
    })
    setStudentError('')
    setShowStudentDialog(true)
  }

  const handleSaveStudent = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingStudent) return
    setStudentSaving(true)
    setStudentError('')
    try {
      const payload = {
        student_id: editingStudent.student_id,
        tuition_plan_id: studentForm.tuition_plan_id || null,
        state_voucher_program: studentForm.state_voucher_program,
        state_voucher_id: studentForm.state_voucher_id.trim() || null,
        state_voucher_amount: parseFloat(studentForm.state_voucher_amount) || 0,
        sibling_discount_pct: parseFloat(studentForm.sibling_discount_pct) || 0,
      }
      const res = await fetch('/api/tuition-plans', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || 'Failed to assign tuition plan')
      }
      const assignedPlan = plans.find((p) => p.id === payload.tuition_plan_id) || null
      setStudentProfiles((prev) =>
        prev.map((s) =>
          s.student_id === editingStudent.student_id
            ? {
                ...s,
                ...payload,
                plan: assignedPlan,
              }
            : s,
        ),
      )
      setShowStudentDialog(false)
      setNotice(`Updated tuition & voucher settings for ${editingStudent.student_name}.`)
    } catch (err) {
      setStudentError(err instanceof Error ? err.message : 'Failed to update student')
    } finally {
      setStudentSaving(false)
    }
  }

  const filteredStudents = useMemo(() => {
    return studentProfiles.filter((s) => {
      if (selectedProgram !== 'All Programs') {
        if (!s.plan || !matchesTuitionPlanProgram(s.plan, selectedProgram)) {
          return false
        }
      }
      if (ledgerSearch) {
        const query = ledgerSearch.toLowerCase()
        const matchesName = (s.student_name || '').toLowerCase().includes(query)
        const matchesFam = (s.family_name || '').toLowerCase().includes(query)
        const matchesPlan = (s.plan?.name || '').toLowerCase().includes(query)
        if (!matchesName && !matchesFam && !matchesPlan) return false
      }
      if (ledgerScheduleFilter !== 'all') {
        if (ledgerScheduleFilter === 'unassigned') {
          if (s.tuition_plan_id) return false
        } else if (s.tuition_plan_id !== ledgerScheduleFilter) {
          return false
        }
      }
      if (ledgerVoucherFilter !== 'all') {
        if (ledgerVoucherFilter === 'has_voucher') {
          if (!s.state_voucher_program || s.state_voucher_program === 'none') return false
        } else if (s.state_voucher_program !== ledgerVoucherFilter) {
          return false
        }
      }
      return true
    })
  }, [studentProfiles, selectedProgram, ledgerSearch, ledgerScheduleFilter, ledgerVoucherFilter])

  const previewGross = useMemo(() => {
    if (!studentForm.tuition_plan_id) {
      return schoolDefaultFee ?? 0
    }
    const found = plans.find((p) => p.id === studentForm.tuition_plan_id)
    return found ? found.amount : (schoolDefaultFee ?? 0)
  }, [studentForm.tuition_plan_id, plans, schoolDefaultFee])

  const studentBreakdownPreview = useMemo(() => {
    return calculatePlanTuitionBreakdown({
      grossAmount: previewGross,
      siblingDiscountPct: parseFloat(studentForm.sibling_discount_pct) || 0,
      stateVoucherAmount: parseFloat(studentForm.state_voucher_amount) || 0,
    })
  }, [previewGross, studentForm.sibling_discount_pct, studentForm.state_voucher_amount])

  const [search, setSearch] = useState('')
  const [sortBy, setSortBy] = useState<InvoiceSortField>('due_date')
  const [sortDir, setSortDir] = useState<InvoiceSortDirection>('asc')

  const [showCalc, setShowCalc] = useState(false)
  const [lineItems, setLineItems] = useState<InvoiceLineItem[]>([])
  const [editLineItems, setEditLineItems] = useState<InvoiceLineItem[]>([])
  const [calcTarget, setCalcTarget] = useState<'create' | 'edit'>('create')
  const [calcParams, setCalcParams] = useState<TuitionCalculationParams>({
    baseTuition: 1200,
    period: 'monthly',
    enableMilitaryDiscount: false,
    militaryDiscountPercent: 15,
    militaryDiscountAmount: 0,
    enableSiblingDiscount: false,
    siblingDiscountPercent: 10,
    siblingDiscountAmount: 0,
    enableStateScholarship: false,
    scholarshipProgram: 'fl_step_up_pep',
    scholarshipName: 'Florida Step Up / PEP Scholarship',
    scholarshipReference: '',
    scholarshipAmount: 450,
    enableSupplyKitFee: false,
    supplyKitFeeAmount: 75,
    supplyKitFeeDescription: 'Quarterly Tactile Materials & Supply Kit Fee',
    enableProration: false,
    prorationAmount: 0,
    prorationNote: 'Mid-term adjustment',
    discountType: 'none',
    discountLabel: '',
    discountAmount: 0,
    discountPercent: 0,
    voucherProgram: 'none',
    voucherName: '',
    voucherReference: '',
    voucherAmount: 0,
  })
  const [autoAppliedProfile, setAutoAppliedProfile] = useState(false)

  const applyFamilyProfile = (familyId: string) => {
    const pickedFamily = families.find((f) => f.id === familyId)
    if (!pickedFamily) {
      setAutoAppliedProfile(false)
      return
    }

    const profile = parseFamilyBillingProfile(pickedFamily.payment_split_notes, pickedFamily.id)
    const rate = profile.slidingScaleMonthlyRate
    const isNonDefault =
      rate !== undefined ||
      profile.tier !== 'tier_1_full' ||
      profile.voucherProgram !== 'none' ||
      (profile.discountPercent ?? 0) > 0 ||
      (profile.discountAmount ?? 0) > 0

    if (isNonDefault) {
      const tierPreset = SLIDING_SCALE_TIERS[profile.tier || 'tier_1_full']
      const discountPercent =
        profile.discountPercent !== undefined && profile.discountPercent > 0
          ? profile.discountPercent
          : profile.tier !== 'tier_1_full'
            ? tierPreset?.defaultDiscountPercent || 0
            : 0

      const voucherProg = profile.voucherProgram || 'none'
      const voucherName =
        profile.voucherProgramLabel ||
        (voucherProg !== 'none' ? VOUCHER_PROGRAMS[voucherProg]?.defaultName || '' : '')

      setCalcParams((prev) => ({
        ...prev,
        ...(rate !== undefined ? { baseTuition: rate, period: 'monthly' as const } : {}),
        discountType:
          rate !== undefined
            ? 'none'
            : profile.tier !== 'tier_1_full'
            ? 'sliding_scale'
            : discountPercent > 0 || (profile.discountAmount || 0) > 0
              ? 'custom'
              : 'none',
        discountLabel:
          profile.tierLabel || (profile.tier !== 'tier_1_full' ? tierPreset?.label || '' : ''),
        discountPercent: rate === undefined ? discountPercent : 0,
        discountAmount: rate === undefined && discountPercent === 0 ? profile.discountAmount || 0 : 0,
        voucherProgram: voucherProg,
        voucherName: voucherName,
        voucherReference: profile.voucherCaseNumber || '',
        voucherAmount: profile.monthlyVoucherAmount || 0,
      }))
      setAutoAppliedProfile(true)
    } else {
      setAutoAppliedProfile(false)
    }
  }

  const familyInvoiceDefaults = (familyId: string, currency: string) => {
    const family = families.find((candidate) => candidate.id === familyId)
    const profile = parseFamilyBillingProfile(family?.payment_split_notes, familyId)
    if (profile.slidingScaleMonthlyRate === undefined) {
      return { title: '', amount: '', period_start: '', period_end: '' }
    }
    return {
      title: 'Monthly tuition',
      ...monthlyInvoiceCoverage(`${schoolToday(schoolTimeZone).slice(0, 7)}-01`),
      amount: String(calculateFamilyNetTuition({ profile, currency }).netParentDue),
    }
  }

  const today = dayString()

  const programFilteredInvoices = useMemo(() => {
    if (selectedProgram === 'All Programs') return invoices
    return invoices.filter((inv) =>
      matchesInvoiceProgram(
        { ...inv, line_items: parseInvoiceLineItems(inv) },
        selectedProgram,
        studentProfiles,
      ),
    )
  }, [invoices, selectedProgram, studentProfiles])

  const filteredPlans = useMemo(() => {
    if (selectedProgram === 'All Programs') return plans
    return plans.filter((p) => matchesTuitionPlanProgram(p, selectedProgram))
  }, [plans, selectedProgram])

  const programCounts = useMemo(() => {
    const isPlans = billingTab === 'tuition_plans'
    const counts: Record<BillingProgramFilter, number> = {
      'All Programs': isPlans ? plans.length : invoices.length,
      'Farm & Forest': 0,
      'Wild Willow': 0,
      'Little Willows': 0,
      'Summer Camps': 0,
    }
    for (const prog of BILLING_PROGRAM_OPTIONS) {
      if (prog === 'All Programs') continue
      if (isPlans) {
        counts[prog] = plans.filter((p) => matchesTuitionPlanProgram(p, prog)).length
      } else {
        counts[prog] = invoices.filter((inv) =>
          matchesInvoiceProgram(
            { ...inv, line_items: parseInvoiceLineItems(inv) },
            prog,
            studentProfiles,
          ),
        ).length
      }
    }
    return counts
  }, [billingTab, plans, invoices, studentProfiles])

  const counts = useMemo(() => countByFilter(programFilteredInvoices, today), [programFilteredInvoices, today])
  const sendable = programFilteredInvoices.filter((i) => i.status === 'draft' && Number(i.amount) > 0).length
  const offlinePaymentsByInvoice = useMemo(() => {
    const byInvoice = new Map<string, OperatorOfflinePayment[]>()
    for (const payment of offlinePayments) {
      const group = byInvoice.get(payment.invoice_id) ?? []
      group.push(payment)
      byInvoice.set(payment.invoice_id, group)
    }
    return byInvoice
  }, [offlinePayments])
  const totals = useMemo(() => {
    const collectionPayments = programFilteredInvoices.flatMap((invoice) =>
      (offlinePaymentsByInvoice.get(invoice.id) ?? []).map((payment) => ({
        amount: payment.amount,
        paid_at: payment.paid_at,
        currency: invoice.currency,
      })),
    )
    return summarize(programFilteredInvoices, today, collectionPayments)
  }, [programFilteredInvoices, offlinePaymentsByInvoice, today])
  const financialMetrics = useMemo(() => calculateFinancialMetrics(programFilteredInvoices), [programFilteredInvoices])
  const familyByEmail = useMemo(
    () => new Map(families.map((family) => [family.email.toLowerCase(), family.name])),
    [families],
  )
  const paidInvoices = useMemo(() => {
    return programFilteredInvoices.filter((i) => i.status === 'paid')
  }, [programFilteredInvoices])

  const filteredReceipts = useMemo(() => {
    const q = receiptSearch.toLowerCase().trim()
    if (!q) return paidInvoices
    return paidInvoices.filter((inv) => {
      const familyName = (familyByEmail.get(inv.parent_email.toLowerCase()) || '').toLowerCase()
      const parentEmail = (inv.parent_email || '').toLowerCase()
      const studentName = inv.students
        ? `${inv.students.first_name || ''} ${inv.students.last_name || ''}`.toLowerCase()
        : ''
      const title = (inv.title || '').toLowerCase()
      const ref = (inv.payment_reference || '').toLowerCase()
      const id = (inv.id || '').toLowerCase()
      return (
        familyName.includes(q) ||
        parentEmail.includes(q) ||
        studentName.includes(q) ||
        title.includes(q) ||
        ref.includes(q) ||
        id.includes(q)
      )
    })
  }, [paidInvoices, receiptSearch, familyByEmail])
  const shown = useMemo(() => {
    const list = programFilteredInvoices.filter((invoice) => matchesFilter(invoice, filter, today))
    const searched = search ? searchInvoices(list, search, familyByEmail) : list
    return sortInvoices(searched, sortBy, sortDir, familyByEmail)
  }, [programFilteredInvoices, filter, search, sortBy, sortDir, today, familyByEmail])
  const chosenFamily = families.find((family) => family.id === form.family_id)

  const downloadCsv = () => {
    const csvContent = exportInvoicesCsv(shown, familyByEmail)
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.setAttribute('href', url)
    link.setAttribute('download', `doodlepad-invoices-${filter}-${today}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  const splitPay = useMemo(
    () => calculateSplitPaySummary(invoices, familyByEmail),
    [invoices, familyByEmail],
  )

  const downloadVouchersCsv = () => {
    const csvContent = exportVoucherClaimsCsv(splitPay.claims)
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.setAttribute('href', url)
    link.setAttribute('download', `doodlepad-voucher-claims-${today}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  const applyCalculation = () => {
    const res = calculateTuitionBreakdown(calcParams)
    if (calcTarget === 'create') {
      setForm((prev) => ({
        ...prev,
        amount: String(res.finalAmount),
        description: prev.description ? `${prev.description}\n\n${res.breakdownText}` : res.breakdownText,
      }))
    } else {
      setEdit((prev) => ({
        ...prev,
        amount: String(res.finalAmount),
        description: prev.description ? `${prev.description}\n\n${res.breakdownText}` : res.breakdownText,
      }))
    }
    setShowCalc(false)
  }

  const applyAsLineItems = () => {
    const items = buildTuitionRecipe(calcParams)
    const net = sumLineItems(items)
    if (calcTarget === 'create') {
      setLineItems(items)
      setForm((prev) => ({ ...prev, amount: String(net) }))
    } else {
      setEditLineItems(items)
      setEdit((prev) => ({ ...prev, amount: String(net) }))
    }
    setShowCalc(false)
  }

  const replace = (next: OperatorInvoice) =>
    setInvoices((current) => current.map((invoice) => (invoice.id === next.id ? next : invoice)))

  const changeStatus = async (invoice: OperatorInvoice, status: 'sent' | 'void') => {
    setBusyId(invoice.id)
    setError('')
    setNotice('')
    try {
      const res = await fetch('/api/invoices', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: invoice.id, status }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.invoice) {
        setError(data.error || 'That did not save. Please try again.')
        return
      }
      replace(data.invoice)
      setNotice(
        status === 'sent'
          ? `Invoice sent to the family${data.emailing ? ' and emailed to them' : ''}.`
          : `Invoice "${invoice.title}" voided. Moved to Void filter.`,
      )
    } catch {
      setError('That did not save. Check your connection and try again.')
    } finally {
      setBusyId(null)
    }
  }

  const remind = async (invoice: OperatorInvoice) => {
    setBusyId(invoice.id)
    setError('')
    setNotice('')
    try {
      const res = await fetch(`/api/invoices/${invoice.id}/remind`, { method: 'POST' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error || 'The reminder could not be sent. Please try again.')
        return
      }
      replace({ ...invoice, last_reminder_at: data.reminded_at })
      setNotice(`Reminder emailed to ${familyByEmail.get(invoice.parent_email.toLowerCase()) ?? invoice.parent_email}.`)
    } catch {
      setError('The reminder could not be sent. Check your connection and try again.')
    } finally {
      setBusyId(null)
    }
  }

  const copyPaymentLink = async (invoice: OperatorInvoice) => {
    setCopyingInvoiceId(invoice.id)
    setError('')
    try {
      const fallbackUrl = `${window.location.origin}/parents/billing?invoice_id=${invoice.id}`
      const res = await fetch(`/api/invoices/${invoice.id}/checkout`, { method: 'POST' })
      const data = await res.json().catch(() => ({}))

      let linkToCopy = fallbackUrl
      if (res.ok && data.url) {
        linkToCopy = data.url
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(linkToCopy)
        }
        setNotice('Payment link copied to clipboard! You can share this directly with the family.')
      } else {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(linkToCopy)
        }
        if (data.error) {
          setNotice(
            `Payment link copied to clipboard! You can share this directly with the family. (Note: ${data.error})`,
          )
        } else {
          setNotice('Payment link copied to clipboard! You can share this directly with the family.')
        }
      }
    } catch {
      try {
        const fallbackUrl = `${window.location.origin}/parents/billing?invoice_id=${invoice.id}`
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(fallbackUrl)
          setNotice('Payment link copied to clipboard! You can share this directly with the family.')
        } else {
          setError('Could not copy payment link to clipboard.')
        }
      } catch {
        setError('Could not copy payment link to clipboard.')
      }
    } finally {
      setCopyingInvoiceId(null)
    }
  }

  const saveEdit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!editing) return
    setSaving(true)
    setEditError('')
    try {
      const finalDescription = editLineItems.length > 0
        ? serializeInvoiceWithLineItems(edit.description, editLineItems)
        : edit.description
      const res = await fetch('/api/invoices', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editing.id,
          edit: {
            ...edit,
            description: finalDescription,
            line_items: editLineItems.length > 0 ? editLineItems : undefined,
          },
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.invoice) {
        setEditError(data.error || 'Could not save the draft.')
        return
      }
      replace(data.invoice)
      setEditing(null)
      setEditLineItems([])
      setNotice('Draft updated.')
    } catch {
      setEditError('Could not save the draft. Check your connection and try again.')
    } finally {
      setSaving(false)
    }
  }

  const sendAllDrafts = async () => {
    setBusyId('all')
    setError('')
    setNotice('')
    try {
      const res = await fetch('/api/invoices', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ send_all_drafts: true }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !Array.isArray(data.invoices)) {
        setError(data.error || 'The drafts could not be sent. Please try again.')
        return
      }
      const sent = new Map((data.invoices as OperatorInvoice[]).map((i) => [i.id, i]))
      setInvoices((current) => current.map((i) => sent.get(i.id) ?? i))
      setNotice(
        `${sent.size} invoice${sent.size === 1 ? '' : 's'} sent to families${data.emailing ? ' and emailed to them' : ''}.`,
      )
      setFilter('open')
    } catch {
      setError('The drafts could not be sent. Check your connection and try again.')
    } finally {
      setBusyId(null)
    }
  }

  const createInvoice = async (event: React.FormEvent) => {
    event.preventDefault()
    setSaving(true)
    setFormError('')
    try {
      const finalDescription = lineItems.length > 0
        ? serializeInvoiceWithLineItems(form.description, lineItems)
        : form.description
      const res = await fetch('/api/invoices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          description: finalDescription,
          line_items: lineItems.length > 0 ? lineItems : undefined,
          student_id: form.student_id || null,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.invoice) {
        setFormError(data.error || 'Could not save the invoice.')
        return
      }
      setInvoices((current) => [data.invoice, ...current])
      setFilter(form.status === 'draft' ? 'draft' : 'open')
      setNotice(
        form.status === 'draft'
          ? 'Draft saved.'
          : `Invoice sent to the family${data.emailing ? ' and emailed to them' : ''}.`,
      )
      setForm(emptyForm)
      setLineItems([])
      setShowForm(false)
    } catch {
      setFormError('Could not save the invoice. Check your connection and try again.')
    } finally {
      setSaving(false)
    }
  }

  const recordOffline = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!offlineInvoice) return
    setSaving(true)
    setOfflineError('')
    try {
      const body = new FormData()
      for (const [key, value] of Object.entries(offline)) body.append(key, String(value))
      if (offline.method === 'check' && checkPhoto) body.append('check_photo', checkPhoto)
      const res = await fetch(`/api/invoices/${offlineInvoice.id}/offline-payment`, {
        method: 'POST',
        body,
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.invoice) {
        setOfflineError(data.error || 'Could not record the payment.')
        return
      }
      replace(data.invoice)
      const payment = data.payment as OperatorOfflinePayment | null
      if (payment) {
        setOfflinePayments((existing) => [
          payment,
          ...existing.filter((entry) => entry.id !== payment.id),
        ])
      }
      setOfflineInvoice(null)
      setCheckPhoto(null)
      const message = data.invoice.status === 'paid'
        ? 'Payment recorded. The invoice is paid.'
        : 'Payment recorded. The invoice has a remaining balance.'
      setNotice(data.warning ? `${message} ${data.warning}` : message)
    } catch {
      setOfflineError('Could not record the payment. Check your connection and try again.')
    } finally {
      setSaving(false)
    }
  }

  const emptyText: Record<BillingFilter, string> = {
    all: 'No invoices have been created yet.',
    open: 'No open invoices. Create one when tuition or fees are due.',
    overdue: 'Nothing is overdue.',
    draft:
      'No drafts. Once you set a monthly fee in Settings, tuition drafts appear here before the 1st for you to review.',
    paid: 'Paid invoices appear here.',
    void: 'Voided invoices appear here.',
  }

  return (
    <div className="mx-auto max-w-6xl p-4 md:p-8">
      <div className="mb-6 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Tuition & Invoices</h1>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={families.length === 0}
            onClick={() => {
              setShowAutoGenerateModal(true)
              fetchAutoInvoicePreview(autoGenMonth)
            }}
          >
            <Receipt className="mr-2 h-4 w-4 text-[var(--navy)]" />
            Auto-create invoices
          </Button>
          <Button
            disabled={families.length === 0}
            onClick={() => {
              const familyId = families.length === 1 ? families[0].id : ''
              setForm({
                ...emptyForm,
                ...familyInvoiceDefaults(familyId, defaultCurrency),
                currency: defaultCurrency,
                family_id: familyId,
              })
              applyFamilyProfile(familyId)
              setFormError('')
              setShowForm(true)
            }}
          >
            <Plus className="mr-2 h-4 w-4" />
            New invoice
          </Button>
        </div>
      </div>

      {families.length === 0 && (
        <p className="mb-4 rounded-lg bg-[var(--bg)] px-4 py-3 text-sm text-[var(--slate)]">
          Invoices are addressed to a family.{' '}
          <Link href="/families" className="font-semibold underline">
            Add a family
          </Link>{' '}
          to start billing.
        </p>
      )}

      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-[13px] border border-[var(--line)] bg-white p-3.5 shadow-sm">
          <p className="text-xs font-medium text-[var(--slate)]">Gross Billed</p>
          <p className="mt-1 text-lg font-bold tabular-nums text-[var(--navy)]">
            ${financialMetrics.grossBilled.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--slate)]">Scheduled charges before discounts</p>
        </div>
        <div className="rounded-[13px] border border-[var(--line)] bg-white p-3.5 shadow-sm">
          <p className="text-xs font-medium text-[var(--slate)]">Discounts & Scholarships</p>
          <p className="mt-1 text-lg font-bold tabular-nums text-emerald-700">
            -${financialMetrics.discountsGranted.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--slate)]">
            {financialMetrics.voucherCredits > 0
              ? `Incl. $${financialMetrics.voucherCredits.toFixed(2)} voucher credits`
              : 'Institutional & sibling deductions'}
          </p>
        </div>
        <div className="rounded-[13px] border border-[var(--line)] bg-white p-3.5 shadow-sm">
          <p className="text-xs font-medium text-[var(--slate)]">Net Collected</p>
          <p className="mt-1 text-lg font-bold tabular-nums text-blue-700">
            ${financialMetrics.totalPaid.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--slate)]">
            Total cleared and paid
          </p>
        </div>
        <div className="rounded-[13px] border border-[var(--line)] bg-white p-3.5 shadow-sm">
          <p className="text-xs font-medium text-[var(--slate)]">Net Outstanding</p>
          <p className={`mt-1 text-lg font-bold tabular-nums ${financialMetrics.totalOutstanding > 0 ? 'text-amber-700' : 'text-[var(--navy)]'}`}>
            ${financialMetrics.totalOutstanding.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--slate)]">
            Open balance across {invoices.filter((i) => i.status === 'sent').length} invoices
          </p>
        </div>
      </div>

      <dl className="mb-4 flex flex-wrap gap-x-6 gap-y-2 rounded-[13px] border border-[var(--line)] bg-white px-4 py-3 text-sm">
        {(
          [
            ['outstanding', 'Outstanding'],
            ['overdue', 'Overdue'],
            ['collected', 'Collected this month'],
          ] as const
        ).map(([key, label]) => {
          const rows = totals.filter((total) => total[key] > 0)
          return (
            <div key={key}>
              <dt className="text-[var(--slate)]">{label}</dt>
              <dd className={`mt-1 font-semibold tabular-nums ${key === 'overdue' && rows.length ? 'text-red-700' : 'text-[var(--navy)]'}`}>
                {rows.length ? rows.map((total) => money(total[key], total.currency)).join(' · ') : '—'}
              </dd>
            </div>
          )
        })}
        {showVouchers && splitPay.totalVoucherClaims > 0 && (
          <div>
            <dt className="text-[var(--slate)]">Voucher claims</dt>
            <dd className="mt-1 font-semibold tabular-nums text-[var(--navy)]">
              {splitPay.claims.length} · ${splitPay.totalVoucherClaims.toFixed(2)}
            </dd>
          </div>
        )}
      </dl>

      {notice && (
        <p
          role="status"
          className="mb-4 rounded-lg bg-[var(--emerald-tint)] px-4 py-3 text-sm text-[var(--emerald-dark)]"
        >
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      )}

      <div className="mb-6 flex border-b border-[var(--line)]">
        <button
          type="button"
          onClick={() => setBillingTab('invoices')}
          className={`flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition-colors ${
            billingTab === 'invoices'
              ? 'border-[var(--navy)] text-[var(--navy)]'
              : 'border-transparent text-[var(--slate)] hover:text-[var(--navy)]'
          }`}
        >
          <FileText className="h-4 w-4" />
          Invoices
          <Badge variant="outline" className="ml-1 text-xs">
            {programFilteredInvoices.length}
          </Badge>
        </button>
        <button
          type="button"
          onClick={() => setBillingTab('receipts')}
          className={`flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition-colors ${
            billingTab === 'receipts'
              ? 'border-[var(--navy)] text-[var(--navy)]'
              : 'border-transparent text-[var(--slate)] hover:text-[var(--navy)]'
          }`}
        >
          <Receipt className="h-4 w-4" />
          Receipts & Payment History
          <Badge variant="outline" className="ml-1 text-xs">
            {paidInvoices.length}
          </Badge>
        </button>
        {capabilities.tabs.includes('tuition_plans') && (
          <button
            type="button"
            onClick={() => setBillingTab('tuition_plans')}
            className={`flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition-colors ${
              billingTab === 'tuition_plans'
                ? 'border-[var(--navy)] text-[var(--navy)]'
                : 'border-transparent text-[var(--slate)] hover:text-[var(--navy)]'
            }`}
          >
            <Layers className="h-4 w-4" />
            {plansTabLabel}
            <Badge variant="outline" className="ml-1 text-xs">
              {filteredPlans.length}
            </Badge>
          </button>
        )}
      </div>

      {/* Program filter pill bar */}
      <div className="mb-6 flex flex-wrap items-center gap-2" data-testid="billing-program-filter">
        <span className="text-xs font-semibold uppercase tracking-wider text-[var(--slate)] mr-1">
          Program:
        </span>
        {BILLING_PROGRAM_OPTIONS.map((prog) => {
          const isSelected = selectedProgram === prog
          const count = programCounts[prog]
          return (
            <button
              key={prog}
              type="button"
              onClick={() => setSelectedProgram(prog)}
              aria-pressed={isSelected}
              className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                isSelected
                  ? 'bg-[var(--navy)] text-white shadow-sm'
                  : 'border border-[var(--line)] bg-[var(--bg-soft)] text-[var(--navy)] hover:bg-white hover:border-[var(--slate-light)]'
              }`}
            >
              <span>{prog}</span>
              <span
                className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                  isSelected ? 'bg-white/20 text-white' : 'bg-slate-200 text-[var(--navy)]'
                }`}
              >
                {count}
              </span>
            </button>
          )
        })}
      </div>

      {billingTab === 'invoices' && (
        <>
          <div className="mb-4">
            {/* Search + filter + sort row */}
            <div className="flex flex-wrap items-end gap-3">
              <div className="min-w-0 grow basis-64">
                <label htmlFor="billing-search" className="mb-1 block text-xs font-semibold text-[var(--navy)]">
                  Search invoices
                </label>
                <div className="relative">
                  <Search aria-hidden="true" className="absolute left-3 top-2.5 h-4 w-4 text-[var(--slate)]" />
                  <Input id="billing-search" type="search" placeholder="Family, student, title or reference" value={search}
                    onChange={(e) => setSearch(e.target.value)} className="h-9 pl-9" />
                </div>
              </div>
              <div>
                <label htmlFor="billing-status-filter" className="mb-1 block text-xs font-semibold text-[var(--navy)]">
                  Status
                </label>
                <select
                  id="billing-status-filter"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value as BillingFilter)}
                  className="h-9 rounded-lg border border-[var(--line)] bg-white px-3 text-sm text-[var(--navy)]"
                >
                  {BILLING_FILTERS.map((f) => (
                    <option key={f} value={f}>
                      {FILTER_LABELS[f]} ({counts[f]})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="billing-sort" className="mb-1 block text-xs font-semibold text-[var(--navy)]">Sort by</label>
                <select id="billing-sort" value={`${sortBy}:${sortDir}`}
                  className="h-9 rounded-lg border border-[var(--line)] bg-white px-3 text-sm text-[var(--navy)]"
                  onChange={(e) => {
                    const option = invoiceSorts.find(({ field, direction }) => e.target.value === `${field}:${direction}`)
              if (option) {
                setSortBy(option.field)
                setSortDir(option.direction)
              }
            }}>
            {invoiceSorts.map(({ field, direction, label }) => (
              <option key={`${field}:${direction}`} value={`${field}:${direction}`}>{label}</option>
            ))}
          </select>
        </div>
        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild>
            <Button type="button" variant="outline" className="h-9">
              Actions <ChevronDown aria-hidden="true" className="ml-1.5 h-4 w-4" />
            </Button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content align="end" sideOffset={4} className="z-50 min-w-52 rounded-[12px] border border-[var(--line)] bg-white p-1 shadow-[var(--shadow-hover)]">
              <DropdownMenu.Item
                className={billingMenuItem}
                disabled={families.length === 0}
                onSelect={() => {
                  setShowAutoGenerateModal(true)
                  fetchAutoInvoicePreview(autoGenMonth)
                }}
              >
                <Receipt aria-hidden="true" className="h-4 w-4" /> Auto-generate tuition invoices
              </DropdownMenu.Item>
              <DropdownMenu.Item className={billingMenuItem} disabled={!shown.length} onSelect={downloadCsv}>
                <Download aria-hidden="true" className="h-4 w-4" /> Export filtered invoices CSV
              </DropdownMenu.Item>
              {showVouchers && (
                <DropdownMenu.Item className={billingMenuItem} disabled={!splitPay.claims.length} onSelect={downloadVouchersCsv}>
                  <Download aria-hidden="true" className="h-4 w-4" /> Export voucher claims CSV
                </DropdownMenu.Item>
              )}
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
        </div>
      </div>

      {filter === 'draft' && counts.draft > 0 && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-[var(--bg-soft)] px-4 py-3">
          <p className="text-sm text-[var(--slate)]">
            Review each draft, edit the amount or due date if needed, then send. Families see an
            invoice only after you send it. Drafts with no amount are skipped until you set one.
          </p>
          <Button size="sm" disabled={busyId === 'all' || sendable === 0} onClick={sendAllDrafts}>
            {busyId === 'all' ? 'Sending…' : `Send all ${sendable} ready ${sendable === 1 ? 'draft' : 'drafts'}`}
          </Button>
        </div>
      )}

      {shown.length === 0 ? (
        <div className="rounded-xl border border-dashed border-gray-200 bg-white py-14 text-center">
          <CreditCard className="mx-auto mb-3 h-10 w-10 text-gray-300" />
          <p className="font-medium text-gray-500">
            {search
              ? `No invoices matching "${search}" found in ${FILTER_LABELS[filter]}.`
              : selectedProgram !== 'All Programs'
              ? `No invoices found for ${selectedProgram} in ${FILTER_LABELS[filter]}.`
              : emptyText[filter]}
          </p>
          {selectedProgram !== 'All Programs' && !search && (
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <Button size="sm" variant="outline" onClick={() => setSelectedProgram('All Programs')}>
                View All Programs
              </Button>
            </div>
          )}
          {search && (
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <Button size="sm" variant="outline" onClick={() => setSearch('')}>
                Clear search
              </Button>
              {filter !== 'all' && (
                <Button size="sm" variant="outline" onClick={() => { setFilter('all'); setSearch('') }}>
                  Search across all invoices
                </Button>
              )}
            </div>
          )}
          {!search && filter === 'open' && counts.void > 0 && (
            <div className="mt-4 flex flex-col items-center justify-center gap-3">
              <p className="text-sm text-[var(--slate)]">
                You have <span className="font-semibold text-[var(--navy)]">{counts.void}</span> voided invoice{counts.void === 1 ? '' : 's'}.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <Button size="sm" variant="outline" onClick={() => setFilter('void')}>
                  View Voided Invoices ({counts.void})
                </Button>
                <Button size="sm" variant="outline" onClick={() => setFilter('all')}>
                  View All Invoices ({counts.all})
                </Button>
              </div>
            </div>
          )}
          {!search && filter === 'open' && counts.void === 0 && counts.paid > 0 && (
            <div className="mt-4 flex flex-col items-center justify-center gap-3">
              <p className="text-sm text-[var(--slate)]">
                All <span className="font-semibold text-[var(--navy)]">{counts.paid}</span> invoice{counts.paid === 1 ? ' is' : 's are'} marked paid.
              </p>
              <Button size="sm" variant="outline" onClick={() => setFilter('paid')}>
                View Paid Invoices ({counts.paid})
              </Button>
            </div>
          )}
          {!search && filter === 'open' && counts.void === 0 && counts.paid === 0 && counts.draft > 0 && (
            <div className="mt-4 flex flex-col items-center justify-center gap-3">
              <p className="text-sm text-[var(--slate)]">
                You have <span className="font-semibold text-[var(--navy)]">{counts.draft}</span> draft invoice{counts.draft === 1 ? '' : 's'}. Switch to Drafts or Send all drafts.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <Button size="sm" variant="outline" onClick={() => setFilter('draft')}>
                  Switch to Drafts
                </Button>
                {sendable > 0 && (
                  <Button size="sm" disabled={busyId === 'all'} onClick={sendAllDrafts}>
                    {busyId === 'all' ? 'Sending…' : `Send all ${sendable} ready ${sendable === 1 ? 'draft' : 'drafts'}`}
                  </Button>
                )}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {shown.map((invoice) => {
            const late = isOverdue(invoice, today)
            const familyName = familyByEmail.get(invoice.parent_email.toLowerCase())
            const coverage = invoiceCoverageLabel(invoice)
            const checkoutStarted = Boolean(invoice.stripe_checkout_session_id)
            const busy = busyId === invoice.id
            return (
              <Card key={invoice.id}>
                <CardContent className="p-2.5 sm:px-4 sm:py-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                    {/* Left: Details */}
                    <div className="min-w-0 flex-1">
                      {/* Line 1: Badge + Title */}
                      <div className="flex flex-wrap items-center gap-2">
                        {late ? (
                          <Badge variant="destructive" className="text-[11px] px-2 py-0.5">Overdue</Badge>
                        ) : (
                          <Badge
                            variant={
                              invoice.status === 'paid'
                                ? 'success'
                                : invoice.status === 'sent'
                                  ? 'warning'
                                  : 'secondary'
                            }
                            className="text-[11px] px-2 py-0.5"
                          >
                            {invoice.status === 'sent' ? 'Open' : invoice.status === 'paid' ? 'Paid' : invoice.status === 'draft' ? 'Draft' : invoice.status}
                          </Badge>
                        )}
                        <span className="font-semibold text-sm text-[var(--navy)]">{invoice.title}</span>
                      </div>
                      {/* Line 2: Compact metadata subline */}
                      <div className="text-xs text-[var(--slate)] flex flex-wrap items-center gap-1.5 mt-0.5">
                        <span>{familyName ?? invoice.parent_email}</span>
                        {invoice.status === 'paid' && invoice.paid_at && (
                          <span>· Paid {new Date(invoice.paid_at).toLocaleDateString()}</span>
                        )}
                        {invoice.status !== 'paid' && invoice.due_date && (
                          <span>· Due {new Date(`${invoice.due_date}T12:00:00`).toLocaleDateString()}</span>
                        )}
                        {coverage && (
                          <span>· {coverage.replace(/^Coverage Period:\s*/i, '')}</span>
                        )}
                        {Number(invoice.credit_applied_amount) > 0 && (
                          <span>· Credit {money(Number(invoice.credit_applied_amount), invoice.currency || 'USD')}</span>
                        )}
                      </div>
                      {/* Offline payment note */}
                      {invoice.status === 'sent' && Number(invoice.offline_paid_amount || 0) > 0 && (
                        <p className="text-xs text-[var(--slate)] mt-0.5">
                          {money(invoice.offline_paid_amount ?? 0, invoice.currency || 'USD')} received offline
                          {invoice.payment_reference ? ` · ${invoice.payment_reference}` : ''}
                        </p>
                      )}
                      {/* Check photo links */}
                      {offlinePaymentsByInvoice.get(invoice.id)?.filter((payment) => payment.has_check_photo).map((payment) => (
                        <a
                          key={payment.id}
                          href={`/api/invoices/${invoice.id}/offline-payment?photo=${payment.id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-0.5 mr-2 inline-block text-xs font-semibold text-[var(--navy)] underline"
                        >
                          View check {payment.check_number} photo
                        </a>
                      ))}
                      {/* Reminder / checkout warning */}
                      {invoice.status === 'sent' && invoice.last_reminder_at && (
                        <p className="text-xs text-[var(--slate)] mt-0.5">
                          Last reminded {new Date(invoice.last_reminder_at).toLocaleDateString()}
                        </p>
                      )}
                      {checkoutStarted && (
                        <p className="text-xs text-[var(--slate)] mt-0.5">
                          Family started paying online. Void or record payment to end that checkout.
                        </p>
                      )}
                    </div>
                    {/* Right: Amount + Actions */}
                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right">
                        <p className="font-bold text-base sm:text-lg text-[var(--navy)]">
                          {money(invoice.status === 'sent' ? invoiceBalanceDue(invoice) : invoice.amount, invoice.currency || 'USD')}
                        </p>
                        {invoice.status === 'draft' && !(Number(invoice.amount) > 0) && (
                          <p className="text-xs font-semibold text-amber-800">Amount needed</p>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        {invoice.status === 'paid' && (
                          <Button
                            variant="outline"
                            className="h-7 text-xs px-2.5"
                            onClick={() => setSelectedReceipt(toReceiptInvoice(invoice))}
                          >
                            <Receipt className="mr-1 h-3 w-3" />
                            View receipt
                          </Button>
                        )}
                        {invoice.status === 'draft' && (
                          <Button
                            className="h-7 text-xs px-2.5"
                            disabled={busy || !(Number(invoice.amount) > 0)}
                            onClick={() => changeStatus(invoice, 'sent')}
                          >
                            Send
                          </Button>
                        )}
                        {invoice.status === 'draft' && !checkoutStarted && (
                          <Button
                            variant="outline"
                            className="h-7 text-xs px-2.5"
                            disabled={busy}
                            onClick={() => {
                              setEditError('')
                              const parsedItems = parseInvoiceLineItems(invoice)
                              setEditLineItems(parsedItems)
                              setEdit({
                                title: invoice.title,
                                description: cleanInvoiceDescription(invoice.description ?? ''),
                                amount: String(Number(invoice.amount)),
                                due_date: invoice.due_date ?? '',
                                period_start: invoice.period_start ?? '',
                                period_end: invoice.period_end ?? '',
                              })
                              setEditing(invoice)
                            }}
                          >
                            Edit
                          </Button>
                        )}
                        {invoice.status === 'sent' && (
                          <Button
                            className="h-7 text-xs px-2.5"
                            disabled={busy}
                            onClick={() => {
                              setOfflineError('')
                              setCheckPhoto(null)
                              setOffline({
                                ...emptyOffline(),
                                request_id: crypto.randomUUID(),
                                amount: invoiceBalanceDue(invoice).toFixed(2),
                              })
                              setOfflineInvoice(invoice)
                            }}
                          >
                            Record payment
                          </Button>
                        )}
                        {invoice.status === 'sent' && (
                          <Button
                            variant="outline"
                            className="h-7 text-xs px-2.5 gap-1"
                            disabled={busy || copyingInvoiceId === invoice.id}
                            onClick={() => copyPaymentLink(invoice)}
                          >
                            <Copy className="h-3 w-3" />
                            {copyingInvoiceId === invoice.id ? 'Copying…' : 'Copy link'}
                          </Button>
                        )}
                        {invoice.status === 'sent' && (
                          <Button
                            variant="outline"
                            className="h-7 text-xs px-2.5"
                            disabled={busy}
                            onClick={() => remind(invoice)}
                          >
                            Remind
                          </Button>
                        )}
                        {invoice.status !== 'paid' && !Number(invoice.offline_paid_amount || 0) && (
                          <Button
                            variant="ghost"
                            className="h-7 text-xs px-2.5 text-slate-500 hover:text-red-600"
                            disabled={busy}
                            onClick={() => changeStatus(invoice, 'void')}
                          >
                            {checkoutStarted ? 'Cancel & void' : 'Void'}
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}
      </>
      )}

      {billingTab === 'receipts' && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-[var(--slate)]" />
              <Input
                type="search"
                placeholder="Search receipts by family, student, or reference..."
                value={receiptSearch}
                onChange={(e) => setReceiptSearch(e.target.value)}
                className="pl-9"
              />
            </div>
            <p className="text-sm text-[var(--slate)]">
              Showing <span className="font-semibold text-[var(--navy)]">{filteredReceipts.length}</span> of{' '}
              <span className="font-semibold text-[var(--navy)]">{paidInvoices.length}</span> paid receipt
              {paidInvoices.length === 1 ? '' : 's'}
            </p>
          </div>

          {filteredReceipts.length === 0 ? (
            <div className="rounded-[13px] border border-dashed border-[var(--line)] bg-white p-8 text-center text-sm text-[var(--slate)]">
              {receiptSearch
                ? `No receipts matching "${receiptSearch}".`
                : onlinePayments
                  ? 'No receipts recorded yet. When invoices are paid online via Stripe or offline payments are recorded, receipts will appear here.'
                  : 'No receipts recorded yet. When you record a payment on an invoice, its receipt will appear here.'}
            </div>
          ) : (
            <div className="space-y-3">
              {filteredReceipts.map((invoice) => {
                const receiptUrl = getInvoiceReceiptUrl(invoice)
                const familyName = familyByEmail.get(invoice.parent_email.toLowerCase()) || invoice.parent_email
                const studentDisplayName = invoice.students
                  ? `${invoice.students.first_name || ''} ${invoice.students.last_name || ''}`.trim()
                  : null
                const paidDateStr = invoice.paid_at
                  ? new Date(invoice.paid_at).toLocaleDateString(undefined, {
                      year: 'numeric',
                      month: 'short',
                      day: 'numeric',
                    })
                  : 'Paid'
                const checks = offlinePaymentsByInvoice.get(invoice.id)?.filter((p) => p.has_check_photo)

                return (
                  <Card key={invoice.id} className="overflow-hidden">
                    <CardContent className="p-4 md:p-5">
                      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-[var(--navy)]">{invoice.title}</span>
                            <Badge variant="outline" className="border-emerald-300 bg-emerald-50 text-emerald-800">
                              Paid {paidDateStr}
                            </Badge>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-2 text-xs text-[var(--slate)]">
                            <span className="font-medium text-gray-900">{familyName}</span>
                            {invoice.parent_email && <span>({invoice.parent_email})</span>}
                            {studentDisplayName && (
                              <>
                                <span>·</span>
                                <span>Student: {studentDisplayName}</span>
                              </>
                            )}
                            {invoice.payment_method && (
                              <>
                                <span>·</span>
                                <span>
                                  {invoice.payment_method.startsWith('offline_')
                                    ? paymentMethodLabel(invoice.payment_method)
                                    : invoice.payment_method === 'stripe'
                                      ? 'Stripe'
                                      : invoice.payment_method}
                                </span>
                              </>
                            )}
                            {invoice.payment_reference && (
                              <>
                                <span>·</span>
                                <span>Ref: {invoice.payment_reference}</span>
                              </>
                            )}
                          </div>
                          {invoice.description && (
                            <p className="line-clamp-2 text-xs text-gray-500 whitespace-pre-line">
                              {invoice.description}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-3 self-end sm:self-center">
                          <div className="text-right">
                            <p className="text-base font-bold text-[var(--navy)]">
                              {money(invoice.amount, invoice.currency || defaultCurrency)}
                            </p>
                            <p className="text-xs text-[var(--slate)]">Paid in full</p>
                          </div>
                          {receiptUrl && (
                            <Button size="sm" variant="outline" onClick={() => setSelectedReceipt(toReceiptInvoice(invoice))}>
                              <Receipt className="mr-1.5 h-4 w-4" />
                              View Receipt
                            </Button>
                          )}
                        </div>
                      </div>

                      {checks && checks.length > 0 && (
                        <div className="mt-3 border-t border-[var(--line)] pt-2">
                          {checks.map((p) => (
                            <a
                              key={p.id}
                              href={`/api/invoices/${invoice.id}/offline-payment?photo=${p.id}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="mr-3 inline-block text-xs font-semibold text-[var(--navy)] underline"
                            >
                              View check {p.check_number ? `#${p.check_number}` : ''} photo
                            </a>
                          ))}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                )
              })}
            </div>
          )}
        </div>
      )}

      {billingTab === 'tuition_plans' && (
        <div className="space-y-6">
          {showPlans && (
          <>
          {/* School Default Tuition Fee Card */}
          <Card>
            <CardContent className="p-5 md:p-6">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <Building className="h-5 w-5 text-[var(--navy)]" />
                    <h2 className="text-base font-bold text-[var(--navy)]">School Default Tuition Fee</h2>
                  </div>
                  <p className="mt-1 text-xs text-[var(--slate)]">
                    Default monthly tuition rate charged to enrolled students who are not assigned to a specific pod plan.
                  </p>
                </div>
                <form
                  onSubmit={handleSaveDefaultFee}
                  className="flex items-center gap-2"
                >
                  <div className="relative">
                    <span className="absolute left-3 top-2.5 text-xs font-semibold text-[var(--slate)]">
                      {defaultCurrency}
                    </span>
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder="e.g. 850.00"
                      value={defaultFeeInput}
                      onChange={(e) => setDefaultFeeInput(e.target.value)}
                      className="h-9 w-36 pl-12 text-sm"
                    />
                  </div>
                  <Button
                    type="submit"
                    size="sm"
                    disabled={savingDefaultFee}
                  >
                    {savingDefaultFee ? 'Saving…' : 'Save Default Fee'}
                  </Button>
                </form>
              </div>
              {defaultFeeNotice && (
                <p className="mt-3 text-xs font-semibold text-emerald-700">
                  ✓ {defaultFeeNotice}
                </p>
              )}
            </CardContent>
          </Card>

          {/* Tuition Plans Header & Table */}
          <div>
            <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-lg font-bold text-[var(--navy)]">Tuition Plans & Schedules</h2>
                <p className="text-xs text-[var(--slate)]">
                  Configure attendance frequencies (Monthly, Quarterly, Annual, Term) and pod tier pricing.
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                onClick={handleOpenCreatePlan}
              >
                <Plus className="mr-1.5 h-4 w-4" />
                Add Tuition Plan
              </Button>
            </div>

            {filteredPlans.length === 0 ? (
              <div className="rounded-[13px] border border-dashed border-[var(--line)] bg-white p-8 text-center text-sm text-[var(--slate)]">
                {selectedProgram === 'All Programs'
                  ? 'No tuition plans created yet. Click "Add Tuition Plan" to define your first pod pricing tier.'
                  : `No tuition plans found matching ${selectedProgram}.`}
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-[var(--line)] bg-white shadow-sm">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[var(--line)] bg-[var(--bg-soft)] text-[var(--slate)] uppercase font-semibold">
                    <tr>
                      <th className="px-4 py-3">Plan Name</th>
                      <th className="px-4 py-3">Frequency</th>
                      <th className="px-4 py-3">Rate</th>
                      <th className="px-4 py-3">Enrolled</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--line)]">
                    {filteredPlans.map((p) => {
                      const assignedCount = studentProfiles.filter((s) => s.tuition_plan_id === p.id).length
                      const freqLabel = p.billing_frequency
                        ? p.billing_frequency.charAt(0).toUpperCase() + p.billing_frequency.slice(1)
                        : 'Monthly'
                      const freqUnit = p.billing_frequency === 'annual'
                        ? 'yr'
                        : p.billing_frequency === 'quarterly'
                        ? 'qtr'
                        : p.billing_frequency === 'term'
                        ? 'term'
                        : 'mo'

                      return (
                        <tr key={p.id} className="hover:bg-gray-50/50 transition-colors">
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-[var(--navy)]">{p.name}</span>
                              <Badge variant={p.is_active ? 'secondary' : 'outline'} className="text-[11px] font-semibold">
                                {p.schedule_days}d / wk
                              </Badge>
                            </div>
                            {p.description && (
                              <p className="mt-0.5 max-w-md text-[11px] font-normal text-[var(--slate)] line-clamp-1">
                                {p.description}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3 font-medium text-[var(--slate)]">
                            {freqLabel}
                          </td>
                          <td className="px-4 py-3">
                            <span className="font-bold text-[var(--navy)]">
                              {money(p.amount, p.currency || defaultCurrency)}
                            </span>
                            <span className="text-[11px] font-normal text-[var(--slate)]"> / {freqUnit}</span>
                          </td>
                          <td className="px-4 py-3 font-medium text-[var(--slate)]">
                            <span className="inline-flex items-center gap-1.5 text-[var(--navy)]">
                              <Users className="h-3.5 w-3.5 text-[var(--slate)]" />
                              {assignedCount} enrolled
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-7 text-xs"
                                onClick={() => handleOpenEditPlan(p)}
                              >
                                <Edit2 className="mr-1 h-3 w-3" />
                                Edit
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-7 w-7 p-0 text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                                disabled={assignedCount > 0}
                                onClick={() => handleDeletePlan(p)}
                                title={assignedCount > 0 ? 'Cannot delete plan with enrolled students' : 'Delete plan'}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          </>
          )}

          {/* Student Assignments & Voucher Ledger */}
          <div className="space-y-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-lg font-bold text-[var(--navy)]">
                  {showPlans && showVouchers ? 'Student Plan & Voucher Assignments' : showPlans ? 'Student Plan Assignments' : 'Student Voucher Assignments'}
                </h2>
                <p className="text-xs text-[var(--slate)]">
                  {showVouchers
                    ? 'Track student pod enrollment, state vouchers (Step Up PEP, ESA, EEC), and sibling discounts.'
                    : 'Track student pod enrollment and sibling discounts.'}
                </p>
              </div>
              {showVouchers && (
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={downloadVouchersCsv}
                    disabled={studentProfiles.length === 0}
                  >
                    <Download className="mr-1.5 h-3.5 w-3.5" />
                    Export Voucher Claims CSV
                  </Button>
                </div>
              )}
            </div>

            {/* Filter bar */}
            <div className="flex flex-wrap items-center gap-3 rounded-lg border border-[var(--line)] bg-[var(--bg-soft)] p-3">
              <div className="relative min-w-0 flex-1 max-w-sm">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-[var(--slate)]" />
                <Input
                  type="search"
                  placeholder="Search students or families..."
                  value={ledgerSearch}
                  onChange={(e) => setLedgerSearch(e.target.value)}
                  className="h-9 pl-9 text-xs"
                />
              </div>
              {showPlans && (
              <div>
                <select
                  value={ledgerScheduleFilter}
                  onChange={(e) => setLedgerScheduleFilter(e.target.value)}
                  className="h-9 rounded-lg border border-[var(--line)] bg-white px-3 text-xs text-[var(--navy)]"
                >
                  <option value="all">All Tuition Plans</option>
                  <option value="unassigned">School Default (Unassigned)</option>
                  {plans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.schedule_days}d)
                    </option>
                  ))}
                </select>
              </div>
              )}
              {showVouchers && (
              <div>
                <select
                  value={ledgerVoucherFilter}
                  onChange={(e) => setLedgerVoucherFilter(e.target.value)}
                  className="h-9 rounded-lg border border-[var(--line)] bg-white px-3 text-xs text-[var(--navy)]"
                >
                  <option value="all">All Voucher Statuses</option>
                  <option value="has_voucher">Any State Voucher</option>
                  {STATE_VOUCHER_PROGRAMS.map((vp) => (
                    <option key={vp.value} value={vp.value}>
                      {vp.label}
                    </option>
                  ))}
                </select>
              </div>
              )}
            </div>

            {/* Student Table */}
            {filteredStudents.length === 0 ? (
              <div className="rounded-[13px] border border-dashed border-[var(--line)] bg-white p-8 text-center text-sm text-[var(--slate)]">
                {studentProfiles.length === 0
                  ? 'No enrolled students found in your active families.'
                  : 'No students matching the current filter criteria.'}
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-[var(--line)] bg-white">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[var(--line)] bg-[var(--bg-soft)] text-[var(--slate)] uppercase font-semibold">
                    <tr>
                      <th className="px-4 py-3">Student & Family</th>
                      {showPlans && <th className="px-4 py-3">Assigned Plan</th>}
                      {showPlans && <th className="px-4 py-3">Assigned Rate</th>}
                      {showPlans && <th className="px-4 py-3">Billing Frequency</th>}
                      {showVouchers && <th className="px-4 py-3">State Voucher / Aid</th>}
                      <th className="px-4 py-3">Sibling Disc.</th>
                      <th className="px-4 py-3 text-right">Est. Parent Co-Pay</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--line)]">
                    {filteredStudents.map((st) => {
                      const plan = plans.find((p) => p.id === st.tuition_plan_id) || st.plan || null
                      const grossAmount = plan ? plan.amount : (schoolDefaultFee ?? 0)
                      const breakdown = calculatePlanTuitionBreakdown({
                        grossAmount,
                        siblingDiscountPct: st.sibling_discount_pct || 0,
                        stateVoucherAmount: st.state_voucher_amount || 0,
                      })
                      const voucherProgram = STATE_VOUCHER_PROGRAMS.find((vp) => vp.value === st.state_voucher_program)
                      const freq = plan?.billing_frequency
                        ? plan.billing_frequency.charAt(0).toUpperCase() + plan.billing_frequency.slice(1)
                        : 'Monthly'

                      return (
                        <tr key={st.student_id} className="hover:bg-gray-50/50 transition-colors">
                          <td className="px-4 py-3 font-medium text-[var(--navy)]">
                            <div>{st.student_name}</div>
                            {st.family_name && (
                              <div className="text-[11px] font-normal text-[var(--slate)]">{st.family_name}</div>
                            )}
                          </td>
                          {showPlans && (
                          <td className="px-4 py-3">
                            {plan ? (
                              <Badge variant="secondary" className="font-semibold">
                                {plan.name} ({plan.schedule_days}d)
                              </Badge>
                            ) : (
                              <Badge variant="outline" className="text-gray-600">
                                Default {schoolDefaultFee != null ? `(${money(schoolDefaultFee, defaultCurrency)}/mo)` : ''}
                              </Badge>
                            )}
                          </td>
                          )}
                          {showPlans && (
                          <td className="px-4 py-3 font-semibold text-[var(--navy)]">
                            {plan ? (
                              <span>{money(grossAmount, defaultCurrency)} / mo</span>
                            ) : schoolDefaultFee != null ? (
                              <span className="text-[var(--slate)] font-normal">Default ({money(schoolDefaultFee, defaultCurrency)} / mo)</span>
                            ) : (
                              <span className="text-[var(--slate)] font-normal">—</span>
                            )}
                          </td>
                          )}
                          {showPlans && (
                          <td className="px-4 py-3 text-[var(--slate)]">
                            {freq}
                          </td>
                          )}
                          {showVouchers && (
                          <td className="px-4 py-3">
                            {st.state_voucher_program && st.state_voucher_program !== 'none' ? (
                              <div>
                                <span className="font-semibold text-emerald-800">
                                  {voucherProgram ? voucherProgram.state : 'Voucher'}: -{money(st.state_voucher_amount || 0, defaultCurrency)}
                                </span>
                                {st.state_voucher_id && (
                                  <div className="text-[11px] text-[var(--slate)] font-mono">
                                    ID: {st.state_voucher_id}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <span className="text-[var(--slate)]">Private Pay (None)</span>
                            )}
                          </td>
                          )}
                          <td className="px-4 py-3 text-[var(--slate)]">
                            {st.sibling_discount_pct ? `${st.sibling_discount_pct}%` : '—'}
                          </td>
                          <td className="px-4 py-3 text-right font-bold text-[var(--navy)]">
                            {money(breakdown.parent_copay, defaultCurrency)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-7 text-xs"
                              onClick={() => handleOpenEditStudent(st)}
                            >
                              Assign / Edit
                            </Button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Auto-generate Tuition Invoices Modal */}
      <Dialog open={showAutoGenerateModal} onOpenChange={setShowAutoGenerateModal}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg">
              <Receipt className="h-5 w-5 text-[var(--navy)]" />
              Auto-generate Tuition Invoices
            </DialogTitle>
            <p className="text-sm text-[var(--slate)]">
              Automatically calculate and generate tuition invoices for all enrolled students based on their tuition plan,
              grade fee, or school default tuition rate.
            </p>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="block space-y-1 text-sm">
                <span className="font-medium text-gray-700">Billing month</span>
                <Input
                  type="month"
                  value={autoGenMonth}
                  onChange={(e) => {
                    const val = e.target.value
                    setAutoGenMonth(val)
                    if (val) {
                      setAutoGenDueDate(`${val}-15`)
                      fetchAutoInvoicePreview(val)
                    }
                  }}
                />
              </label>

              <label className="block space-y-1 text-sm">
                <span className="font-medium text-gray-700">Due date</span>
                <Input
                  type="date"
                  value={autoGenDueDate}
                  onChange={(e) => setAutoGenDueDate(e.target.value)}
                />
              </label>

              <label className="block space-y-1 text-sm">
                <span className="font-medium text-gray-700">Initial status</span>
                <select
                  className={fieldClass}
                  value={autoGenStatus}
                  onChange={(e) => setAutoGenStatus(e.target.value as 'draft' | 'open')}
                >
                  <option value="open">Open (Ready to send & visible to parents)</option>
                  <option value="draft">Draft (Internal review copy, hidden from parents)</option>
                </select>
                <span className="block text-xs text-[var(--slate)]">
                  {autoGenStatus === 'open'
                    ? 'Open invoices are visible to parents and ready for payment immediately.'
                    : 'Draft invoices are internal review copies hidden from parents until you review and send them.'}
                </span>
              </label>
            </div>

            {autoGenError && (
              <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{autoGenError}</span>
              </div>
            )}

            <div className="rounded-[12px] border border-[var(--line)] bg-[var(--bg-soft)] p-3">
              <div className="flex items-center justify-between pb-2 border-b border-[var(--line)]">
                <span className="text-xs font-semibold uppercase tracking-wider text-[var(--slate)]">
                  Student Tuition Preview
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 text-xs"
                  onClick={() => fetchAutoInvoicePreview(autoGenMonth)}
                  disabled={autoGenLoading}
                >
                  <RefreshCw className={`mr-1 h-3 w-3 ${autoGenLoading ? 'animate-spin' : ''}`} />
                  Refresh
                </Button>
              </div>

              {autoGenLoading ? (
                <div className="py-8 text-center text-sm text-[var(--slate)]">
                  Calculating tuition for active enrolled students...
                </div>
              ) : autoGenPreview ? (
                <div className="space-y-3 pt-2">
                  <div className="grid grid-cols-3 gap-2 text-center text-xs">
                    <div className="rounded-lg bg-white p-2 border border-[var(--line)]">
                      <p className="text-[var(--slate)]">Ready to Invoice</p>
                      <p className="text-base font-bold text-emerald-700">{autoGenPreview.eligibleCount}</p>
                    </div>
                    <div className="rounded-lg bg-white p-2 border border-[var(--line)]">
                      <p className="text-[var(--slate)]">Already Invoiced</p>
                      <p className="text-base font-bold text-amber-700">{autoGenPreview.alreadyInvoicedCount}</p>
                    </div>
                    <div className="rounded-lg bg-white p-2 border border-[var(--line)]">
                      <p className="text-[var(--slate)]">Total Projected</p>
                      <p className="text-base font-bold text-[var(--navy)]">
                        {money(autoGenPreview.totalAmount, autoGenPreview.currency)}
                      </p>
                    </div>
                  </div>

                  <div className="max-h-60 overflow-y-auto space-y-1.5 pr-1">
                    {autoGenPreview.students.length === 0 ? (
                      <p className="py-4 text-center text-xs text-[var(--slate)]">
                        No active enrolled students found with active families.
                      </p>
                    ) : (
                      autoGenPreview.students.map((st) => (
                        <div
                          key={st.student_id}
                          className="flex items-center justify-between rounded-lg bg-white p-2.5 text-xs border border-[var(--line)]"
                        >
                          <div>
                            <p className="font-semibold text-gray-900">
                              {st.student_name}{' '}
                              {st.grade_level && <span className="text-[var(--slate)] font-normal">({st.grade_level})</span>}
                            </p>
                            <p className="text-[var(--slate)]">
                              Family: {st.parent_name} · {st.parent_email}
                            </p>
                            {st.plan_name && (
                              <p className="text-gray-500 text-[11px]">Plan: {st.plan_name}</p>
                            )}
                          </div>
                          <div className="text-right">
                            <p className="font-bold text-[var(--navy)]">
                              {money(st.amount, st.currency)}
                            </p>
                            {st.already_invoiced ? (
                              <Badge variant="outline" className="border-amber-300 bg-amber-50 text-amber-800 text-[10px]">
                                Already invoiced
                              </Badge>
                            ) : (
                              <Badge variant="outline" className="border-emerald-300 bg-emerald-50 text-emerald-800 text-[10px]">
                                Ready
                              </Badge>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              ) : null}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--line)]">
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowAutoGenerateModal(false)}
              disabled={autoGenSubmitting}
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleGenerateAutoInvoices}
              disabled={autoGenSubmitting || autoGenLoading || !autoGenPreview || autoGenPreview.eligibleCount === 0}
            >
              {autoGenSubmitting ? 'Generating...' : `Generate Invoices (${autoGenPreview?.eligibleCount ?? 0})`}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={showForm} onOpenChange={setShowForm}>
        <DialogContent className="max-h-[calc(100dvh-1rem)] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>New invoice</DialogTitle>
          </DialogHeader>
          <form onSubmit={createInvoice} className="space-y-4">
            <div>
              <label className={labelClass}>Family *</label>
              <select
                className={fieldClass}
                required
                value={form.family_id}
                onChange={(e) => {
                  const familyId = e.target.value
                  const defaults = familyInvoiceDefaults(familyId, form.currency)
                  const hasCoverage = form.period_start || form.period_end
                  setForm({
                    ...form,
                    title: form.title || defaults.title || '',
                    amount: defaults.amount,
                    family_id: familyId,
                    student_id: '',
                    period_start: hasCoverage ? form.period_start : defaults.period_start || '',
                    period_end: hasCoverage ? form.period_end : defaults.period_end || '',
                  })
                  applyFamilyProfile(familyId)
                }}
              >
                <option value="">Choose a family</option>
                {families.map((family) => (
                  <option key={family.id} value={family.id}>
                    {family.name} · {family.email}
                  </option>
                ))}
              </select>
              {autoAppliedProfile && (
                <div className="mt-1.5 flex items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 border border-emerald-200">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    Auto-applied saved family billing profile
                  </span>
                </div>
              )}
            </div>
            {chosenFamily && chosenFamily.children.some((c) => c.active) && (
              <div>
                <label className={labelClass}>For (optional)</label>
                <select
                  className={fieldClass}
                  value={form.student_id}
                  onChange={(e) => setForm({ ...form, student_id: e.target.value })}
                >
                  <option value="">Whole family</option>
                  {chosenFamily.children
                    .filter((c) => c.active)
                    .map((child) => (
                      <option key={child.id} value={child.id}>
                        {childName(child)}
                      </option>
                    ))}
                </select>
              </div>
            )}
            <div>
              <label className={labelClass}>Title *</label>
              <Input
                value={form.title}
                maxLength={200}
                placeholder="Monthly tuition"
                required
                onChange={(e) => setForm({ ...form, title: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between">
                  <label className={labelClass}>Amount *</label>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-6 px-1.5 text-xs text-[var(--navy)] hover:text-[var(--navy)]/80 flex items-center gap-1 font-semibold"
                    onClick={() => {
                      setCalcTarget('create')
                      if (form.family_id) {
                        applyFamilyProfile(form.family_id)
                      }
                      setShowCalc(true)
                    }}
                  >
                    <Calculator className="h-3 w-3 text-[var(--emerald)]" />
                    Calculator
                  </Button>
                </div>
                <Input
                  type="number"
                  min="0.01"
                  step="0.01"
                  placeholder="500.00"
                  required
                  value={form.amount}
                  onChange={(e) => setForm({ ...form, amount: e.target.value })}
                />
              </div>
              <div>
                <label className={labelClass}>Currency</label>
                <select
                  className={fieldClass}
                  value={form.currency}
                  onChange={(e) => setForm({ ...form, currency: e.target.value })}
                >
                  {PAYMENT_CURRENCIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <LineItemsEditor
              lineItems={lineItems}
              setLineItems={setLineItems}
              onAmountChange={(net) => setForm((prev) => ({ ...prev, amount: String(net) }))}
              currency={form.currency}
            />
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelClass}>Due date</label>
                <Input
                  type="date"
                  value={form.due_date}
                  onChange={(e) => setForm({ ...form, due_date: e.target.value })}
                />
              </div>
              <div>
                <label className={labelClass}>When saved</label>
                <select
                  className={fieldClass}
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value as 'sent' | 'draft' })}
                >
                  <option value="sent">Send to family</option>
                  <option value="draft">Save as draft</option>
                </select>
              </div>
            </div>

            <CoverageFields
              start={form.period_start}
              end={form.period_end}
              onChange={(coverage) => setForm({ ...form, ...coverage })}
            />
            <div>
              <label className={labelClass}>Description</label>
              <Textarea
                className="h-24"
                maxLength={2000}
                placeholder="Optional details…"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </div>
            {formError && (
              <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
                {formError}
              </p>
            )}
            <div className="flex gap-3 pt-2">
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                onClick={() => setShowForm(false)}
              >
                Cancel
              </Button>
              <Button type="submit" className="flex-1" disabled={saving}>
                {saving ? 'Saving…' : form.status === 'draft' ? 'Save draft' : 'Send invoice'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(editing)}
        onOpenChange={(open) => {
          if (!open && !saving) setEditing(null)
        }}
      >
        <DialogContent className="max-h-[calc(100dvh-1rem)] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit draft</DialogTitle>
          </DialogHeader>
          <form onSubmit={saveEdit} className="space-y-4">
            <div>
              <label className={labelClass}>Title *</label>
              <Input
                value={edit.title}
                maxLength={200}
                required
                onChange={(e) => setEdit({ ...edit, title: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between">
                  <label className={labelClass}>Amount ({editing?.currency || 'USD'}) *</label>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-6 px-1.5 text-xs text-[var(--navy)] hover:text-[var(--navy)]/80 flex items-center gap-1 font-semibold"
                    onClick={() => {
                      setCalcTarget('edit')
                      setShowCalc(true)
                    }}
                  >
                    <Calculator className="h-3 w-3 text-[var(--emerald)]" />
                    Calculator
                  </Button>
                </div>
                <Input
                  type="number"
                  min="0.01"
                  step="0.01"
                  required
                  value={edit.amount}
                  onChange={(e) => setEdit({ ...edit, amount: e.target.value })}
                />
              </div>
              <div>
                <label className={labelClass}>Due date</label>
                <Input
                  type="date"
                  value={edit.due_date}
                  onChange={(e) => setEdit({ ...edit, due_date: e.target.value })}
                />
              </div>
            </div>

            <CoverageFields
              start={edit.period_start}
              end={edit.period_end}
              onChange={(coverage) => setEdit({ ...edit, ...coverage })}
            />
            <LineItemsEditor
              lineItems={editLineItems}
              setLineItems={setEditLineItems}
              onAmountChange={(net) => setEdit((prev) => ({ ...prev, amount: String(net) }))}
              currency={editing?.currency || 'USD'}
            />
            <div>
              <label className={labelClass}>Description</label>
              <Textarea
                className="h-28"
                maxLength={2000}
                value={edit.description}
                onChange={(e) => setEdit({ ...edit, description: e.target.value })}
              />
            </div>
            {editError && (
              <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
                {editError}
              </p>
            )}
            <div className="flex gap-3 pt-2">
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                onClick={() => setEditing(null)}
              >
                Cancel
              </Button>
              <Button type="submit" className="flex-1" disabled={saving}>
                {saving ? 'Saving…' : 'Save draft'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(offlineInvoice)}
        onOpenChange={(open) => {
          if (!open && !saving) {
            setOfflineInvoice(null)
            setCheckPhoto(null)
          }
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Record payment</DialogTitle>
          </DialogHeader>
          <form onSubmit={recordOffline} className="mt-4 space-y-4">
            <p className="text-sm text-[var(--slate)]">
              {offlineInvoice?.title} has a remaining balance of{' '}
              {offlineInvoice ? money(invoiceBalanceDue(offlineInvoice), offlineInvoice.currency || 'USD') : ''}.
              Record money the school has already received.
            </p>
            <label className="block text-sm font-medium">
              Amount received
              <Input
                className="mt-1"
                type="number"
                required
                min="0.01"
                max={offlineInvoice ? invoiceBalanceDue(offlineInvoice).toFixed(2) : undefined}
                step="0.01"
                value={offline.amount}
                onChange={(e) => setOffline({ ...offline, amount: e.target.value })}
              />
            </label>
            <label className="block text-sm font-medium">
              Payment method
              <select
                className={`${fieldClass} mt-1`}
                value={offline.method}
                onChange={(e) => {
                  setOffline({ ...offline, method: e.target.value, check_number: '', reference: '' })
                  setCheckPhoto(null)
                  setOfflineError('')
                }}
              >
                <option value="bank_transfer">Bank transfer</option>
                <option value="cash">Cash</option>
                <option value="check">Check</option>
                <option value="other">Other</option>
              </select>
            </label>
            <label className="block text-sm font-medium">
              Payment date
              <Input
                className="mt-1"
                type="date"
                required
                max={new Date().toISOString().slice(0, 10)}
                value={offline.date}
                onChange={(e) => setOffline({ ...offline, date: e.target.value })}
              />
            </label>
            {offline.method === 'check' ? (
              <>
                <label className="block text-sm font-medium">
                  Check number
                  <Input
                    className="mt-1"
                    required
                    maxLength={200}
                    value={offline.check_number}
                    onChange={(e) => setOffline({ ...offline, check_number: e.target.value })}
                  />
                </label>
                <label className="block text-sm font-medium">
                  Check photo / scan (optional)
                  <Input
                    className="mt-1"
                    type="file"
                    accept={CHECK_PHOTO_TYPES.join(',')}
                    onChange={(e) => {
                      const file = e.target.files?.[0] ?? null
                      if (file && (file.size > CHECK_PHOTO_MAX_BYTES || !CHECK_PHOTO_TYPES.some((type) => type === file.type))) {
                        setOfflineError('Choose a JPEG, PNG or PDF check photo or scan up to 4 MB.')
                        e.target.value = ''
                        setCheckPhoto(null)
                        return
                      }
                      setOfflineError('')
                      setCheckPhoto(file)
                    }}
                  />
                </label>
                {checkPhotoPreview && checkPhoto?.type.startsWith('image/') && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={checkPhotoPreview} alt="Check photo preview" className="max-h-36 rounded-md border border-[var(--line)] object-contain" />
                )}
                {checkPhotoPreview && checkPhoto?.type === 'application/pdf' && (
                  <a
                    href={checkPhotoPreview}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm font-semibold text-[var(--navy)] underline"
                  >
                    Preview scan: {checkPhoto.name}
                  </a>
                )}
              </>
            ) : (
              <label className="block text-sm font-medium">
                Reference (optional)
                <Input
                  className="mt-1"
                  maxLength={200}
                  value={offline.reference}
                  onChange={(e) => setOffline({ ...offline, reference: e.target.value })}
                />
              </label>
            )}
            <label className="block text-sm font-medium">
              Internal note (optional)
              <Textarea
                className="mt-1"
                maxLength={1000}
                value={offline.note}
                onChange={(e) => setOffline({ ...offline, note: e.target.value })}
              />
            </label>
            <label className="flex items-start gap-2 text-sm font-medium">
              <input
                type="checkbox"
                className="mt-0.5 accent-[var(--emerald)]"
                checked={offline.send_receipt}
                onChange={(e) => setOffline({ ...offline, send_receipt: e.target.checked })}
              />
              Send receipt to parent automatically
            </label>
            {offlineError && (
              <p role="alert" className="text-sm text-red-700">
                {offlineError}
              </p>
            )}
            <Button type="submit" disabled={saving}>
              {saving ? 'Recording…' : 'Record payment'}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Tuition Calculation Assistant Modal */}
      <Dialog open={showCalc} onOpenChange={setShowCalc}>
        <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg font-bold text-[var(--navy)]">
              <Calculator className="h-5 w-5 text-[var(--emerald)]" />
              Tuition Calculation Assistant
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-1">
            <p className="text-xs text-[var(--slate)]">
              Calculate base tuition, discounts (military, sibling, sliding-scale), state vouchers (EEC, Step Up / PEP), and proration, then auto-insert a transparent breakdown into the invoice description.
            </p>

            {autoAppliedProfile && (
              <div className="flex items-center gap-2 rounded-lg bg-emerald-50 border border-emerald-200 p-2.5 text-xs font-semibold text-emerald-800">
                <span className="h-2 w-2 rounded-full bg-emerald-500 shrink-0" />
                Auto-applied saved family billing profile
              </div>
            )}

            {/* Base Tuition & Frequency */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelClass}>Base Tuition ($) *</label>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={calcParams.baseTuition || ''}
                  onChange={(e) => setCalcParams({ ...calcParams, baseTuition: Number(e.target.value) || 0 })}
                  placeholder="800.00"
                />
              </div>
              <div>
                <label className={labelClass}>Billing Period</label>
                <select
                  className={fieldClass}
                  value={calcParams.period || 'monthly'}
                  onChange={(e) => setCalcParams({ ...calcParams, period: e.target.value as any })}
                >
                  <option value="monthly">Monthly</option>
                  <option value="annual">Annual</option>
                  <option value="term">Term / Semester</option>
                  <option value="one_time">One-Time</option>
                </select>
              </div>
            </div>

            {/* Recipe Builder Checkbox Items */}
            <div className="space-y-2.5">
              <p className="text-xs font-bold text-[var(--navy)] uppercase tracking-wider">
                Tuition Recipe Components
              </p>

              {/* 1. Active-Duty Military Discount */}
              <div className={`p-3 rounded-xl border transition-colors ${calcParams.enableMilitaryDiscount ? 'border-emerald-300 bg-emerald-50/30' : 'border-[var(--line)] bg-[var(--bg-soft)]'}`}>
                <label className="flex items-center justify-between cursor-pointer">
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      className="h-4 w-4 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                      checked={Boolean(calcParams.enableMilitaryDiscount)}
                      onChange={(e) => setCalcParams({ ...calcParams, enableMilitaryDiscount: e.target.checked })}
                    />
                    <span className="text-xs font-bold text-[var(--navy)]">Active-Duty Military Discount</span>
                  </div>
                  {calcParams.enableMilitaryDiscount && (
                    <span className="text-xs font-mono font-bold text-emerald-700 bg-emerald-100/70 px-2 py-0.5 rounded-full">
                      -{(((calcParams.baseTuition || 0) * (calcParams.militaryDiscountPercent || 15)) / 100).toFixed(2)} ({calcParams.militaryDiscountPercent || 15}%)
                    </span>
                  )}
                </label>
                {calcParams.enableMilitaryDiscount && (
                  <div className="mt-2.5 pt-2 border-t border-emerald-100 flex items-center gap-3">
                    <div className="w-32">
                      <label className="block text-[11px] font-medium text-gray-600 mb-1">Rate (%)</label>
                      <Input
                        type="number"
                        min="0"
                        max="100"
                        step="1"
                        placeholder="15"
                        value={calcParams.militaryDiscountPercent ?? 15}
                        onChange={(e) => setCalcParams({ ...calcParams, militaryDiscountPercent: Number(e.target.value) || 0 })}
                        className="h-8 text-xs bg-white"
                      />
                    </div>
                    <div className="text-[11px] text-[var(--slate)] pt-4">
                      Direct percentage deduction off base tuition
                    </div>
                  </div>
                )}
              </div>

              {/* 2. Sibling Discount */}
              <div className={`p-3 rounded-xl border transition-colors ${calcParams.enableSiblingDiscount ? 'border-emerald-300 bg-emerald-50/30' : 'border-[var(--line)] bg-[var(--bg-soft)]'}`}>
                <label className="flex items-center justify-between cursor-pointer">
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      className="h-4 w-4 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                      checked={Boolean(calcParams.enableSiblingDiscount)}
                      onChange={(e) => setCalcParams({ ...calcParams, enableSiblingDiscount: e.target.checked })}
                    />
                    <span className="text-xs font-bold text-[var(--navy)]">Sibling Discount</span>
                  </div>
                  {calcParams.enableSiblingDiscount && (
                    <span className="text-xs font-mono font-bold text-emerald-700 bg-emerald-100/70 px-2 py-0.5 rounded-full">
                      -{(((calcParams.baseTuition || 0) * (calcParams.siblingDiscountPercent || 10)) / 100).toFixed(2)} ({calcParams.siblingDiscountPercent || 10}%)
                    </span>
                  )}
                </label>
                {calcParams.enableSiblingDiscount && (
                  <div className="mt-2.5 pt-2 border-t border-emerald-100 flex items-center gap-3">
                    <div className="w-32">
                      <label className="block text-[11px] font-medium text-gray-600 mb-1">Rate (%)</label>
                      <Input
                        type="number"
                        min="0"
                        max="100"
                        step="1"
                        placeholder="10"
                        value={calcParams.siblingDiscountPercent ?? 10}
                        onChange={(e) => setCalcParams({ ...calcParams, siblingDiscountPercent: Number(e.target.value) || 0 })}
                        className="h-8 text-xs bg-white"
                      />
                    </div>
                    <div className="text-[11px] text-[var(--slate)] pt-4">
                      Multi-child family credit
                    </div>
                  </div>
                )}
              </div>

              {/* 3. State Scholarship / Voucher Credit */}
              <div className={`p-3 rounded-xl border transition-colors ${calcParams.enableStateScholarship ? 'border-teal-300 bg-teal-50/30' : 'border-[var(--line)] bg-[var(--bg-soft)]'}`}>
                <label className="flex items-center justify-between cursor-pointer">
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      className="h-4 w-4 rounded border-gray-300 text-teal-600 focus:ring-teal-500 cursor-pointer"
                      checked={Boolean(calcParams.enableStateScholarship)}
                      onChange={(e) => setCalcParams({ ...calcParams, enableStateScholarship: e.target.checked })}
                    />
                    <span className="text-xs font-bold text-[var(--navy)]">State Scholarship / Voucher (e.g. Florida Step Up / PEP)</span>
                  </div>
                  {calcParams.enableStateScholarship && (
                    <span className="text-xs font-mono font-bold text-teal-700 bg-teal-100/70 px-2 py-0.5 rounded-full">
                      -${(calcParams.scholarshipAmount ?? 450).toFixed(2)}
                    </span>
                  )}
                </label>
                {calcParams.enableStateScholarship && (
                  <div className="mt-2.5 pt-2 border-t border-teal-100 space-y-2.5">
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-medium text-gray-600 mb-1">Program</label>
                        <select
                          className={`${fieldClass} text-xs h-8 bg-white`}
                          value={calcParams.scholarshipProgram || 'fl_step_up_pep'}
                          onChange={(e) => {
                            const prog = e.target.value as any
                            const defaultName =
                              prog === 'fl_step_up_pep'
                                ? 'Florida Step Up / PEP Scholarship'
                                : prog === 'fl_fes_ua'
                                ? 'Florida FES-UA Unique Abilities Scholarship'
                                : prog === 'ma_eec'
                                ? 'Massachusetts EEC State Childcare Voucher'
                                : prog === 'private_scholarship'
                                ? 'Private Foundation Scholarship'
                                : 'State / Scholarship Voucher Credit'
                            setCalcParams({
                              ...calcParams,
                              scholarshipProgram: prog,
                              scholarshipName: defaultName,
                            })
                          }}
                        >
                          <option value="fl_step_up_pep">Florida Step Up / PEP Scholarship</option>
                          <option value="fl_fes_ua">Florida FES-UA Unique Abilities</option>
                          <option value="ma_eec">Massachusetts EEC Childcare Voucher</option>
                          <option value="private_scholarship">Private Foundation Scholarship</option>
                          <option value="custom">Other State / Private Voucher</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-gray-600 mb-1">Voucher Credit Deducted ($)</label>
                        <Input
                          type="number"
                          min="0"
                          step="0.01"
                          placeholder="450.00"
                          value={calcParams.scholarshipAmount ?? ''}
                          onChange={(e) => setCalcParams({ ...calcParams, scholarshipAmount: Number(e.target.value) || 0 })}
                          className="h-8 text-xs bg-white"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-medium text-gray-600 mb-1">Reference / Certificate #</label>
                        <Input
                          placeholder="e.g. PEP-2026-FL"
                          value={calcParams.scholarshipReference || ''}
                          onChange={(e) => setCalcParams({ ...calcParams, scholarshipReference: e.target.value })}
                          className="h-8 text-xs bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-gray-600 mb-1">Display Label</label>
                        <Input
                          placeholder="Custom program name"
                          value={calcParams.scholarshipName || ''}
                          onChange={(e) => setCalcParams({ ...calcParams, scholarshipName: e.target.value })}
                          className="h-8 text-xs bg-white"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* 4. Quarterly Tactile Materials & Supply Kit Fee */}
              <div className={`p-3 rounded-xl border transition-colors ${calcParams.enableSupplyKitFee ? 'border-amber-300 bg-amber-50/30' : 'border-[var(--line)] bg-[var(--bg-soft)]'}`}>
                <label className="flex items-center justify-between cursor-pointer">
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      className="h-4 w-4 rounded border-gray-300 text-amber-600 focus:ring-amber-500 cursor-pointer"
                      checked={Boolean(calcParams.enableSupplyKitFee)}
                      onChange={(e) => setCalcParams({ ...calcParams, enableSupplyKitFee: e.target.checked })}
                    />
                    <span className="text-xs font-bold text-[var(--navy)]">Quarterly Tactile Materials & Supply Kit Fee</span>
                  </div>
                  {calcParams.enableSupplyKitFee && (
                    <span className="text-xs font-mono font-bold text-amber-800 bg-amber-100/70 px-2 py-0.5 rounded-full">
                      +${(calcParams.supplyKitFeeAmount ?? 75).toFixed(2)}
                    </span>
                  )}
                </label>
                {calcParams.enableSupplyKitFee && (
                  <div className="mt-2.5 pt-2 border-t border-amber-100 grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-medium text-gray-600 mb-1">Kit Fee ($)</label>
                      <Input
                        type="number"
                        min="0"
                        step="0.01"
                        placeholder="75.00"
                        value={calcParams.supplyKitFeeAmount ?? ''}
                        onChange={(e) => setCalcParams({ ...calcParams, supplyKitFeeAmount: Number(e.target.value) || 0 })}
                        className="h-8 text-xs bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-gray-600 mb-1">Fee Description</label>
                      <Input
                        placeholder="Quarterly Tactile Materials & Supply Kit Fee"
                        value={calcParams.supplyKitFeeDescription || ''}
                        onChange={(e) => setCalcParams({ ...calcParams, supplyKitFeeDescription: e.target.value })}
                        className="h-8 text-xs bg-white"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* 5. Mid-term Proration Adjustment */}
              <div className={`p-3 rounded-xl border transition-colors ${calcParams.enableProration ? 'border-purple-300 bg-purple-50/30' : 'border-[var(--line)] bg-[var(--bg-soft)]'}`}>
                <label className="flex items-center justify-between cursor-pointer">
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      className="h-4 w-4 rounded border-gray-300 text-purple-600 focus:ring-purple-500 cursor-pointer"
                      checked={Boolean(calcParams.enableProration)}
                      onChange={(e) => setCalcParams({ ...calcParams, enableProration: e.target.checked })}
                    />
                    <span className="text-xs font-bold text-[var(--navy)]">Mid-term Proration Adjustment</span>
                  </div>
                  {calcParams.enableProration && (
                    <span className="text-xs font-mono font-bold text-purple-700 bg-purple-100/70 px-2 py-0.5 rounded-full">
                      {(calcParams.prorationAmount || 0) >= 0 ? `+$${(calcParams.prorationAmount || 0).toFixed(2)}` : `-$${Math.abs(calcParams.prorationAmount || 0).toFixed(2)}`}
                    </span>
                  )}
                </label>
                {calcParams.enableProration && (
                  <div className="mt-2.5 pt-2 border-t border-purple-100 grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-medium text-gray-600 mb-1">Adjustment Amount (+/- $)</label>
                      <Input
                        type="number"
                        step="0.01"
                        placeholder="-50.00 or +45.00"
                        value={calcParams.prorationAmount ?? ''}
                        onChange={(e) => setCalcParams({ ...calcParams, prorationAmount: Number(e.target.value) || 0 })}
                        className="h-8 text-xs bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-gray-600 mb-1">Proration Note</label>
                      <Input
                        placeholder="e.g. 3 mid-month start days"
                        value={calcParams.prorationNote || ''}
                        onChange={(e) => setCalcParams({ ...calcParams, prorationNote: e.target.value })}
                        className="h-8 text-xs bg-white"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Other Special Discounts */}
              <details className="text-xs text-[var(--slate)] cursor-pointer pt-1">
                <summary className="font-semibold text-[var(--navy)] hover:underline">
                  + Other Special Discounts (Staff, Sliding-Scale, Aid)
                </summary>
                <div className="mt-2 p-3 rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] space-y-2.5">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-gray-700">Discount Category</label>
                      <select
                        className={fieldClass}
                        value={calcParams.discountType || 'none'}
                        onChange={(e) => setCalcParams({ ...calcParams, discountType: e.target.value as any })}
                      >
                        <option value="none">None</option>
                        <option value="staff">Staff / Guide Discount</option>
                        <option value="sliding_scale">Indexed Sliding-Scale Tier (Montessori)</option>
                        <option value="financial_aid">Need-Based Financial Aid</option>
                        <option value="custom">Custom Discount</option>
                      </select>
                    </div>
                    {calcParams.discountType && calcParams.discountType !== 'none' && (
                      <div>
                        <label className="mb-1 block text-xs font-medium text-gray-700">
                          Discount Value ({calcParams.discountPercent ? '%' : '$'})
                        </label>
                        <div className="grid grid-cols-2 gap-1.5">
                          <Input
                            type="number"
                            min="0"
                            step="0.01"
                            placeholder={calcParams.discountPercent ? '10' : '80.00'}
                            value={calcParams.discountPercent || calcParams.discountAmount || ''}
                            onChange={(e) => {
                              const val = Number(e.target.value) || 0
                              if (calcParams.discountPercent) {
                                setCalcParams({ ...calcParams, discountPercent: val, discountAmount: 0 })
                              } else {
                                setCalcParams({ ...calcParams, discountAmount: val, discountPercent: 0 })
                              }
                            }}
                          />
                          <select
                            className={fieldClass}
                            value={calcParams.discountPercent ? 'pct' : 'flat'}
                            onChange={(e) => {
                              const isPct = e.target.value === 'pct'
                              const currentVal = calcParams.discountPercent || calcParams.discountAmount || 0
                              setCalcParams({
                                ...calcParams,
                                discountPercent: isPct ? currentVal : 0,
                                discountAmount: isPct ? 0 : currentVal,
                              })
                            }}
                          >
                            <option value="pct">Percent (%)</option>
                            <option value="flat">Flat ($)</option>
                          </select>
                        </div>
                      </div>
                    )}
                  </div>
                  {calcParams.discountType === 'custom' && (
                    <div>
                      <label className="mb-1 block text-xs font-medium text-gray-700">Custom Label</label>
                      <Input
                        placeholder="e.g. Founder Family Grant"
                        value={calcParams.discountLabel || ''}
                        onChange={(e) => setCalcParams({ ...calcParams, discountLabel: e.target.value })}
                      />
                    </div>
                  )}
                </div>
              </details>
            </div>

            {/* Live Recipe Line-Items Preview */}
            {(() => {
              const previewItems = buildTuitionRecipe(calcParams)
              const previewNet = sumLineItems(previewItems)
              return (
                <div className="rounded-xl border border-[var(--emerald)]/40 bg-white p-3.5 shadow-sm space-y-3">
                  <div className="flex items-center justify-between border-b border-[var(--line)] pb-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--navy)] uppercase tracking-wider">
                      <Receipt className="h-3.5 w-3.5 text-[var(--emerald)]" />
                      Live Recipe Line-Items Preview
                    </div>
                    <Badge variant="outline" className="text-[10px] font-mono bg-emerald-50 text-emerald-700 border-emerald-200">
                      {previewItems.length} {previewItems.length === 1 ? 'item' : 'items'}
                    </Badge>
                  </div>

                  <div className="divide-y divide-gray-100 text-xs">
                    {previewItems.map((item, idx) => {
                      const isCredit = item.amount < 0
                      return (
                        <div key={idx} className="flex items-center justify-between py-1.5">
                          <div className="flex items-center gap-2">
                            <span
                              className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase ${
                                item.kind === 'tuition'
                                  ? 'bg-blue-50 text-blue-700'
                                  : item.kind === 'discount'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : item.kind === 'scholarship'
                                  ? 'bg-teal-50 text-teal-700'
                                  : item.kind === 'fee'
                                  ? 'bg-amber-50 text-amber-800'
                                  : 'bg-purple-50 text-purple-700'
                              }`}
                            >
                              {item.kind}
                            </span>
                            <span className="font-medium text-[var(--navy)]">{item.description}</span>
                          </div>
                          <span
                            className={`font-mono font-semibold ${
                              isCredit ? 'text-emerald-600' : 'text-[var(--navy)]'
                            }`}
                          >
                            {isCredit ? `-$${Math.abs(item.amount).toFixed(2)}` : `+$${item.amount.toFixed(2)}`}
                          </span>
                        </div>
                      )
                    })}
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-[var(--line)] text-sm font-bold">
                    <span className="text-[var(--navy)]">Calculated Net Total Due</span>
                    <span className="text-base text-emerald-700 font-mono">${previewNet.toFixed(2)}</span>
                  </div>

                  <details className="text-xs text-[var(--slate)] cursor-pointer pt-1">
                    <summary className="font-medium text-[var(--navy)] hover:underline">
                      View formatted description text
                    </summary>
                    <pre className="mt-2 text-[11px] whitespace-pre-wrap font-mono text-[var(--navy)] bg-[var(--bg-soft)] p-2 rounded border border-[var(--line)]">
                      {calculateTuitionBreakdown(calcParams).breakdownText}
                    </pre>
                  </details>
                </div>
              )
            })()}

            <div className="flex flex-col gap-2 pt-2">
              <Button type="button" className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-semibold" onClick={applyAsLineItems}>
                Insert as Structured Line Items
              </Button>
              <div className="flex gap-3">
                <Button type="button" variant="outline" className="flex-1" onClick={() => setShowCalc(false)}>
                  Cancel
                </Button>
                <Button type="button" variant="outline" className="flex-1 text-xs" onClick={applyCalculation}>
                  Insert as Description Text
                </Button>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Tuition Plan Create/Edit Dialog */}
      <Dialog open={showPlanDialog} onOpenChange={setShowPlanDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-[var(--navy)]">
              {editingPlan ? 'Edit Tuition Plan' : 'Create Tuition Plan'}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSavePlan} className="space-y-4 pt-2">
            <div>
              <label className={labelClass}>Plan Name *</label>
              <Input
                required
                placeholder="e.g. 5-Day Full-Time Pod"
                value={planForm.name}
                onChange={(e) => setPlanForm({ ...planForm, name: e.target.value })}
              />
            </div>
            <div>
              <label className={labelClass}>Description</label>
              <Input
                placeholder="e.g. Full attendance Monday through Friday"
                value={planForm.description}
                onChange={(e) => setPlanForm({ ...planForm, description: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelClass}>Tuition Rate ($) *</label>
                <Input
                  type="number"
                  required
                  min="0"
                  step="0.01"
                  placeholder="850.00"
                  value={planForm.amount}
                  onChange={(e) => setPlanForm({ ...planForm, amount: e.target.value })}
                />
              </div>
              <div>
                <label className={labelClass}>Billing Frequency</label>
                <select
                  className={fieldClass}
                  value={planForm.billing_frequency}
                  onChange={(e) =>
                    setPlanForm({
                      ...planForm,
                      billing_frequency: e.target.value as any,
                    })
                  }
                >
                  <option value="monthly">Monthly</option>
                  <option value="quarterly">Quarterly</option>
                  <option value="annual">Annual</option>
                  <option value="term">Term / Semester</option>
                  <option value="weekly">Weekly</option>
                </select>
              </div>
            </div>
            <div>
              <label className={labelClass}>Attendance Days per Week</label>
              <select
                className={fieldClass}
                value={planForm.schedule_days}
                onChange={(e) =>
                  setPlanForm({
                    ...planForm,
                    schedule_days: Number(e.target.value),
                  })
                }
              >
                <option value={5}>5 Days (Full-time: Mon–Fri)</option>
                <option value={4}>4 Days (Mon–Thu or Tue–Fri)</option>
                <option value={3}>3 Days (Part-time: Mon/Wed/Fri)</option>
                <option value={2}>2 Days (Part-time: Tue/Thu)</option>
                <option value={1}>1 Day (Enrichment / Drop-in)</option>
              </select>
            </div>
            {planError && (
              <p role="alert" className="text-xs font-semibold text-red-600">
                {planError}
              </p>
            )}
            <div className="flex gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                onClick={() => setShowPlanDialog(false)}
              >
                Cancel
              </Button>
              <Button type="submit" className="flex-1" disabled={planSaving}>
                {planSaving ? 'Saving…' : editingPlan ? 'Save Changes' : 'Create Plan'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Student Plan & Voucher Assignment Dialog */}
      <Dialog open={showStudentDialog} onOpenChange={setShowStudentDialog}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-[var(--navy)]">
              {editingStudent
                ? `Assign Plan & Voucher: ${editingStudent.student_name}`
                : 'Assign Plan & Voucher'}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveStudent} className="space-y-4 pt-2">
            <div>
              <label className={labelClass}>Tuition Plan</label>
              <select
                className={fieldClass}
                value={studentForm.tuition_plan_id}
                onChange={(e) =>
                  setStudentForm({ ...studentForm, tuition_plan_id: e.target.value })
                }
              >
                <option value="">
                  School Default {schoolDefaultFee ? `(${money(schoolDefaultFee, defaultCurrency)}/mo)` : '(Not Set)'}
                </option>
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} — {money(p.amount, p.currency || defaultCurrency)} / {p.billing_frequency} ({p.schedule_days}d/wk)
                  </option>
                ))}
              </select>
              <p className="mt-1 text-xs text-[var(--slate)]">
                Selecting School Default will use the default tuition fee set above when auto-generating invoices.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelClass}>Sibling Discount (%)</label>
                <Input
                  type="number"
                  min="0"
                  max="100"
                  step="0.5"
                  placeholder="e.g. 10"
                  value={studentForm.sibling_discount_pct}
                  onChange={(e) =>
                    setStudentForm({ ...studentForm, sibling_discount_pct: e.target.value })
                  }
                />
              </div>
              <div>
                <label className={labelClass}>State Voucher / Scholarship</label>
                <select
                  className={fieldClass}
                  value={studentForm.state_voucher_program}
                  onChange={(e) =>
                    setStudentForm({ ...studentForm, state_voucher_program: e.target.value })
                  }
                >
                  <option value="none">None</option>
                  <option value="fl_step_up_pep">FL Step Up / PEP</option>
                  <option value="fl_fes_ua">FL FES-UA Unique Abilities</option>
                  <option value="ma_eec">MA EEC Childcare Voucher</option>
                  <option value="private_scholarship">Private Scholarship</option>
                  <option value="custom">Other Voucher / ESA</option>
                </select>
              </div>
            </div>

            {studentForm.state_voucher_program !== 'none' && (
              <div className="grid grid-cols-2 gap-3 rounded-lg border border-[var(--line)] bg-[var(--bg-soft)] p-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-700">
                    Voucher ID / Certificate #
                  </label>
                  <Input
                    placeholder="e.g. PEP-2026-FL"
                    value={studentForm.state_voucher_id}
                    onChange={(e) =>
                      setStudentForm({ ...studentForm, state_voucher_id: e.target.value })
                    }
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-700">
                    Voucher Co-Pay Deduction ($)
                  </label>
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="e.g. 500.00"
                    value={studentForm.state_voucher_amount}
                    onChange={(e) =>
                      setStudentForm({ ...studentForm, state_voucher_amount: e.target.value })
                    }
                  />
                </div>
              </div>
            )}

            {studentError && (
              <p role="alert" className="text-xs font-semibold text-red-600">
                {studentError}
              </p>
            )}

            <div className="flex gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                onClick={() => setShowStudentDialog(false)}
              >
                Cancel
              </Button>
              <Button type="submit" className="flex-1" disabled={studentSaving}>
                {studentSaving ? 'Saving…' : 'Save Assignment'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!selectedReceipt} onOpenChange={(open) => !open && setSelectedReceipt(null)}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto p-0">
          <DialogHeader className="sr-only">
            <DialogTitle>Payment receipt</DialogTitle>
          </DialogHeader>
          {selectedReceipt && (
            <div className="p-6">
              <ReceiptSummary invoice={selectedReceipt} school={schoolProfile} />
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line)] pt-3 print:hidden">
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" onClick={() => window.print()}>Print receipt</Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const url = selectedReceipt.receipt_url && /^https?:\/\//i.test(selectedReceipt.receipt_url)
                        ? selectedReceipt.receipt_url
                        : `/billing/receipt/${encodeURIComponent(selectedReceipt.id)}`
                      window.open(url, '_blank', 'noopener,noreferrer')
                    }}
                  >
                    Open in new window
                  </Button>
                  {selectedReceipt.receipt_url && /^https?:\/\//i.test(selectedReceipt.receipt_url) && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => window.open(`/billing/receipt/${encodeURIComponent(selectedReceipt.id)}`, '_blank', 'noopener,noreferrer')}
                    >
                      Doodlepad receipt
                    </Button>
                  )}
                </div>
                <Button size="sm" variant="outline" onClick={() => setSelectedReceipt(null)}>
                  Close
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
