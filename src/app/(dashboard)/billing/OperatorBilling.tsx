'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  ArrowUpDown,
  Building,
  Calculator,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  Edit2,
  FileSpreadsheet,
  Layers,
  Plus,
  Search,
  Users,
} from 'lucide-react'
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
  calculateSplitPaySummary,
  countByFilter,
  dayString,
  exportInvoicesCsv,
  exportVoucherClaimsCsv,
  isOverdue,
  matchesFilter,
  searchInvoices,
  sortInvoices,
  summarize,
  type BillingFilter,
  type InvoiceSortDirection,
  type InvoiceSortField,
  type TuitionCalculationParams,
} from '@/lib/billing'
import { childName, type FamilyView } from '@/lib/families'
import { parseFamilyBillingProfile, SLIDING_SCALE_TIERS, VOUCHER_PROGRAMS } from '@/lib/family-billing-profile'
import { PAYMENT_CURRENCIES } from '@/lib/payments'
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

export type OperatorInvoice = {
  id: string
  student_id: string | null
  parent_email: string
  title: string
  description: string | null
  amount: number
  currency: string | null
  due_date: string | null
  status: 'draft' | 'sent' | 'paid' | 'void'
  paid_at: string | null
  stripe_checkout_session_id?: string | null
  last_reminder_at?: string | null
  payment_reference?: string | null
  payment_note?: string | null
  payment_method?: string | null
  receipt_url?: string | null
  created_at: string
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
  status: 'sent',
}
const emptyOffline = () => ({
  method: 'bank_transfer',
  date: new Date().toISOString().slice(0, 10),
  reference: '',
  note: '',
})

