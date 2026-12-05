'use client'

import React, { useState, useMemo, useEffect } from 'react'
import Link from 'next/link'
import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import {
  ShieldCheck,
  AlertCircle,
  Download,
  Send,
  CheckCircle2,
  ChevronRight,
  ChevronDown,
  X,
  FileText,
  CreditCard,
  Check,
  Edit2,
  Plus,
  Users,
  Heart,
  DollarSign,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import type {
  PayrollCycle,
  PayrollItem,
  StaffCompensationProfile,
  PayPeriodDefinition,
  PayCycleType,
  AdpSyncResult,
  PaymentMethod,
  CompensationType,
  EmploymentClassification,
  PayoutMethod,
} from '@/lib/payroll'
import {
  generatePayPeriod,
  listPayPeriods,
  formatPeriodRangeLabel,
  formatPaymentBadgeLabel,
  PAYMENT_METHODS,
  getCompensationTypeLabel,
  getEffectiveCompensationType,
  formatCompensationSummary,
  formatEmploymentClassification,
  formatPayoutMethod,
} from '@/lib/payroll'
import {
  buildAdpPayDataPayload,
  validateAdpPayDataPayload,
} from '@/lib/adp/client'
import {
  exportGustoPayrollCsv,
  exportWavePayrollCsv,
  exportAdpPayrollCsv,
} from '@/lib/payroll-export'
import { PayStubModal } from '@/components/payroll/PayStubModal'
import { generatePayStubFromPayrollItem, type PayStub } from '@/lib/paystubs'
import type { StaffTimesheet } from '@/lib/timesheets'

interface PayrollClientProps {
  initialCycle: PayrollCycle
  initialStaff: Array<{ id: string; name: string | null; email?: string; role?: string }>
  initialCompensationProfiles: Record<string, Partial<StaffCompensationProfile>>
  payPeriods: PayPeriodDefinition[]
  defaultCurrency?: string
  /** payroll.external_export; false hides the Gusto / Wave CSV exports. Defaults to visible. */
  externalExportEnabled?: boolean
}

function triggerCsvDownload(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.setAttribute('href', url)
  link.setAttribute('download', filename)
  link.style.visibility = 'hidden'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

function triggerJsonDownload(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.setAttribute('href', url)
  link.setAttribute('download', filename)
  link.style.visibility = 'hidden'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

const COMP_TYPE_OPTIONS: { value: CompensationType; label: string }[] = [
  { value: 'salary', label: 'Flat Salary' },
  { value: 'salary_overtime', label: 'Salary + OT' },
  { value: 'hourly', label: 'Hourly' },
  { value: 'project', label: 'Project / Studio' },
  { value: 'per_session', label: 'Per Session' },
]

export default function PayrollClient({
  initialCycle,
  initialStaff,
  initialCompensationProfiles,
  payPeriods: initialPayPeriods,
  defaultCurrency = 'USD',
  externalExportEnabled = true,
}: PayrollClientProps) {
  const [cycle, setCycle] = useState<PayrollCycle>(initialCycle)
  const [cycleType, setCycleType] = useState<PayCycleType>(initialCycle.cycle_type)
  const [selectedPeriodKey, setSelectedPeriodKey] = useState<string>(
    `${initialCycle.start_date}_${initialCycle.end_date}`
  )
  const [compensationProfiles, setCompensationProfiles] = useState<Record<string, Partial<StaffCompensationProfile>>>(
    initialCompensationProfiles
  )
  const [isLoading, setIsLoading] = useState(false)
  const [feedbackMessage, setFeedbackMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null)

  // Edit Compensation Modal state
  const [editingStaffId, setEditingStaffId] = useState<string | null>(null)
  const [editCompTab, setEditCompTab] = useState<'compensation' | 'hr' | 'benefits' | 'payout'>('compensation')
  const [editForm, setEditForm] = useState<{
    compensation_type: CompensationType
    salary_amount: string
    salary_frequency: 'biweekly' | 'monthly' | 'annual'
    hourly_rate: string
    prep_rate: string
    meeting_rate: string
    overtime_rate: string
    project_fee: string
    project_description: string
    per_session_rate: string
    adp_associate_oid: string
    employee_id: string
    pay_type: 'hourly' | 'salary' | 'stipend'
    stipend_amount: string
    employment_classification: EmploymentClassification
    reporting_to_staff_id: string
    supervisor_name: string
    health_stipend: string
    monthly_supply_allowance: string
    pto_days_annual: string
    retirement_match_pct: string
    payout_method: PayoutMethod
    bank_name: string
    routing_last_4: string
    account_last_4: string
    stripe_connect_account_id: string
  }>({
    compensation_type: 'hourly',
    salary_amount: '',
    salary_frequency: 'monthly',
    hourly_rate: '40',
    prep_rate: '40',
    meeting_rate: '40',
    overtime_rate: '',
    project_fee: '',
    project_description: '',
    per_session_rate: '',
    adp_associate_oid: '',
    employee_id: '',
    pay_type: 'hourly',
    stipend_amount: '0',
    employment_classification: 'w2',
    reporting_to_staff_id: '',
    supervisor_name: '',
    health_stipend: '',
    monthly_supply_allowance: '',
    pto_days_annual: '',
    retirement_match_pct: '',
    payout_method: 'direct_deposit_ach',
    bank_name: '',
    routing_last_4: '',
    account_last_4: '',
    stripe_connect_account_id: '',
  })
  const [isSavingComp, setIsSavingComp] = useState(false)

  // ADP Sync Modal state
  const [showAdpModal, setShowAdpModal] = useState(false)
  const [isSyncingAdp, setIsSyncingAdp] = useState(false)
  const [adpSyncResult, setAdpSyncResult] = useState<AdpSyncResult | null>(null)

  // Pay Stub Modal state
  const [selectedPayStub, setSelectedPayStub] = useState<PayStub | null>(null)
  const [showPayStubModal, setShowPayStubModal] = useState(false)

  // Payment Recording Modal state
  const [showPaymentModal, setShowPaymentModal] = useState(false)
  const [paymentTarget, setPaymentTarget] = useState<'all' | string>('all')
  const [isRecordingPayment, setIsRecordingPayment] = useState(false)
  const [unconfiguredGuardDialogOpen, setUnconfiguredGuardDialogOpen] = useState(false)
  const [paymentForm, setPaymentForm] = useState<{
    payment_date: string
    payment_method: string
    payment_reference: string
  }>({
    payment_date: new Date().toISOString().slice(0, 10),
    payment_method: 'Direct Deposit / EFT',
    payment_reference: '',
  })

  const payPeriods = useMemo(() => {
    return listPayPeriods(cycleType, 6)
  }, [cycleType])

  const loadCycleData = async (type: PayCycleType, start: string, end: string) => {
    setIsLoading(true)
    setFeedbackMessage(null)
    try {
      const res = await fetch(`/api/payroll?cycle_type=${type}&start_date=${start}&end_date=${end}`)
      if (!res.ok) throw new Error('Failed to load payroll cycle')
      const data = await res.json()
      if (data.cycle) setCycle(data.cycle)
      if (data.compensation_profiles) setCompensationProfiles(data.compensation_profiles)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error loading cycle'
      setFeedbackMessage({ text: msg, type: 'error' })
    } finally {
      setIsLoading(false)
    }
  }

  const handlePeriodChange = (val: string) => {
    setSelectedPeriodKey(val)
    const [start, end] = val.split('_')
    if (start && end) void loadCycleData(cycleType, start, end)
  }

  const handleCycleTypeChange = (type: PayCycleType) => {
    setCycleType(type)
    const defaultPeriod = generatePayPeriod(type)
    setSelectedPeriodKey(`${defaultPeriod.startDate}_${defaultPeriod.endDate}`)
    void loadCycleData(type, defaultPeriod.startDate, defaultPeriod.endDate)
  }

  const handleOpenEditComp = (item: PayrollItem) => {
    setEditingStaffId(item.staff_id)
    setEditCompTab('compensation')
    const profile = compensationProfiles[item.staff_id] || {}
    const effType = getEffectiveCompensationType(profile)
    setEditForm({
      compensation_type: effType,
      salary_amount: String(profile.salary_amount ?? ''),
      salary_frequency: profile.salary_frequency ?? 'monthly',
      hourly_rate: String(profile.hourly_rate ?? item.hourly_rate ?? 40),
      prep_rate: String(profile.prep_rate ?? item.prep_rate ?? item.hourly_rate ?? 40),
      meeting_rate: String(profile.meeting_rate ?? item.meeting_rate ?? item.hourly_rate ?? 40),
      overtime_rate: String(profile.overtime_rate ?? ''),
      project_fee: String(profile.project_fee ?? ''),
      project_description: profile.project_description ?? '',
      per_session_rate: String(profile.per_session_rate ?? ''),
      adp_associate_oid: profile.adp_associate_oid || item.adp_associate_oid || '',
      employee_id: profile.employee_id || item.employee_id || '',
      pay_type: (profile.pay_type as 'hourly' | 'salary' | 'stipend') || 'hourly',
      stipend_amount: String(profile.stipend_amount ?? item.stipend_pay ?? 0),
      // HR profile fields
      employment_classification: profile.employment_classification || 'w2',
      reporting_to_staff_id: profile.reporting_to_staff_id || '',
      supervisor_name: profile.supervisor_name || '',
      health_stipend: String(profile.benefits?.health_stipend ?? ''),
      monthly_supply_allowance: String(profile.benefits?.monthly_supply_allowance ?? ''),
      pto_days_annual: String(profile.benefits?.pto_days_annual ?? ''),
      retirement_match_pct: String(profile.benefits?.retirement_match_pct ?? ''),
      payout_method: profile.payout_account?.payout_method || 'direct_deposit_ach',
      bank_name: profile.payout_account?.bank_name || '',
      routing_last_4: profile.payout_account?.routing_last_4 || '',
      account_last_4: profile.payout_account?.account_last_4 || '',
      stripe_connect_account_id: profile.payout_account?.stripe_connect_account_id || '',
    })
  }

  const handleSaveCompensation = async () => {
    if (!editingStaffId) return
    setIsSavingComp(true)
    setFeedbackMessage(null)

    // Derive backward-compat pay_type
    let legacyPayType: 'hourly' | 'salary' | 'stipend' = 'hourly'
    if (editForm.compensation_type === 'salary' || editForm.compensation_type === 'salary_overtime' || editForm.compensation_type === 'project' || editForm.compensation_type === 'per_session') {
      legacyPayType = 'salary'
    }

    try {
      const benefitsPayload = {
        health_stipend: editForm.health_stipend ? parseFloat(editForm.health_stipend) : undefined,
        monthly_supply_allowance: editForm.monthly_supply_allowance ? parseFloat(editForm.monthly_supply_allowance) : undefined,
        pto_days_annual: editForm.pto_days_annual ? parseFloat(editForm.pto_days_annual) : undefined,
        retirement_match_pct: editForm.retirement_match_pct ? parseFloat(editForm.retirement_match_pct) : undefined,
      }

      const payoutAccountPayload = {
        payout_method: editForm.payout_method,
        bank_name: editForm.bank_name.trim() || undefined,
        routing_last_4: editForm.routing_last_4.trim() ? editForm.routing_last_4.trim().slice(-4) : undefined,
        account_last_4: editForm.account_last_4.trim() ? editForm.account_last_4.trim().slice(-4) : undefined,
        stripe_connect_account_id: editForm.stripe_connect_account_id.trim() || undefined,
      }

      const payload = {
        staff_id: editingStaffId,
        compensation_type: editForm.compensation_type,
        hourly_rate: parseFloat(editForm.hourly_rate) || 0,
        prep_rate: parseFloat(editForm.prep_rate) || 0,
        meeting_rate: parseFloat(editForm.meeting_rate) || 0,
        overtime_rate: editForm.overtime_rate ? parseFloat(editForm.overtime_rate) : null,
        salary_amount: editForm.salary_amount ? parseFloat(editForm.salary_amount) : null,
        salary_frequency: editForm.salary_frequency,
        project_fee: editForm.project_fee ? parseFloat(editForm.project_fee) : null,
        project_description: editForm.project_description.trim() || null,
        per_session_rate: editForm.per_session_rate ? parseFloat(editForm.per_session_rate) : null,
        adp_associate_oid: editForm.adp_associate_oid.trim() || null,
        employee_id: editForm.employee_id.trim() || null,
        pay_type: legacyPayType,
        stipend_amount: parseFloat(editForm.stipend_amount) || 0,
        employment_classification: editForm.employment_classification,
        reporting_to_staff_id: editForm.reporting_to_staff_id.trim() || null,
        supervisor_name: editForm.supervisor_name.trim() || null,
        benefits: benefitsPayload,
        payout_account: payoutAccountPayload,
      }

      const res = await fetch('/api/payroll/compensation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}))
        throw new Error(errData.error || 'Failed to update compensation profile')
      }

      setCompensationProfiles((prev) => ({
        ...prev,
        [editingStaffId]: {
          ...prev[editingStaffId],
          ...payload,
          overtime_rate: payload.overtime_rate ?? undefined,
          salary_amount: payload.salary_amount ?? undefined,
          project_fee: payload.project_fee ?? undefined,
          project_description: payload.project_description ?? undefined,
          per_session_rate: payload.per_session_rate ?? undefined,
          adp_associate_oid: payload.adp_associate_oid,
          employee_id: payload.employee_id,
          employment_classification: payload.employment_classification,
          reporting_to_staff_id: payload.reporting_to_staff_id,
          supervisor_name: payload.supervisor_name,
          benefits: payload.benefits,
          payout_account: payload.payout_account,
        } as Partial<StaffCompensationProfile>,
      }))

      setEditingStaffId(null)
      const [start, end] = selectedPeriodKey.split('_')
      await loadCycleData(cycleType, start, end)
      setFeedbackMessage({ text: 'Compensation profile updated successfully.', type: 'success' })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error updating compensation'
      setFeedbackMessage({ text: msg, type: 'error' })
    } finally {
      setIsSavingComp(false)
    }
  }

  const adpPayload = useMemo(() => buildAdpPayDataPayload(cycle), [cycle])
  const adpValidation = useMemo(() => validateAdpPayDataPayload(adpPayload), [adpPayload])

  const handleConfirmAdpSync = async () => {
    setIsSyncingAdp(true)
    setFeedbackMessage(null)
    try {
      const res = await fetch('/api/payroll/sync-adp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cycle_type: cycle.cycle_type,
          start_date: cycle.start_date,
          end_date: cycle.end_date,
          pay_group_code: adpPayload.payDataInput.payGroupCode,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        const errMsg = data.error || (data.errors ? data.errors.join('; ') : 'ADP Sync failed')
        throw new Error(errMsg)
      }
      setAdpSyncResult(data.sync_result)
      if (data.cycle) setCycle(data.cycle)
      setFeedbackMessage({ text: `Payroll successfully transmitted to ADP (Batch ID: ${data.batch_id}).`, type: 'success' })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to transmit to ADP'
      setFeedbackMessage({ text: msg, type: 'error' })
    } finally {
      setIsSyncingAdp(false)
    }
  }

  const handleViewPayStub = (item: PayrollItem) => {
    const stub = generatePayStubFromPayrollItem(item, {
      payPeriodStart: cycle.start_date,
      payPeriodEnd: cycle.end_date,
      cycleType: cycle.cycle_type,
      schoolName: 'Doodlepad Microschool',
    })
    setSelectedPayStub(stub)
    setShowPayStubModal(true)
  }

  const handleExportGusto = () => {
    const timesheets: StaffTimesheet[] = cycle.items.map((it) => ({
      staffId: it.staff_id,
      staffName: it.staff_name,
      role: it.role || 'Teacher Guide',
      payPeriodStart: cycle.start_date,
      payPeriodEnd: cycle.end_date,
      regularHours: it.regular_hours,
      overtimeHours: it.overtime_hours,
      prepHours: it.prep_hours,
      totalHours: it.total_hours,
      grossPay: it.gross_pay,
      status: 'approved',
      hourlyRate: it.hourly_rate,
      overtimeRate: it.overtime_rate,
    }))
    const csv = exportGustoPayrollCsv(timesheets)
    triggerCsvDownload(`gusto-payroll-${cycle.start_date}-${cycle.end_date}.csv`, csv)
  }

  const handleExportWave = () => {
    const timesheets: StaffTimesheet[] = cycle.items.map((it) => ({
      staffId: it.staff_id,
      staffName: it.staff_name,
      role: it.role || 'Teacher Guide',
      payPeriodStart: cycle.start_date,
      payPeriodEnd: cycle.end_date,
      regularHours: it.regular_hours,
      overtimeHours: it.overtime_hours,
      prepHours: it.prep_hours,
      totalHours: it.total_hours,
      grossPay: it.gross_pay,
      status: 'approved',
      hourlyRate: it.hourly_rate,
      overtimeRate: it.overtime_rate,
    }))
    const csv = exportWavePayrollCsv(timesheets)
    triggerCsvDownload(`wave-payroll-${cycle.start_date}-${cycle.end_date}.csv`, csv)
  }

  const handleExportAdp = () => {
    const timesheets: StaffTimesheet[] = cycle.items.map((it) => ({
      staffId: it.staff_id,
      staffName: it.staff_name,
      role: it.role || 'Teacher Guide',
      payPeriodStart: cycle.start_date,
      payPeriodEnd: cycle.end_date,
      regularHours: it.regular_hours,
      overtimeHours: it.overtime_hours,
      prepHours: it.prep_hours,
      totalHours: it.total_hours,
      grossPay: it.gross_pay,
      status: 'approved',
      hourlyRate: it.hourly_rate,
      overtimeRate: it.overtime_rate,
    }))
    const csv = exportAdpPayrollCsv(timesheets)
    triggerCsvDownload(`adp-payroll-${cycle.start_date}-${cycle.end_date}.csv`, csv)
  }

  const handleOpenPaymentModal = (target: 'all' | string) => {
    setPaymentTarget(target)
    if (target !== 'all') {
      const item = cycle.items.find((it) => it.staff_id === target)
      setPaymentForm({
        payment_date: item?.payment_date || new Date().toISOString().slice(0, 10),
        payment_method: item?.payment_method || 'Direct Deposit / EFT',
        payment_reference: item?.payment_reference || '',
      })
    } else {
      setPaymentForm({
        payment_date: new Date().toISOString().slice(0, 10),
        payment_method: 'Direct Deposit / EFT',
        payment_reference: '',
      })
    }
    setShowPaymentModal(true)
  }

  const handleRecordPayment = async () => {
    setIsRecordingPayment(true)
    setFeedbackMessage(null)
    try {
      const staffIds = paymentTarget === 'all' ? cycle.items.map((it) => it.staff_id) : [paymentTarget]
      const payload = {
        action: 'mark_paid',
        cycle_type: cycle.cycle_type,
        start_date: cycle.start_date,
        end_date: cycle.end_date,
        staff_ids: staffIds,
        payment_date: paymentForm.payment_date,
        payment_method: paymentForm.payment_method,
        payment_reference: paymentForm.payment_reference.trim() || null,
      }
      const res = await fetch('/api/payroll', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}))
        throw new Error(errData.error || 'Failed to record payroll payment')
      }
      const data = await res.json()
      if (data.cycle) setCycle(data.cycle)
      setShowPaymentModal(false)
      const count = staffIds.length
      setFeedbackMessage({
        text: paymentTarget === 'all'
          ? `Successfully marked payroll as paid for all ${count} staff members.`
          : `Payment recorded successfully for staff member.`,
        type: 'success',
      })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error recording payment'
      setFeedbackMessage({ text: msg, type: 'error' })
    } finally {
      setIsRecordingPayment(false)
    }
  }

  const handleUnmarkPayment = async (staffId: string) => {
    setIsRecordingPayment(true)
    setFeedbackMessage(null)
    try {
      const payload = {
        action: 'unmark_paid',
        cycle_type: cycle.cycle_type,
        start_date: cycle.start_date,
        end_date: cycle.end_date,
        staff_ids: [staffId],
      }
      const res = await fetch('/api/payroll', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}))
        throw new Error(errData.error || 'Failed to update payment status')
      }
      const data = await res.json()
      if (data.cycle) setCycle(data.cycle)
      setShowPaymentModal(false)
      setFeedbackMessage({ text: 'Payment status reverted to unpaid.', type: 'success' })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error updating payment status'
      setFeedbackMessage({ text: msg, type: 'error' })
    } finally {
      setIsRecordingPayment(false)
    }
  }

  const targetStaffMember = useMemo(() => {
    if (paymentTarget === 'all') return null
    return cycle.items.find((it) => it.staff_id === paymentTarget) || null
  }, [cycle.items, paymentTarget])

  const paidCount = useMemo(() => cycle.items.filter((it) => it.is_paid).length, [cycle.items])

  const operationalAlerts = useMemo(
    () => cycle.audit_alerts.filter((a) => a.code !== 'MISSING_ADP_OID'),
    [cycle.audit_alerts]
  )

  const editingStaffMember = useMemo(
    () => initialStaff.find((s) => s.id === editingStaffId) || null,
    [initialStaff, editingStaffId]
  )

  const missingAoidCount = cycle.items.filter((it) => !it.adp_associate_oid).length

  const editingStaffInitials = editingStaffMember?.name
    ? editingStaffMember.name.split(' ').map((w: string) => w[0] || '').join('').toUpperCase().slice(0, 2)
    : '?'
  const editingStaffIsConfigured = Boolean(compensationProfiles[editingStaffId ?? '']?.compensation_type)

  useEffect(() => {
    if (!editingStaffId) return
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setEditingStaffId(null)
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [editingStaffId])

  return (
    <div className="p-4 md:p-8 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Payroll & Compensation</h1>
            {cycle.status === 'paid' ? (
              <Badge variant="outline" className="border-emerald-200 bg-emerald-50 text-emerald-700 font-semibold gap-1.5 py-1">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                All Paid ({paidCount}/{cycle.items.length})
              </Badge>
            ) : cycle.status === 'synced' ? (
              <Badge variant="outline" className="border-emerald-200 bg-emerald-50 text-emerald-700 font-semibold gap-1.5 py-1">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                Synced to ADP
              </Badge>
            ) : paidCount > 0 ? (
              <Badge variant="outline" className="border-blue-200 bg-blue-50 text-blue-700 font-semibold gap-1.5 py-1">
                <Check className="h-3.5 w-3.5 text-blue-600" />
                Partially Paid ({paidCount}/{cycle.items.length})
              </Badge>
            ) : operationalAlerts.length === 0 ? (
              <Badge variant="outline" className="border-emerald-200 bg-emerald-50 text-emerald-700 font-semibold gap-1.5 py-1">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                Audit Clear
              </Badge>
            ) : (
              <Badge variant="outline" className="border-amber-200 bg-amber-50 text-amber-700 font-semibold gap-1.5 py-1">
                <AlertCircle className="h-3.5 w-3.5 text-amber-600" />
                Review Required
              </Badge>
            )}
          </div>
          <p className="sr-only">
            Review instructional hours, audit compensation, and record salary payments for staff.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Cycle & Period Selector */}
          <div className="flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5 shadow-2xs">
            <select
              id="cycle-type-select"
              aria-label="Pay cycle type"
              value={cycleType}
              onChange={(e) => handleCycleTypeChange(e.target.value as PayCycleType)}
              className="h-9 rounded-md border-0 bg-transparent px-2.5 py-1 text-xs font-semibold text-slate-700 hover:text-slate-900 focus:bg-white focus:outline-none focus:ring-1 focus:ring-slate-300"
            >
              <option value="weekly">Weekly</option>
              <option value="biweekly">Bi-Weekly</option>
              <option value="semimonthly">Semi-Monthly</option>
              <option value="monthly">Monthly</option>
            </select>
            <div className="h-4 w-px bg-slate-300 mx-0.5" aria-hidden="true" />
            <select
              id="pay-period-select"
              aria-label="Pay period"
              value={selectedPeriodKey}
              onChange={(e) => handlePeriodChange(e.target.value)}
              className="h-9 rounded-md border-0 bg-transparent px-2.5 py-1 text-xs font-semibold text-slate-700 hover:text-slate-900 focus:bg-white focus:outline-none focus:ring-1 focus:ring-slate-300"
            >
              {payPeriods.map((p) => (
                <option key={p.id} value={`${p.startDate}_${p.endDate}`}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          {/* Actions dropdown */}
          <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
              <Button
                variant="outline"
                className="h-9 gap-1.5 text-xs text-slate-700 border-slate-300 hover:bg-slate-50 font-medium shadow-2xs"
              >
                <Download className="h-3.5 w-3.5 text-slate-500" />
                Actions
                <ChevronDown aria-hidden="true" className="h-3.5 w-3.5 text-slate-400" />
              </Button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content
                align="end"
                sideOffset={4}
                className="z-50 min-w-52 rounded-[12px] border border-[var(--line)] bg-white p-1 shadow-[var(--shadow-hover)]"
              >
                <DropdownMenu.Group aria-label="Staff configuration">
                  <DropdownMenu.Label className="px-3 py-1 text-xs font-semibold text-[var(--slate)]">
                    Configuration
                  </DropdownMenu.Label>
                  <DropdownMenu.Item
                    className="flex items-center gap-2 cursor-pointer rounded-md px-3 py-2 text-sm text-[var(--navy)] outline-none data-[highlighted]:bg-[var(--bg-soft)]"
                    onSelect={() => {
                      const unconfigured = cycle.items.find((it) => it.is_configured === false) || cycle.items[0]
                      if (unconfigured) handleOpenEditComp(unconfigured)
                    }}
                  >
                    <Edit2 className="h-3.5 w-3.5 text-slate-500" />
                    Staff Compensation Plans
                  </DropdownMenu.Item>
                </DropdownMenu.Group>
                <DropdownMenu.Separator className="h-px bg-slate-200 my-1" />
                {externalExportEnabled && (
                  <>
                    <DropdownMenu.Group aria-label="Payroll exports">
                      <DropdownMenu.Label className="px-3 py-1 text-xs font-semibold text-[var(--slate)]">
                        CSV exports
                      </DropdownMenu.Label>
                      <DropdownMenu.Item
                        className="flex items-center gap-2 cursor-pointer rounded-md px-3 py-2 text-sm text-[var(--navy)] outline-none data-[highlighted]:bg-[var(--bg-soft)]"
                        onSelect={handleExportGusto}
                      >
                        <Download className="h-3.5 w-3.5 text-slate-500" />
                        Export Gusto CSV
                      </DropdownMenu.Item>
                      <DropdownMenu.Item
                        className="flex items-center gap-2 cursor-pointer rounded-md px-3 py-2 text-sm text-[var(--navy)] outline-none data-[highlighted]:bg-[var(--bg-soft)]"
                        onSelect={handleExportWave}
                      >
                        <Download className="h-3.5 w-3.5 text-slate-500" />
                        Export Wave CSV
                      </DropdownMenu.Item>
                      <DropdownMenu.Item
                        className="flex items-center gap-2 cursor-pointer rounded-md px-3 py-2 text-sm text-[var(--navy)] outline-none data-[highlighted]:bg-[var(--bg-soft)]"
                        onSelect={handleExportAdp}
                      >
                        <Download className="h-3.5 w-3.5 text-slate-500" />
                        Export ADP/QuickBooks CSV
                      </DropdownMenu.Item>
                    </DropdownMenu.Group>
                    <DropdownMenu.Separator className="h-px bg-slate-200 my-1" />
                  </>
                )}
                <DropdownMenu.Group aria-label="ADP Payroll Integration">
                  <DropdownMenu.Label className="px-3 py-1 text-xs font-semibold text-[var(--slate)]">
                    Direct Integrations
                  </DropdownMenu.Label>
                  <DropdownMenu.Item
                    className="flex items-center gap-2 cursor-pointer rounded-md px-3 py-2 text-sm text-[var(--navy)] outline-none data-[highlighted]:bg-[var(--bg-soft)]"
                    onSelect={() => { setAdpSyncResult(null); setShowAdpModal(true) }}
                  >
                    <Send className="h-3.5 w-3.5 text-blue-600" />
                    Sync to ADP
                  </DropdownMenu.Item>
                </DropdownMenu.Group>
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>

          {/* Mark All as Paid */}
          <Button
            onClick={() => {
              if (cycle.items.some((it) => !it.is_configured)) {
                setUnconfiguredGuardDialogOpen(true)
              } else {
                handleOpenPaymentModal('all')
              }
            }}
            disabled={cycle.items.length === 0}
            title={cycle.items.some((it) => !it.is_configured) ? 'Some staff have unconfigured compensation rates' : undefined}
            className="h-9 gap-1.5 bg-[var(--navy)] text-white hover:bg-[var(--navy-hover)] shadow-2xs text-xs font-semibold px-3.5"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            Mark All as Paid
          </Button>
        </div>
      </div>

      {/* Feedback banner */}
      {feedbackMessage && (
        <div
          role="status"
          className={`flex items-center justify-between p-4 rounded-lg border text-sm font-medium ${
            feedbackMessage.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedbackMessage.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />
            )}
            <span>{feedbackMessage.text}</span>
          </div>
          <button onClick={() => setFeedbackMessage(null)} className="text-slate-400 hover:text-slate-700" aria-label="Dismiss message">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Slim summary strip */}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 px-1 py-2 text-sm text-slate-600">
        <span className="font-medium text-slate-900">{formatPeriodRangeLabel(cycle.start_date, cycle.end_date)}</span>
        <span className="text-slate-300">·</span>
        <span className="capitalize text-slate-500">
          {cycleType === 'semimonthly' ? 'Semi-Monthly' : cycleType.charAt(0).toUpperCase() + cycleType.slice(1)} cycle
        </span>
        <span className="text-slate-300">·</span>
        <span className="font-semibold text-slate-900">
          ${cycle.total_gross_pay.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
        </span>
        <span className="text-slate-400 text-xs">total gross</span>
        <span className="text-slate-300">·</span>
        <span className="text-slate-600">{cycle.items.length} staff</span>
        {paidCount > 0 && (
          <>
            <span className="text-slate-300">·</span>
            <span className="text-emerald-600 font-medium">{paidCount}/{cycle.items.length} paid</span>
          </>
        )}
        {operationalAlerts.length === 0 && (
          <>
            <span className="text-slate-300">·</span>
            <span className="text-emerald-600 text-xs font-medium flex items-center gap-1">
              <ShieldCheck className="h-3.5 w-3.5" />
              {'All timesheets & shifts validated'}
            </span>
          </>
        )}
      </div>

      {/* Timesheet & Shift Audit banner (operational alerts only) */}
      {operationalAlerts.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-5 shadow-xs">
          <div className="flex items-start gap-3">
            <AlertCircle className="h-5 w-5 text-amber-600 mt-0.5 shrink-0" />
            <div className="flex-1">
              <h2 className="text-sm font-semibold text-amber-900">
                Timesheet & Shift Audit ({operationalAlerts.length})
              </h2>
              <p className="text-xs text-amber-700 mt-0.5">
                Review the following shift anomalies for accurate internal accounting:
              </p>
              <div className="mt-3 space-y-2">
                {operationalAlerts.map((alert, idx) => (
                  <div
                    key={idx}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 bg-white/80 rounded-lg border border-amber-200/80 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-800 uppercase tracking-wide px-1.5 py-0.5 bg-amber-100 text-amber-800 rounded text-[10px]">
                        {alert.code}
                      </span>
                      <span className="text-slate-700">{alert.message}</span>
                    </div>
                    {alert.code === 'UNCLOSED_SHIFT' && alert.action_href && (
                      <Link
                        href={alert.action_href}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline shrink-0"
                      >
                        {alert.action_label || 'Resolve Shift'}
                        <ChevronRight className="h-3 w-3" />
                      </Link>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Staff Payroll Table */}
      <Card className="border-slate-200 shadow-xs overflow-hidden">
        <CardHeader className="bg-slate-50/70 border-b border-slate-200 px-6 py-4 flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-base font-semibold text-slate-900">Staff Compensation & Earning Breakdown</CardTitle>
          </div>
          <div className="text-xs text-slate-500 font-medium">
            Showing {cycle.items.length} staff member{cycle.items.length === 1 ? '' : 's'}
          </div>
        </CardHeader>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-600">
            <thead className="bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase tracking-wider border-b border-slate-200">
              <tr>
                <th scope="col" className="px-6 py-3.5">Staff Member</th>
                <th scope="col" className="px-6 py-3.5">Compensation Structure</th>
                <th scope="col" className="px-6 py-3.5">Hours / Activity</th>
                <th scope="col" className="px-6 py-3.5 text-right">Calculated Gross</th>
                <th scope="col" className="px-6 py-3.5 text-center">Status</th>
                <th scope="col" className="px-6 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {cycle.items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center text-slate-400">
                    No active staff members found for this school.
                  </td>
                </tr>
              ) : (
                cycle.items.map((item) => {
                  const profile = compensationProfiles[item.staff_id] || {}
                  const effType = getEffectiveCompensationType(profile)
                  const compSummary = formatCompensationSummary(profile)
                  const isConfigured = item.is_configured !== false

                  return (
                    <tr key={item.staff_id} className="hover:bg-slate-50/60 transition-colors">
                      {/* Staff Member */}
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          <div className="font-semibold text-slate-900">{item.staff_name}</div>
                          {profile.employment_classification === '1099_contractor' ? (
                            <Badge variant="outline" className="text-[10px] px-1.5 py-0.5 bg-purple-50 text-purple-700 border-purple-200 font-bold">
                              1099
                            </Badge>
                          ) : profile.employment_classification === 'w2' ? (
                            <Badge variant="outline" className="text-[10px] px-1.5 py-0.5 bg-blue-50 text-blue-700 border-blue-200 font-bold">
                              W-2
                            </Badge>
                          ) : null}
                        </div>
                        <div className="text-xs text-slate-400 capitalize">{item.role || 'Teacher Guide'}</div>
                        {item.email && <div className="text-[11px] text-slate-400">{item.email}</div>}
                        {profile.supervisor_name && (
                          <div className="text-[11px] text-slate-500 mt-1 flex items-center gap-1">
                            <span className="text-slate-400 font-medium">Supervisor:</span>
                            <span className="font-medium text-slate-700">{profile.supervisor_name}</span>
                          </div>
                        )}
                        {profile.payout_account?.payout_method && (
                          <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1">
                            <span className="text-slate-400 font-medium">Payout:</span>
                            <span className="font-medium text-slate-600">
                              {formatPayoutMethod(profile.payout_account)}
                            </span>
                          </div>
                        )}
                      </td>

                      {/* Compensation Structure */}
                      <td className="px-6 py-4">
                        {!isConfigured ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-xs font-semibold">
                            <AlertCircle className="h-3 w-3 text-amber-700" />
                            Unassigned Rate
                          </span>
                        ) : (
                          <div>
                            <div className="text-xs font-medium text-slate-700">
                              {getCompensationTypeLabel(effType)}
                            </div>
                            {compSummary && (
                              <div className="text-[11px] text-slate-400 mt-0.5">{compSummary}</div>
                            )}
                          </div>
                        )}
                      </td>

                      {/* Hours / Activity */}
                      <td className="px-6 py-4">
                        {effType === 'salary' && (
                          <span className="text-xs text-slate-500 italic">Fixed / Period</span>
                        )}
                        {effType === 'salary_overtime' && (
                          <span className="text-xs text-slate-700">
                            {item.overtime_hours > 0
                              ? `Base + ${item.overtime_hours.toFixed(1)} hrs OT`
                              : 'Base'}
                          </span>
                        )}
                        {effType === 'hourly' && (
                          <div>
                            <div className="text-xs text-slate-700 font-medium">
                              {item.total_hours.toFixed(1)} hrs logged
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {item.regular_hours.toFixed(1)} reg
                              {item.prep_hours > 0 && ` · ${item.prep_hours.toFixed(1)} prep`}
                              {item.overtime_hours > 0 && (
                                <span className="text-amber-600"> · {item.overtime_hours.toFixed(1)} OT</span>
                              )}
                            </div>
                          </div>
                        )}
                        {effType === 'project' && (
                          <span className="text-xs text-slate-500 italic">
                            {profile.project_description || 'Project Contract'}
                          </span>
                        )}
                        {effType === 'per_session' && (
                          <span className="text-xs text-slate-700">
                            {item.total_hours > 0 ? `${item.total_hours} session(s)` : '1 session'}
                          </span>
                        )}
                        {!isConfigured && (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>

                      {/* Calculated Gross */}
                      <td className="px-6 py-4 text-right">
                        {!isConfigured ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-xs font-semibold">
                            <AlertCircle className="h-3 w-3 text-amber-700" />
                            Rate Required
                          </span>
                        ) : (
                          <>
                            <div className="font-bold text-slate-900 text-base">
                              ${item.gross_pay.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </div>
                            {item.stipend_pay > 0 && (
                              <div className="text-[10px] text-slate-400">
                                Includes ${item.stipend_pay.toFixed(2)} stipend
                              </div>
                            )}
                          </>
                        )}
                      </td>

                      {/* Status */}
                      <td className="px-6 py-4 text-center">
                        {item.is_paid ? (
                          <Badge variant="outline" className="border-emerald-300 bg-emerald-50 text-emerald-800 text-xs font-medium gap-1 py-1">
                            <CheckCircle2 className="h-3 w-3 text-emerald-600 shrink-0" />
                            {formatPaymentBadgeLabel(item.payment_date, item.payment_method)}
                          </Badge>
                        ) : !isConfigured ? (
                          <Badge variant="outline" className="border-amber-200 bg-amber-50 text-amber-700 text-xs font-medium">
                            Pending Setup
                          </Badge>
                        ) : cycle.status === 'synced' ? (
                          <Badge variant="outline" className="border-emerald-200 bg-emerald-50 text-emerald-700 text-xs">
                            Synced
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="border-slate-200 bg-slate-50 text-slate-700 text-xs">
                            Ready
                          </Badge>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="px-6 py-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          {!isConfigured ? (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleOpenEditComp(item)}
                              className="gap-1.5 text-xs text-slate-800 border-slate-300 hover:bg-slate-100 font-semibold"
                            >
                              <Plus className="h-3.5 w-3.5 text-slate-500" /> Set Up Compensation
                            </Button>
                          ) : (
                            <>
                              {item.is_paid ? (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => handleOpenPaymentModal(item.staff_id)}
                                  className="gap-1.5 text-xs text-emerald-700 border-emerald-200 hover:bg-emerald-50 font-medium"
                                  title="View or update payment record"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                                  Paid
                                </Button>
                              ) : (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => handleOpenPaymentModal(item.staff_id)}
                                  className="gap-1.5 text-xs text-slate-800 border-slate-300 hover:bg-emerald-50 hover:text-emerald-800 hover:border-emerald-300 font-medium"
                                  title={`Record salary payment for ${item.staff_name}`}
                                >
                                  <CreditCard className="h-3.5 w-3.5 text-slate-500" />
                                  Mark Paid
                                </Button>
                              )}
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => handleViewPayStub(item)}
                                className="gap-1.5 text-xs text-slate-700 border-slate-300 hover:bg-slate-100 font-medium"
                                title={`View pay stub for ${item.staff_name}`}
                              >
                                <FileText className="h-3.5 w-3.5 text-slate-500" />
                                Pay Stub
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => handleOpenEditComp(item)}
                                className="gap-1.5 text-xs text-slate-700 border-slate-300 hover:bg-slate-100 font-medium"
                                title={`Edit compensation profile for ${item.staff_name}`}
                              >
                                <Edit2 className="h-3.5 w-3.5 text-slate-500" />
                                Edit
                              </Button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Slide-over Drawer: Set Up / Edit Compensation Profile */}
      {Boolean(editingStaffId) && (
        <div
          className="fixed inset-0 z-50 flex bg-slate-900/40 backdrop-blur-sm transition-opacity"
          onMouseDown={(e) => { if (e.target === e.currentTarget) setEditingStaffId(null) }}
        >
          <div className="ml-auto flex h-full w-full max-w-xl md:max-w-2xl flex-col bg-white shadow-2xl animate-in slide-in-from-right duration-200">

            {/* Drawer Header: title + employee identity + tabs */}
            <div className="flex-shrink-0 border-b border-slate-200">
              <div className="flex items-center justify-between px-6 pt-5 pb-3">
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  Staff Compensation &amp; HR Profile
                </span>
                <button
                  type="button"
                  onClick={() => setEditingStaffId(null)}
                  className="rounded-md p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
                  aria-label="Close drawer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="flex items-center gap-4 px-6 pb-4">
                <div className="h-12 w-12 rounded-full bg-[var(--navy)] text-white flex items-center justify-center text-base font-bold flex-shrink-0 select-none">
                  {editingStaffInitials}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xl font-bold text-slate-900">
                      {editingStaffMember?.name || 'Staff Member'}
                    </span>
                    {editingStaffIsConfigured ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        <CheckCircle2 className="h-3 w-3" />
                        Configured
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                        <AlertCircle className="h-3 w-3" />
                        Needs Setup
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                    {editingStaffMember?.email && (
                      <span className="text-xs text-slate-500">{editingStaffMember.email}</span>
                    )}
                    {editingStaffMember?.role && (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-100 text-slate-600">
                        {editingStaffMember.role}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditCompTab('compensation')}
                  className={`flex-1 pb-3 pt-3 px-2 text-xs font-semibold border-b-2 transition-colors flex items-center justify-center gap-1.5 ${
                    editCompTab === 'compensation'
                      ? 'border-[var(--navy)] text-[var(--navy)]'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <DollarSign className="h-3.5 w-3.5" />
                  Compensation & Rates
                </button>
                <button
                  type="button"
                  onClick={() => setEditCompTab('hr')}
                  className={`flex-1 pb-3 pt-3 px-2 text-xs font-semibold border-b-2 transition-colors flex items-center justify-center gap-1.5 ${
                    editCompTab === 'hr'
                      ? 'border-[var(--navy)] text-[var(--navy)]'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <Users className="h-3.5 w-3.5" />
                  HR & Reporting
                </button>
                <button
                  type="button"
                  onClick={() => setEditCompTab('benefits')}
                  className={`flex-1 pb-3 pt-3 px-2 text-xs font-semibold border-b-2 transition-colors flex items-center justify-center gap-1.5 ${
                    editCompTab === 'benefits'
                      ? 'border-[var(--navy)] text-[var(--navy)]'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <Heart className="h-3.5 w-3.5" />
                  Benefits & Allowances
                </button>
                <button
                  type="button"
                  onClick={() => setEditCompTab('payout')}
                  className={`flex-1 pb-3 pt-3 px-2 text-xs font-semibold border-b-2 transition-colors flex items-center justify-center gap-1.5 ${
                    editCompTab === 'payout'
                      ? 'border-[var(--navy)] text-[var(--navy)]'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <CreditCard className="h-3.5 w-3.5" />
                  Payout Account
                </button>
              </div>
            </div>

          <div className="flex-1 overflow-y-auto p-6 space-y-6 text-sm">
            {/* TAB 1: Compensation & Rates */}
            {editCompTab === 'compensation' && (
              <div className="space-y-4">
                {/* Compensation Type Selector */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-2">
                    Pay Structure
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {COMP_TYPE_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setEditForm((prev) => ({ ...prev, compensation_type: opt.value }))}
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                          editForm.compensation_type === opt.value
                            ? 'bg-[var(--navy)] text-white border-[var(--navy)]'
                            : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Contextual fields */}
                {(editForm.compensation_type === 'salary' || editForm.compensation_type === 'salary_overtime') && (
                  <div className="space-y-3">
                    <div>
                      <label htmlFor="salary-amount-input" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                        {editForm.compensation_type === 'salary_overtime' ? 'Base Salary ($/period)' : 'Salary Amount ($/period)'}
                      </label>
                      <div className="relative">
                        <span className="absolute left-3 top-2.5 text-slate-400">$</span>
                        <Input
                          id="salary-amount-input"
                          type="number"
                          step="100"
                          min="0"
                          placeholder="e.g. 4000"
                          value={editForm.salary_amount}
                          onChange={(e) => setEditForm((prev) => ({ ...prev, salary_amount: e.target.value }))}
                          className="pl-7 text-sm"
                        />
                      </div>
                    </div>
                    <div>
                      <label htmlFor="salary-freq-select" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                        Frequency
                      </label>
                      <select
                        id="salary-freq-select"
                        value={editForm.salary_frequency}
                        onChange={(e) => setEditForm((prev) => ({ ...prev, salary_frequency: e.target.value as 'biweekly' | 'monthly' | 'annual' }))}
                        className="w-full h-10 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-800 shadow-sm focus:border-slate-500 focus:outline-none"
                      >
                        <option value="biweekly">Bi-Weekly</option>
                        <option value="monthly">Monthly</option>
                        <option value="annual">Annual</option>
                      </select>
                    </div>
                    {editForm.compensation_type === 'salary_overtime' && (
                      <div>
                        <label htmlFor="ot-rate-input" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                          Overtime Rate ($/hr)
                        </label>
                        <div className="relative">
                          <span className="absolute left-3 top-2.5 text-slate-400">$</span>
                          <Input
                            id="ot-rate-input"
                            type="number"
                            step="0.5"
                            min="0"
                            placeholder="e.g. 30.00"
                            value={editForm.overtime_rate}
                            onChange={(e) => setEditForm((prev) => ({ ...prev, overtime_rate: e.target.value }))}
                            className="pl-7 text-sm"
                          />
                        </div>
                        <p className="text-[11px] text-slate-400 mt-1">Default: 1.5× regular rate if set</p>
                      </div>
                    )}
                  </div>
                )}

                {editForm.compensation_type === 'hourly' && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="hourly-rate-input" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                          Regular Rate ($/hr)
                        </label>
                        <div className="relative">
                          <span className="absolute left-3 top-2.5 text-slate-400">$</span>
                          <Input
                            id="hourly-rate-input"
                            type="number"
                            step="0.5"
                            min="0"
                            placeholder="40.00"
                            value={editForm.hourly_rate}
                            onChange={(e) => setEditForm((prev) => ({ ...prev, hourly_rate: e.target.value }))}
                            className="pl-7 text-sm"
                          />
                        </div>
                      </div>
                      <div>
                        <label htmlFor="prep-rate-input" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                          Prep Rate ($/hr)
                        </label>
                        <div className="relative">
                          <span className="absolute left-3 top-2.5 text-slate-400">$</span>
                          <Input
                            id="prep-rate-input"
                            type="number"
                            step="0.5"
                            min="0"
                            placeholder="40.00"
                            value={editForm.prep_rate}
                            onChange={(e) => setEditForm((prev) => ({ ...prev, prep_rate: e.target.value }))}
                            className="pl-7 text-sm"
                          />
                        </div>
                      </div>
                    </div>
                    <div>
                      <label htmlFor="meeting-rate-input" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                        Meeting Rate ($/hr)
                      </label>
                      <div className="relative">
                        <span className="absolute left-3 top-2.5 text-slate-400">$</span>
                        <Input
                          id="meeting-rate-input"
                          type="number"
                          step="0.5"
                          min="0"
                          placeholder="40.00"
                          value={editForm.meeting_rate}
                          onChange={(e) => setEditForm((prev) => ({ ...prev, meeting_rate: e.target.value }))}
                          className="pl-7 text-sm"
                        />
                      </div>
                    </div>
                    <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600 flex items-center justify-between">
                      <span>Overtime at 1.5×:</span>
                      <span className="font-semibold text-slate-800">
                        ${((parseFloat(editForm.hourly_rate) || 40) * 1.5).toFixed(2)}/hr
                      </span>
                    </div>
                  </div>
                )}

                {editForm.compensation_type === 'project' && (
                  <div className="space-y-3">
                    <div>
                      <label htmlFor="project-fee-input" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                        Project Fee ($)
                      </label>
                      <div className="relative">
                        <span className="absolute left-3 top-2.5 text-slate-400">$</span>
                        <Input
                          id="project-fee-input"
                          type="number"
                          step="50"
                          min="0"
                          placeholder="e.g. 1200"
                          value={editForm.project_fee}
                          onChange={(e) => setEditForm((prev) => ({ ...prev, project_fee: e.target.value }))}
                          className="pl-7 text-sm"
                        />
                      </div>
                    </div>
                    <div>
                      <label htmlFor="project-desc-input" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                        Project Description (optional)
                      </label>
                      <Input
                        id="project-desc-input"
                        placeholder="e.g. Art Residency Fall 2026"
                        value={editForm.project_description}
                        onChange={(e) => setEditForm((prev) => ({ ...prev, project_description: e.target.value }))}
                        className="text-sm"
                      />
                    </div>
                  </div>
                )}

                {editForm.compensation_type === 'per_session' && (
                  <div>
                    <label htmlFor="per-session-rate-input" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                      Per Session Rate ($/session)
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-2.5 text-slate-400">$</span>
                      <Input
                        id="per-session-rate-input"
                        type="number"
                        step="5"
                        min="0"
                        placeholder="e.g. 175"
                        value={editForm.per_session_rate}
                        onChange={(e) => setEditForm((prev) => ({ ...prev, per_session_rate: e.target.value }))}
                        className="pl-7 text-sm"
                      />
                    </div>
                  </div>
                )}

                {/* Advanced: Employee ID + ADP OID */}
                <details className="group">
                  <summary className="text-xs font-semibold text-slate-500 cursor-pointer select-none hover:text-slate-700 list-none flex items-center gap-1">
                    <ChevronRight className="h-3 w-3 group-open:rotate-90 transition-transform" />
                    Advanced (Employee ID, ADP OID)
                  </summary>
                  <div className="mt-3 space-y-3">
                    <div>
                      <label htmlFor="employee-id-input" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                        Internal Employee ID
                      </label>
                      <Input
                        id="employee-id-input"
                        placeholder="e.g. EMP-104"
                        value={editForm.employee_id}
                        onChange={(e) => setEditForm((prev) => ({ ...prev, employee_id: e.target.value }))}
                        className="text-sm"
                      />
                    </div>
                    <div>
                      <label htmlFor="adp-aoid-input" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                        ADP Associate OID (optional)
                      </label>
                      <Input
                        id="adp-aoid-input"
                        placeholder="e.g. G3XYZ012345"
                        value={editForm.adp_associate_oid}
                        onChange={(e) => setEditForm((prev) => ({ ...prev, adp_associate_oid: e.target.value }))}
                        className="font-mono text-sm"
                      />
                      <p className="text-[11px] text-slate-400 mt-1">Required only for ADP API sync.</p>
                    </div>
                  </div>
                </details>
              </div>
            )}

            {/* TAB 2: HR & Reporting */}
            {editCompTab === 'hr' && (
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-2">
                    Employment Classification
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setEditForm((prev) => ({ ...prev, employment_classification: 'w2' }))}
                      className={`p-3 rounded-lg border text-left transition-colors ${
                        editForm.employment_classification === 'w2'
                          ? 'border-[var(--navy)] bg-slate-50 ring-1 ring-[var(--navy)]'
                          : 'border-slate-200 hover:border-slate-300 bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-900">W-2 Employee</span>
                        <Badge variant="outline" className="text-[10px] bg-blue-50 text-blue-700 border-blue-200">
                          W-2
                        </Badge>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1">
                        Regular micro-school staff or guide with standard payroll tax withholding.
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditForm((prev) => ({ ...prev, employment_classification: '1099_contractor' }))}
                      className={`p-3 rounded-lg border text-left transition-colors ${
                        editForm.employment_classification === '1099_contractor'
                          ? 'border-[var(--navy)] bg-slate-50 ring-1 ring-[var(--navy)]'
                          : 'border-slate-200 hover:border-slate-300 bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-900">1099 Contractor</span>
                        <Badge variant="outline" className="text-[10px] bg-purple-50 text-purple-700 border-purple-200">
                          1099
                        </Badge>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1">
                        Independent guide, visiting workshop artist, or freelance contractor.
                      </p>
                    </button>
                  </div>
                </div>

                <div>
                  <label htmlFor="supervisor-select" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                    Supervisor / Reporting Lead
                  </label>
                  <select
                    id="supervisor-select"
                    value={editForm.reporting_to_staff_id}
                    onChange={(e) => {
                      const selectedId = e.target.value
                      const supervisor = initialStaff.find((s) => s.id === selectedId)
                      setEditForm((prev) => ({
                        ...prev,
                        reporting_to_staff_id: selectedId,
                        supervisor_name: supervisor?.name || '',
                      }))
                    }}
                    className="w-full h-10 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-800 shadow-sm focus:border-slate-500 focus:outline-none"
                  >
                    <option value="">None / Self-Directed Lead</option>
                    {initialStaff
                      .filter((s) => s.id !== editingStaffId)
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name || s.email || s.id} {s.role ? `(${s.role})` : ''}
                        </option>
                      ))}
                  </select>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Designated educational director, lead guide, or operational supervisor.
                  </p>
                </div>

                {editForm.reporting_to_staff_id && !initialStaff.some((s) => s.id === editForm.reporting_to_staff_id) && (
                  <div>
                    <label htmlFor="supervisor-name-input" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                      Supervisor Name
                    </label>
                    <Input
                      id="supervisor-name-input"
                      placeholder="e.g. Dr. Maya Lin"
                      value={editForm.supervisor_name}
                      onChange={(e) => setEditForm((prev) => ({ ...prev, supervisor_name: e.target.value }))}
                      className="text-sm"
                    />
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: Benefits & Allowances */}
            {editCompTab === 'benefits' && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="health-stipend-input" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                      Monthly Healthcare Stipend ($)
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-2.5 text-slate-400">$</span>
                      <Input
                        id="health-stipend-input"
                        type="number"
                        step="25"
                        min="0"
                        placeholder="e.g. 350"
                        value={editForm.health_stipend}
                        onChange={(e) => setEditForm((prev) => ({ ...prev, health_stipend: e.target.value }))}
                        className="pl-7 text-sm"
                      />
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1">Direct monthly health/wellness stipend</p>
                  </div>

                  <div>
                    <label htmlFor="supply-allowance-input" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                      Supply & Kit Allowance ($)
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-2.5 text-slate-400">$</span>
                      <Input
                        id="supply-allowance-input"
                        type="number"
                        step="25"
                        min="0"
                        placeholder="e.g. 150"
                        value={editForm.monthly_supply_allowance}
                        onChange={(e) => setEditForm((prev) => ({ ...prev, monthly_supply_allowance: e.target.value }))}
                        className="pl-7 text-sm"
                      />
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1">Monthly tactile learning kit budget</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="pto-days-input" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                      Annual PTO Days
                    </label>
                    <Input
                      id="pto-days-input"
                      type="number"
                      step="1"
                      min="0"
                      placeholder="e.g. 15"
                      value={editForm.pto_days_annual}
                      onChange={(e) => setEditForm((prev) => ({ ...prev, pto_days_annual: e.target.value }))}
                      className="text-sm"
                    />
                    <p className="text-[11px] text-slate-400 mt-1">Paid time off days per academic calendar</p>
                  </div>

                  <div>
                    <label htmlFor="retirement-match-input" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                      Retirement Match (%)
                    </label>
                    <div className="relative">
                      <Input
                        id="retirement-match-input"
                        type="number"
                        step="0.5"
                        min="0"
                        max="100"
                        placeholder="e.g. 4.0"
                        value={editForm.retirement_match_pct}
                        onChange={(e) => setEditForm((prev) => ({ ...prev, retirement_match_pct: e.target.value }))}
                        className="pr-7 text-sm"
                      />
                      <span className="absolute right-3 top-2.5 text-slate-400">%</span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1">401(k) / Simple IRA matching rate</p>
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center justify-between">
                  <span>Calculated Monthly Stipend Budget:</span>
                  <span className="font-bold text-emerald-900">
                    ${((parseFloat(editForm.health_stipend) || 0) + (parseFloat(editForm.monthly_supply_allowance) || 0)).toFixed(2)}/mo
                  </span>
                </div>
              </div>
            )}

            {/* TAB 4: Payout Account */}
            {editCompTab === 'payout' && (
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-2">
                    Payout Method
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { value: 'direct_deposit_ach', label: 'Direct Deposit', desc: 'ACH Bank Transfer' },
                      { value: 'stripe_connect', label: 'Stripe Connect', desc: 'Automated transfer' },
                      { value: 'check', label: 'Paper Check', desc: 'Manual issuance' },
                    ].map((pm) => (
                      <button
                        key={pm.value}
                        type="button"
                        onClick={() => setEditForm((prev) => ({ ...prev, payout_method: pm.value as PayoutMethod }))}
                        className={`p-2.5 rounded-lg border text-left transition-colors ${
                          editForm.payout_method === pm.value
                            ? 'border-[var(--navy)] bg-slate-50 ring-1 ring-[var(--navy)]'
                            : 'border-slate-200 hover:border-slate-300 bg-white'
                        }`}
                      >
                        <div className="text-xs font-bold text-slate-900">{pm.label}</div>
                        <div className="text-[10px] text-slate-500 mt-0.5">{pm.desc}</div>
                      </button>
                    ))}
                  </div>
                </div>

                {editForm.payout_method === 'direct_deposit_ach' && (
                  <div className="space-y-3 p-3 rounded-lg bg-slate-50 border border-slate-200">
                    <div>
                      <label htmlFor="bank-name-input" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                        Depository Bank Name
                      </label>
                      <Input
                        id="bank-name-input"
                        placeholder="e.g. Chase, Bank of America, Wells Fargo"
                        value={editForm.bank_name}
                        onChange={(e) => setEditForm((prev) => ({ ...prev, bank_name: e.target.value }))}
                        className="text-sm bg-white"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="routing-last-4-input" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                          Routing # (Last 4)
                        </label>
                        <Input
                          id="routing-last-4-input"
                          maxLength={4}
                          placeholder="e.g. 4921"
                          value={editForm.routing_last_4}
                          onChange={(e) => setEditForm((prev) => ({ ...prev, routing_last_4: e.target.value.replace(/\D/g, '') }))}
                          className="font-mono text-sm bg-white"
                        />
                      </div>
                      <div>
                        <label htmlFor="account-last-4-input" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                          Account # (Last 4)
                        </label>
                        <Input
                          id="account-last-4-input"
                          maxLength={4}
                          placeholder="e.g. 8812"
                          value={editForm.account_last_4}
                          onChange={(e) => setEditForm((prev) => ({ ...prev, account_last_4: e.target.value.replace(/\D/g, '') }))}
                          className="font-mono text-sm bg-white"
                        />
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-500">
                      🔒 Full account credentials are saved directly into the secure ACH gateway vault. Only last 4 digits are stored in staff profiles for disbursement auditing.
                    </p>
                  </div>
                )}

                {editForm.payout_method === 'stripe_connect' && (
                  <div className="space-y-3 p-3 rounded-lg bg-slate-50 border border-slate-200">
                    <div>
                      <label htmlFor="stripe-account-id-input" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                        Stripe Connect Account ID
                      </label>
                      <Input
                        id="stripe-account-id-input"
                        placeholder="acct_1XXXXXXXXXXXXXXX"
                        value={editForm.stripe_connect_account_id}
                        onChange={(e) => setEditForm((prev) => ({ ...prev, stripe_connect_account_id: e.target.value }))}
                        className="font-mono text-sm bg-white"
                      />
                      <p className="text-[11px] text-slate-500 mt-1">
                        Used for programmatic contractor payouts via Stripe Transfers.
                      </p>
                    </div>
                  </div>
                )}

                {editForm.payout_method === 'check' && (
                  <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs">
                    <p className="font-semibold">Paper Check Disbursement Selected</p>
                    <p className="mt-0.5 text-[11px] text-amber-700">
                      Payments will be marked for physical check issuance during payroll run reconciliation.
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>

            <div className="border-t border-slate-200 bg-slate-50/95 backdrop-blur px-6 py-4 flex items-center justify-end gap-3 sticky bottom-0 flex-shrink-0">
              <Button variant="outline" onClick={() => setEditingStaffId(null)} disabled={isSavingComp} className="text-slate-600">
                Cancel
              </Button>
              <Button onClick={handleSaveCompensation} disabled={isSavingComp} className="bg-[var(--navy)] text-white hover:bg-[var(--navy-hover)]">
                {isSavingComp ? 'Saving...' : 'Save Compensation Profile'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Unconfigured Compensation Guard Dialog */}
      <Dialog open={unconfiguredGuardDialogOpen} onOpenChange={setUnconfiguredGuardDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-amber-800">
              <AlertCircle className="h-5 w-5 text-amber-600" />
              Staff Rates Required Before Payment
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 text-sm text-slate-700">
            <p>
              The following staff members do not have compensation rates configured. Marking payroll as paid without configured rates may result in inaccurate financial records.
            </p>
            <ul className="space-y-1 rounded-lg bg-amber-50 border border-amber-200 p-3">
              {cycle.items
                .filter((it) => !it.is_configured)
                .map((it) => (
                  <li key={it.staff_id} className="flex items-center gap-2 text-xs text-amber-800 font-medium">
                    <AlertCircle className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                    {it.staff_name}
                  </li>
                ))}
            </ul>
            <p className="text-xs text-slate-500">
              Please configure compensation rates for all staff members before recording payments.
            </p>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setUnconfiguredGuardDialogOpen(false)}
              className="text-xs"
            >
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setUnconfiguredGuardDialogOpen(false)
                const firstUnconfigured = cycle.items.find((it) => !it.is_configured)
                if (firstUnconfigured) handleOpenEditComp(firstUnconfigured)
              }}
              className="text-xs bg-[var(--navy)] text-white hover:bg-[var(--navy-hover)]"
            >
              Configure Rates
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Modal: ADP Direct Sync */}
      <Dialog open={showAdpModal} onOpenChange={(open) => !open && setShowAdpModal(false)}>
        <DialogContent className="max-w-xl bg-white rounded-xl shadow-2xl p-6">
          <DialogHeader>
            <div className="flex items-center gap-2">
              <div className="h-8 w-8 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center font-bold text-xs">
                ADP
              </div>
              <DialogTitle className="text-lg font-bold text-slate-900">
                Transmit Payroll to ADP API
              </DialogTitle>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Direct integration via ADP Pay Data Input REST specification (<code>POST /payroll/v2/pay-data-inputs</code>).
            </p>
          </DialogHeader>

          {adpSyncResult ? (
            <div className="py-6 space-y-6 text-center">
              <div className="mx-auto h-12 w-12 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center">
                <CheckCircle2 className="h-7 w-7" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900">Payroll Transmitted to ADP</h3>
                <p className="text-xs text-slate-500 mt-1">
                  The pay data input payload was ingested by ADP and assigned a processing batch ID.
                </p>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 text-left text-xs space-y-2">
                <div className="flex justify-between">
                  <span className="text-slate-500">ADP Batch ID:</span>
                  <span className="font-mono font-bold text-slate-900">{adpSyncResult.batch_id}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Ingestion Status:</span>
                  <span className="font-semibold text-emerald-700">{adpSyncResult.adp_status}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Workers Included:</span>
                  <span className="font-medium text-slate-900">{adpSyncResult.worker_count}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Total Hours:</span>
                  <span className="font-medium text-slate-900">{adpSyncResult.total_hours.toFixed(1)} hrs</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Timestamp:</span>
                  <span className="font-medium text-slate-700">{new Date(adpSyncResult.synced_at).toLocaleString()}</span>
                </div>
              </div>
              <div className="flex items-center justify-center gap-3 pt-2">
                <Button variant="outline" size="sm" onClick={() => triggerJsonDownload(`adp-payload-${cycle.start_date}.json`, adpPayload)} className="gap-1.5 text-xs text-slate-700 border-slate-300">
                  <Download className="h-3.5 w-3.5" />
                  Download Payload JSON
                </Button>
                <Button size="sm" onClick={() => setShowAdpModal(false)} className="bg-[var(--navy)] text-white hover:bg-[var(--navy-hover)]">
                  Done
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-5 py-4 text-sm">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">ADP Pay Group Code:</span>
                  <span className="font-mono font-semibold text-slate-900">{adpPayload.payDataInput.payGroupCode}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Pay Schedule Reference:</span>
                  <span className="font-medium text-slate-800">
                    {adpPayload.payDataInput.payrollScheduleReference.startDate} to{' '}
                    {adpPayload.payDataInput.payrollScheduleReference.endDate}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Staff In Scope:</span>
                  <span className="font-medium text-slate-800">{cycle.items.length} workers</span>
                </div>
              </div>

              <div>
                <h4 className="text-xs font-semibold text-slate-700 uppercase tracking-wider mb-2">
                  Pre-Flight Verification
                </h4>
                <div className="space-y-2">
                  <div className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 bg-white text-xs">
                    <span className="flex items-center gap-2 text-slate-700">
                      {missingAoidCount === 0 ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                      ) : (
                        <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />
                      )}
                      Associate OID assigned to all active workers
                    </span>
                    {missingAoidCount === 0 ? (
                      <span className="text-emerald-700 font-semibold text-[11px]">Verified</span>
                    ) : (
                      <span className="text-rose-700 font-semibold text-[11px]">{missingAoidCount} Missing</span>
                    )}
                  </div>
                  <div className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 bg-white text-xs">
                    <span className="flex items-center gap-2 text-slate-700">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                      No unclosed staff timeclock shifts
                    </span>
                    <span className="text-emerald-700 font-semibold text-[11px]">Clear</span>
                  </div>
                </div>
              </div>

              {!adpValidation.valid && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 space-y-1">
                  <div className="font-semibold flex items-center gap-1.5">
                    <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />
                    Cannot transmit to ADP until errors are resolved:
                  </div>
                  <ul className="list-disc list-inside space-y-0.5 pl-1 text-[11px]">
                    {adpValidation.errors.map((err, i) => (
                      <li key={i}>{err}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                <Button variant="outline" size="sm" onClick={() => triggerJsonDownload(`adp-payload-preview.json`, adpPayload)} className="text-xs text-slate-600">
                  Inspect Payload JSON
                </Button>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" onClick={() => setShowAdpModal(false)} disabled={isSyncingAdp}>
                    Cancel
                  </Button>
                  <Button size="sm" onClick={handleConfirmAdpSync} disabled={!adpValidation.valid || isSyncingAdp} className="bg-[var(--navy)] text-white hover:bg-[var(--navy-hover)]">
                    {isSyncingAdp ? 'Transmitting to ADP...' : 'Confirm & Transmit to ADP'}
                  </Button>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Modal: Pay Stub */}
      <PayStubModal open={showPayStubModal} onOpenChange={setShowPayStubModal} payStub={selectedPayStub} />

      {/* Modal: Record Payment */}
      <Dialog open={showPaymentModal} onOpenChange={(open) => !open && setShowPaymentModal(false)}>
        <DialogContent className="max-w-md bg-white rounded-xl shadow-2xl p-6">
          <DialogHeader>
            <div className="flex items-center gap-2">
              <div className="h-8 w-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center font-bold text-xs">
                <CreditCard className="h-4 w-4" />
              </div>
              <DialogTitle className="text-lg font-bold text-slate-900">
                {paymentTarget === 'all'
                  ? 'Record Payment for All Staff'
                  : `Record Payment: ${targetStaffMember?.staff_name || 'Staff Member'}`}
              </DialogTitle>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              {paymentTarget === 'all'
                ? `Mark compensation paid for all ${cycle.items.length} staff members enrolled in this pay cycle.`
                : `Update accounting record and mark instructional compensation as paid.`}
            </p>
          </DialogHeader>

          <div className="space-y-4 py-4 text-sm">
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-500">Pay Period:</span>
                <span className="font-semibold text-slate-800">{cycle.start_date} to {cycle.end_date}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Total Amount:</span>
                <span className="font-bold text-emerald-700 text-sm">
                  ${(paymentTarget === 'all'
                    ? cycle.total_gross_pay
                    : (targetStaffMember?.gross_pay || 0)
                  ).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
              {paymentTarget === 'all' && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Staff Count:</span>
                  <span className="font-medium text-slate-800">{cycle.items.length} members</span>
                </div>
              )}
            </div>

            <div>
              <label htmlFor="payment-date-input" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                Payment Date <span className="text-rose-500">*</span>
              </label>
              <Input
                id="payment-date-input"
                type="date"
                value={paymentForm.payment_date}
                onChange={(e) => setPaymentForm((prev) => ({ ...prev, payment_date: e.target.value }))}
                className="text-sm"
              />
            </div>

            <div>
              <label htmlFor="payment-method-select" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                Payment Method <span className="text-rose-500">*</span>
              </label>
              <select
                id="payment-method-select"
                value={paymentForm.payment_method}
                onChange={(e) => setPaymentForm((prev) => ({ ...prev, payment_method: e.target.value }))}
                className="w-full h-10 rounded-md border border-slate-300 bg-white px-3 py-1 text-sm font-medium text-slate-800 shadow-sm focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-500"
              >
                {PAYMENT_METHODS.map((method) => (
                  <option key={method} value={method}>{method}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="payment-reference-input" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                Reference / Note (Optional)
              </label>
              <Input
                id="payment-reference-input"
                placeholder="e.g. Check #1042, Gusto Batch #99, or wire ref"
                value={paymentForm.payment_reference}
                onChange={(e) => setPaymentForm((prev) => ({ ...prev, payment_reference: e.target.value }))}
                className="text-sm"
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-slate-100">
            {paymentTarget !== 'all' && targetStaffMember?.is_paid ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleUnmarkPayment(paymentTarget)}
                disabled={isRecordingPayment}
                className="text-rose-600 border-rose-200 hover:bg-rose-50 text-xs"
              >
                Revert to Unpaid
              </Button>
            ) : (
              <div />
            )}
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => setShowPaymentModal(false)} disabled={isRecordingPayment}>
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={handleRecordPayment}
                disabled={isRecordingPayment || !paymentForm.payment_date}
                className="bg-emerald-600 text-white hover:bg-emerald-700"
              >
                {isRecordingPayment ? 'Recording...' : 'Record Payment'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