/** The school's billing page: every invoice by status, money totals, and the actions on each. */
export default function OperatorBilling({
  initialInvoices,
  families,
  defaultCurrency = 'USD',
  initialPlans = STARTER_TUITION_PLANS,
}: {
  initialInvoices: OperatorInvoice[]
  families: FamilyView[]
  defaultCurrency?: string
  initialPlans?: TuitionPlan[]
}) {
  const [invoices, setInvoices] = useState(initialInvoices)
  const [filter, setFilter] = useState<BillingFilter>('open')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState<InvoiceForm>(emptyForm)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const [offlineInvoice, setOfflineInvoice] = useState<OperatorInvoice | null>(null)
  const [offline, setOffline] = useState(emptyOffline())
  const [offlineError, setOfflineError] = useState('')
  const [editing, setEditing] = useState<OperatorInvoice | null>(null)
  const [edit, setEdit] = useState({ title: '', description: '', amount: '', due_date: '' })
  const [editError, setEditError] = useState('')

  // View switch: Invoices or Tuition Plans & Voucher Ledger
  const [billingTab, setBillingTab] = useState<'invoices' | 'tuition_plans'>('invoices')
  const [plans, setPlans] = useState<TuitionPlan[]>(initialPlans)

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

  const [search, setSearch] = useState('')
  const [sortBy, setSortBy] = useState<InvoiceSortField>('due_date')
  const [sortDir, setSortDir] = useState<InvoiceSortDirection>('asc')

  const [showCalc, setShowCalc] = useState(false)
  const [calcTarget, setCalcTarget] = useState<'create' | 'edit'>('create')
  const [calcParams, setCalcParams] = useState<TuitionCalculationParams>({
    baseTuition: 800,
    period: 'monthly',
    discountType: 'none',
    discountLabel: '',
    discountAmount: 0,
    discountPercent: 0,
    voucherProgram: 'none',
    voucherName: '',
    voucherReference: '',
    voucherAmount: 0,
    prorationAmount: 0,
    prorationNote: '',
  })
  const [autoAppliedProfile, setAutoAppliedProfile] = useState(false)

  const applyFamilyProfile = (familyId: string) => {
    const pickedFamily = families.find((f) => f.id === familyId)
    if (!pickedFamily) {
      setAutoAppliedProfile(false)
      return
    }

    const rawNotes = (pickedFamily as any).notes || pickedFamily.payment_split_notes
    const profile = parseFamilyBillingProfile(rawNotes, pickedFamily.id)
    const isNonDefault =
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
        discountType:
          profile.tier !== 'tier_1_full'
            ? 'sliding_scale'
            : discountPercent > 0 || (profile.discountAmount || 0) > 0
              ? 'custom'
              : 'none',
        discountLabel:
          profile.tierLabel || (profile.tier !== 'tier_1_full' ? tierPreset?.label || '' : ''),
        discountPercent: discountPercent,
        discountAmount: discountPercent === 0 ? profile.discountAmount || 0 : 0,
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

  const today = dayString()
  const counts = useMemo(() => countByFilter(invoices, today), [invoices, today])
  const sendable = invoices.filter((i) => i.status === 'draft' && Number(i.amount) > 0).length
  const totals = useMemo(() => summarize(invoices, today), [invoices, today])
  const familyByEmail = useMemo(
    () => new Map(families.map((family) => [family.email.toLowerCase(), family.name])),
    [families],
  )
  const shown = useMemo(() => {
    const list = invoices.filter((invoice) => matchesFilter(invoice, filter, today))
    const searched = search ? searchInvoices(list, search, familyByEmail) : list
    return sortInvoices(searched, sortBy, sortDir, familyByEmail)
  }, [invoices, filter, search, sortBy, sortDir, today, familyByEmail])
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
          : 'Invoice voided.',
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

  const saveEdit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!editing) return
    setSaving(true)
    setEditError('')
    try {
      const res = await fetch('/api/invoices', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: editing.id, edit }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.invoice) {
        setEditError(data.error || 'Could not save the draft.')
        return
      }
      replace(data.invoice)
      setEditing(null)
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
      const res = await fetch('/api/invoices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, student_id: form.student_id || null }),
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
      const res = await fetch(`/api/invoices/${offlineInvoice.id}/offline-payment`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(offline),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.invoice) {
        setOfflineError(data.error || 'Could not record the payment.')
        return
      }
      replace(data.invoice)
      setOfflineInvoice(null)
      setNotice('Payment recorded. The invoice is now paid.')
    } catch {
      setOfflineError('Could not record the payment. Check your connection and try again.')
    } finally {
      setSaving(false)
    }
  }

  const emptyText: Record<BillingFilter, string> = {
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
          <h1 className="text-2xl font-bold text-gray-900">Billing</h1>
          <p className="mt-1 text-gray-500">Invoice families and keep track of what is paid.</p>
        </div>
        <Button
          disabled={families.length === 0}
          onClick={() => {
            setForm({
              ...emptyForm,
              currency: defaultCurrency,
              family_id: families.length === 1 ? families[0].id : '',
            })
            setFormError('')
            setShowForm(true)
          }}
        >
          <Plus className="mr-2 h-4 w-4" />
          New invoice
        </Button>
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

      <div className="mb-6 grid gap-4 md:grid-cols-3">
        {(
          [
            ['outstanding', 'Outstanding'],
            ['overdue', 'Overdue'],
            ['collected', 'Collected this month'],
          ] as const
        ).map(([key, label]) => {
          const rows = totals.filter((t) => t[key] > 0)
          return (
            <Card key={key}>
              <CardContent className="p-5">
                <p className="text-sm font-semibold text-[var(--slate)]">{label}</p>
                {rows.length === 0 ? (
                  <p className="mt-2 text-2xl font-black text-[var(--navy)]">—</p>
                ) : (
                  rows.map((t) => (
                    <p
                      key={t.currency}
                      className={`mt-2 text-2xl font-black ${key === 'overdue' ? 'text-red-700' : 'text-[var(--navy)]'}`}
                    >
                      {money(t[key], t.currency)}
                    </p>
                  ))
                )}
              </CardContent>
            </Card>
          )
        })}
      </div>

      {splitPay.totalVoucherClaims > 0 && (
        <Card className="mb-6 border-emerald-200 bg-emerald-50/50">
          <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-800">
                <FileSpreadsheet className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-bold text-emerald-950">
                  State Vouchers & Split-Pay Remittance Claims Active
                </p>
                <p className="text-xs text-emerald-800">
                  {splitPay.claims.length} claim{splitPay.claims.length === 1 ? '' : 's'} totaling{' '}
                  <span className="font-bold">${splitPay.totalVoucherClaims.toFixed(2)}</span>{' '}
                  (MA EEC / FL Step Up / PEP) parallel state billing.
                </p>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={downloadVouchersCsv}
              className="border-emerald-300 bg-white text-emerald-900 hover:bg-emerald-100"
            >
              <Download className="mr-1.5 h-3.5 w-3.5" />
              Export Voucher Claims CSV
            </Button>
          </CardContent>
        </Card>
      )}

      <div className="mb-4 flex items-center gap-2">
        <label htmlFor="billing-status-filter" className="text-sm font-medium text-[var(--navy)]">
          Status:
        </label>
        <select
          id="billing-status-filter"
          aria-label="Filter by invoice status"
          value={filter}
          onChange={(e) => setFilter(e.target.value as BillingFilter)}
          className="h-9 rounded-lg border border-[var(--line)] bg-white px-3 text-sm font-medium text-[var(--navy)] shadow-xs transition hover:border-[var(--navy)] focus:border-[var(--navy)] focus:outline-hidden focus:ring-1 focus:ring-[var(--navy)]"
        >
          {BILLING_FILTERS.map((f) => (
            <option key={f} value={f}>
              {FILTER_LABELS[f]} ({counts[f]})
            </option>
          ))}
        </select>
      </div>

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

      {/* Search, Sort, and CSV Export Toolbar */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-1 flex-wrap items-center gap-2 sm:max-w-md">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
            <Input
              placeholder="Search family, student, title, or reference…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 h-9 text-sm"
            />
          </div>
          {search && (
            <Button variant="ghost" size="sm" onClick={() => setSearch('')}>
              Clear
            </Button>
          )}
        </div>
        <div className="flex items-center gap-2">
          <label className="text-xs font-semibold text-gray-500 whitespace-nowrap">Sort:</label>
          <select
            className="h-9 rounded-lg border border-[var(--line)] bg-white px-2.5 text-xs font-medium text-gray-700"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as InvoiceSortField)}
          >
            <option value="due_date">Due date</option>
            <option value="created_at">Issue date</option>
            <option value="amount">Amount</option>
            <option value="family">Family name</option>
            <option value="status">Status</option>
          </select>
          <Button
            variant="outline"
            size="sm"
            className="h-9 px-2.5 text-xs"
            onClick={() => setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))}
            title={sortDir === 'asc' ? 'Ascending (click for descending)' : 'Descending (click for ascending)'}
          >
            <ArrowUpDown className="h-3.5 w-3.5 mr-1" />
            {sortDir.toUpperCase()}
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-9 text-xs"
            onClick={downloadCsv}
            disabled={shown.length === 0}
            title="Export filtered invoices to CSV for Wave, QuickBooks, Sage, or accountant"
          >
            <Download className="h-3.5 w-3.5 mr-1" />
            Export CSV
          </Button>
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
            {search ? `No invoices matching "${search}" found in ${FILTER_LABELS[filter]}.` : emptyText[filter]}
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {shown.map((invoice) => {
            const late = isOverdue(invoice, today)
            const familyName = familyByEmail.get(invoice.parent_email.toLowerCase())
            const checkoutStarted = Boolean(invoice.stripe_checkout_session_id)
            const busy = busyId === invoice.id
            return (
              <Card key={invoice.id}>
                <CardContent className="p-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        {late ? (
                          <Badge variant="destructive">Overdue</Badge>
                        ) : (
                          <Badge
                            variant={
                              invoice.status === 'paid'
                                ? 'success'
                                : invoice.status === 'sent'
                                  ? 'warning'
                                  : 'secondary'
                            }
                          >
                            {invoice.status === 'sent' ? 'open' : invoice.status}
                          </Badge>
                        )}
                        {invoice.due_date &&
                          invoice.status !== 'paid' &&
                          invoice.status !== 'void' && (
                            <span className="text-xs font-semibold text-[var(--slate-light)]">
                              Due {new Date(`${invoice.due_date}T12:00:00`).toLocaleDateString()}
                            </span>
                          )}
                      </div>
                      <h3 className="mt-2 font-bold text-[var(--navy)]">{invoice.title}</h3>
                      <p className="mt-1 text-sm text-[var(--slate)]">
                        {familyName ?? invoice.parent_email}
                        {invoice.students
                          ? ` · ${invoice.students.first_name} ${invoice.students.last_name}`
                          : ''}
                      </p>
                      {invoice.description && (
                        <p className="mt-1 truncate text-sm text-[var(--slate)]">
                          {invoice.description.split('\n')[0]}
                        </p>
                      )}
                    </div>
                    <div className="text-right">
                      <p className="text-xl font-black text-[var(--navy)]">
                        {money(invoice.amount, invoice.currency || 'USD')}
                      </p>
                      {invoice.status === 'draft' && !(Number(invoice.amount) > 0) && (
                        <p className="mt-1 text-xs font-semibold text-amber-800">Amount needed</p>
                      )}
                    </div>
                  </div>

                  {invoice.status === 'paid' && (
                    <p className="mt-3 text-xs text-[var(--slate)]">
                      Paid {invoice.paid_at ? new Date(invoice.paid_at).toLocaleDateString() : ''}
                      {invoice.payment_method?.startsWith('offline_')
                        ? ` · ${invoice.payment_method.slice(8).replaceAll('_', ' ')}`
                        : invoice.payment_method === 'stripe'
                          ? ' · Stripe'
                          : ''}
                      {invoice.payment_reference ? ` · ${invoice.payment_reference}` : ''}
                      {invoice.payment_note ? ` · ${invoice.payment_note}` : ''}
                      {invoice.receipt_url && (
                        <>
                          {' · '}
                          <a
                            href={invoice.receipt_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-semibold underline"
                          >
                            Receipt
                          </a>
                        </>
                      )}
                    </p>
                  )}

                  {(invoice.status === 'draft' || invoice.status === 'sent') && (
                    <div className="mt-4 flex flex-wrap gap-2">
                      {invoice.status === 'draft' && (
                        <Button
                          size="sm"
                          disabled={busy || !(Number(invoice.amount) > 0)}
                          onClick={() => changeStatus(invoice, 'sent')}
                        >
                          Send to family
                        </Button>
                      )}
                      {invoice.status === 'draft' && !checkoutStarted && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={() => {
                            setEditError('')
                            setEdit({
                              title: invoice.title,
                              description: invoice.description ?? '',
                              amount: String(Number(invoice.amount)),
                              due_date: invoice.due_date ?? '',
                            })
                            setEditing(invoice)
                          }}
                        >
                          Edit
                        </Button>
                      )}
                      {invoice.status === 'sent' && (
                        <Button
                          size="sm"
                          disabled={busy}
                          onClick={() => {
                            setOfflineError('')
                            setOffline(emptyOffline())
                            setOfflineInvoice(invoice)
                          }}
                        >
                          Record payment
                        </Button>
                      )}
                      {invoice.status === 'sent' && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={() => remind(invoice)}
                        >
                          Send reminder
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => changeStatus(invoice, 'void')}
                      >
                        {checkoutStarted ? 'Cancel checkout and void' : 'Void'}
                      </Button>
                      {invoice.status === 'sent' && invoice.last_reminder_at && (
                        <p className="w-full text-xs text-[var(--slate)]">
                          Last reminded {new Date(invoice.last_reminder_at).toLocaleDateString()}
                        </p>
                      )}
                      {checkoutStarted && (
                        <p className="w-full text-xs text-[var(--slate)]">
                          The family started paying online. Voiding or recording a payment first
                          ends that checkout, unless they have already paid.
                        </p>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      <Dialog open={showForm} onOpenChange={setShowForm}>
        <DialogContent>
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
                  setForm({ ...form, family_id: familyId, student_id: '' })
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
        <DialogContent>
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
          if (!open && !saving) setOfflineInvoice(null)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record payment</DialogTitle>
          </DialogHeader>
          <form onSubmit={recordOffline} className="mt-4 space-y-4">
            <p className="text-sm text-[var(--slate)]">
              Record the full payment of{' '}
              {offlineInvoice ? money(offlineInvoice.amount, offlineInvoice.currency || 'USD') : ''}{' '}
              for {offlineInvoice?.title}. Use this only after the school has received the money.
            </p>
            <label className="block text-sm font-medium">
              Payment method
              <select
                className={`${fieldClass} mt-1`}
                value={offline.method}
                onChange={(e) => setOffline({ ...offline, method: e.target.value })}
              >
                <option value="bank_transfer">Bank transfer</option>
                <option value="cash">Cash</option>
                <option value="cheque">Cheque</option>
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
            <label className="block text-sm font-medium">
              Reference (optional)
              <Input
                className="mt-1"
                maxLength={200}
                placeholder="Transfer reference or cheque number"
                value={offline.reference}
                onChange={(e) => setOffline({ ...offline, reference: e.target.value })}
              />
            </label>
            <label className="block text-sm font-medium">
              Internal note (optional)
              <Textarea
                className="mt-1"
                maxLength={1000}
                value={offline.note}
                onChange={(e) => setOffline({ ...offline, note: e.target.value })}
              />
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

            {/* Discounts */}
            <div className="rounded-lg border border-[var(--line)] bg-[var(--bg-soft)] p-3 space-y-2.5">
              <p className="text-xs font-bold text-[var(--navy)] uppercase tracking-wider">Discounts & Financial Aid</p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-700">Discount Category</label>
                  <select
                    className={fieldClass}
                    value={calcParams.discountType || 'none'}
                    onChange={(e) => setCalcParams({ ...calcParams, discountType: e.target.value as any })}
                  >
                    <option value="none">None</option>
                    <option value="military">Active-Duty Military (e.g. 10%)</option>
                    <option value="sibling">Sibling Discount</option>
                    <option value="staff">Staff / Guide Discount</option>
                    <option value="sliding_scale">Indexed Sliding-Scale Tier (Montessori)</option>
                    <option value="financial_aid">Need-Based Financial Aid</option>
                    <option value="custom">Custom Discount</option>
                  </select>
                </div>
                {calcParams.discountType !== 'none' && (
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
                          if (calcParams.discountPercent || (!calcParams.discountAmount && calcParams.discountType === 'military')) {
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

            {/* Voucher & Scholarship Split-Pay */}
            <div className="rounded-lg border border-[var(--line)] bg-[var(--bg-soft)] p-3 space-y-2.5">
              <p className="text-xs font-bold text-[var(--navy)] uppercase tracking-wider">State Voucher / Scholarship Co-Pay Credit</p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-700">Program</label>
                  <select
                    className={fieldClass}
                    value={calcParams.voucherProgram || 'none'}
                    onChange={(e) => setCalcParams({ ...calcParams, voucherProgram: e.target.value as any })}
                  >
                    <option value="none">None</option>
                    <option value="fl_step_up_pep">FL Step Up / PEP Scholarship</option>
                    <option value="fl_fes_ua">FL FES-UA Unique Abilities</option>
                    <option value="ma_eec">MA EEC Childcare Voucher</option>
                    <option value="private_scholarship">Private Foundation Scholarship</option>
                    <option value="custom">Other State / Private Voucher</option>
                  </select>
                </div>
                {calcParams.voucherProgram !== 'none' && (
                  <div>
                    <label className="mb-1 block text-xs font-medium text-gray-700">Voucher Credit Deducted ($)</label>
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="500.00"
                      value={calcParams.voucherAmount || ''}
                      onChange={(e) => setCalcParams({ ...calcParams, voucherAmount: Number(e.target.value) || 0 })}
                    />
                  </div>
                )}
              </div>
              {calcParams.voucherProgram !== 'none' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-gray-700">Reference / Certificate #</label>
                    <Input
                      placeholder="e.g. PEP-2026-FL"
                      value={calcParams.voucherReference || ''}
                      onChange={(e) => setCalcParams({ ...calcParams, voucherReference: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-gray-700">Program Label</label>
                    <Input
                      placeholder="Custom voucher name"
                      value={calcParams.voucherName || ''}
                      onChange={(e) => setCalcParams({ ...calcParams, voucherName: e.target.value })}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Prorations */}
            <div className="rounded-lg border border-[var(--line)] bg-[var(--bg-soft)] p-3 space-y-2.5">
              <p className="text-xs font-bold text-[var(--navy)] uppercase tracking-wider">Proration & Schedule Adjustment</p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-700">Adjustment Amount ($)</label>
                  <Input
                    type="number"
                    step="0.01"
                    placeholder="+45.00 or -50.00"
                    value={calcParams.prorationAmount || ''}
                    onChange={(e) => setCalcParams({ ...calcParams, prorationAmount: Number(e.target.value) || 0 })}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-700">Proration Note</label>
                  <Input
                    placeholder="e.g. 3 mid-month start days"
                    value={calcParams.prorationNote || ''}
                    onChange={(e) => setCalcParams({ ...calcParams, prorationNote: e.target.value })}
                  />
                </div>
              </div>
            </div>

            {/* Live Preview Box */}
            <div className="rounded-lg border border-[var(--emerald)]/40 bg-[var(--emerald-tint)]/20 p-3.5 space-y-1.5">
              <p className="text-xs font-bold text-[var(--emerald-dark)] uppercase">Calculated Math Preview</p>
              <pre className="text-xs whitespace-pre-wrap font-mono text-[var(--navy)] bg-white/80 p-2.5 rounded border border-[var(--line)]">
                {calculateTuitionBreakdown(calcParams).breakdownText}
              </pre>
            </div>

            <div className="flex gap-3 pt-2">
              <Button type="button" variant="outline" className="flex-1" onClick={() => setShowCalc(false)}>
                Cancel
              </Button>
              <Button type="button" className="flex-1" onClick={applyCalculation}>
                Apply & Insert Breakdown
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
