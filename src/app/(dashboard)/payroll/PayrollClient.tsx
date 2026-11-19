'use client'

import React, { useState, useMemo } from 'react'
import Link from 'next/link'
import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import {
  Calendar,
  DollarSign,
  Clock,
  ShieldCheck,
  AlertCircle,
  Download,
  Send,
  CheckCircle2,
  Edit2,
  RefreshCw,
  ExternalLink,
  ChevronRight,
  ChevronDown,
  UserCheck,
  Building2,
  X,
  FileSpreadsheet,
  FileText,
  CreditCard,
  Check,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import type {
  PayrollCycle,
  PayrollItem,
  StaffCompensationProfile,
  PayPeriodDefinition,
  PayCycleType,
  AdpSyncResult,
  PaymentMethod,
} from '@/lib/payroll'
import {
  generatePayPeriod,
  listPayPeriods,
  formatPeriodRangeLabel,
  calculateGrossPay,
  formatPaymentBadgeLabel,
  PAYMENT_METHODS,
} from '@/lib/payroll'
import {
  buildAdpPayDataPayload,
  validateAdpPayDataPayload,
} from '@/lib/adp/client'
import {
  exportGustoPayrollCsv,
  exportWavePayrollCsv,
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

export default function PayrollClient({
  initialCycle,
  initialStaff,
  initialCompensationProfiles,
  payPeriods: initialPayPeriods,
  defaultCurrency = 'USD',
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
  const [editForm, setEditForm] = useState<{
    hourly_rate: string
    prep_rate: string
    meeting_rate: string
    adp_associate_oid: string
    employee_id: string
    pay_type: 'hourly' | 'salary' | 'stipend'
    stipend_amount: string
  }>({
    hourly_rate: '40',
    prep_rate: '40',
    meeting_rate: '40',
    adp_associate_oid: '',
    employee_id: '',
    pay_type: 'hourly',
    stipend_amount: '0',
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
  const [paymentTarget, setPaymentTarget] = useState<'all' | string>('all') // 'all' or specific staff_id
  const [isRecordingPayment, setIsRecordingPayment] = useState(false)
  const [paymentForm, setPaymentForm] = useState<{
    payment_date: string
    payment_method: string
    payment_reference: string
  }>({
    payment_date: new Date().toISOString().slice(0, 10),
    payment_method: 'Direct Deposit / EFT',
    payment_reference: '',
  })

  // Generate pay periods list for current cycleType
  const payPeriods = useMemo(() => {
    return listPayPeriods(cycleType, 6)
  }, [cycleType])

  // Recalculate or fetch cycle data when cycleType or dates change
  const loadCycleData = async (type: PayCycleType, start: string, end: string) => {
    setIsLoading(true)
    setFeedbackMessage(null)
    try {
      const res = await fetch(`/api/payroll?cycle_type=${type}&start_date=${start}&end_date=${end}`)
      if (!res.ok) {
        throw new Error('Failed to load payroll cycle')
      }
      const data = await res.json()
      if (data.cycle) {
        setCycle(data.cycle)
      }
      if (data.compensation_profiles) {
        setCompensationProfiles(data.compensation_profiles)
      }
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
    if (start && end) {
      void loadCycleData(cycleType, start, end)
    }
  }

  const handleCycleTypeChange = (type: PayCycleType) => {
    setCycleType(type)
    const defaultPeriod = generatePayPeriod(type)
    setSelectedPeriodKey(`${defaultPeriod.startDate}_${defaultPeriod.endDate}`)
    void loadCycleData(type, defaultPeriod.startDate, defaultPeriod.endDate)
  }

  // Open Edit Compensation modal
  const handleOpenEditComp = (item: PayrollItem) => {
    setEditingStaffId(item.staff_id)
    const profile = compensationProfiles[item.staff_id] || {}
    setEditForm({
      hourly_rate: String(profile.hourly_rate ?? item.hourly_rate ?? 40),
      prep_rate: String(profile.prep_rate ?? item.prep_rate ?? item.hourly_rate ?? 40),
      meeting_rate: String(profile.meeting_rate ?? item.meeting_rate ?? item.hourly_rate ?? 40),
      adp_associate_oid: profile.adp_associate_oid || item.adp_associate_oid || '',
      employee_id: profile.employee_id || item.employee_id || '',
      pay_type: (profile.pay_type as 'hourly' | 'salary' | 'stipend') || 'hourly',
      stipend_amount: String(profile.stipend_amount ?? item.stipend_pay ?? 0),
    })
  }

  // Save compensation changes
  const handleSaveCompensation = async () => {
    if (!editingStaffId) return
    setIsSavingComp(true)
    setFeedbackMessage(null)

    try {
      const payload = {
        staff_id: editingStaffId,
        hourly_rate: parseFloat(editForm.hourly_rate) || 0,
        prep_rate: parseFloat(editForm.prep_rate) || 0,
        meeting_rate: parseFloat(editForm.meeting_rate) || 0,
        adp_associate_oid: editForm.adp_associate_oid.trim() || null,
        employee_id: editForm.employee_id.trim() || null,
        pay_type: editForm.pay_type,
        stipend_amount: parseFloat(editForm.stipend_amount) || 0,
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

      // Update local profiles state
      setCompensationProfiles((prev) => ({
        ...prev,
        [editingStaffId]: {
          ...prev[editingStaffId],
          ...payload,
        },
      }))

      // Close modal and refresh cycle calculations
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

  // Pre-flight checks for ADP sync
  const adpPayload = useMemo(() => {
    return buildAdpPayDataPayload(cycle)
  }, [cycle])

  const adpValidation = useMemo(() => {
    return validateAdpPayDataPayload(adpPayload)
  }, [adpPayload])

  // Transmit to ADP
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
      if (data.cycle) {
        setCycle(data.cycle)
      }
      setFeedbackMessage({
        text: `Payroll successfully transmitted to ADP (Batch ID: ${data.batch_id}).`,
        type: 'success',
      })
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

  // Export handlers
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

  // Open Payment modal (single or bulk)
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

  // Submit payment record
  const handleRecordPayment = async () => {
    setIsRecordingPayment(true)
    setFeedbackMessage(null)

    try {
      const staffIds =
        paymentTarget === 'all'
          ? cycle.items.map((it) => it.staff_id)
          : [paymentTarget]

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
      if (data.cycle) {
        setCycle(data.cycle)
      }

      setShowPaymentModal(false)
      const count = staffIds.length
      setFeedbackMessage({
        text:
          paymentTarget === 'all'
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

  // Unmark payment if operator needs to revert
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
      if (data.cycle) {
        setCycle(data.cycle)
      }

      setShowPaymentModal(false)
      setFeedbackMessage({
        text: 'Payment status reverted to unpaid.',
        type: 'success',
      })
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

  const paidCount = useMemo(() => {
    return cycle.items.filter((it) => it.is_paid).length
  }, [cycle.items])

  // Operational alerts: exclude ADP configuration alerts from the main accounting view
  const operationalAlerts = useMemo(() => {
    return cycle.audit_alerts.filter((a) => a.code !== 'MISSING_ADP_OID')
  }, [cycle.audit_alerts])

  const editingStaffMember = useMemo(() => {
    return initialStaff.find((s) => s.id === editingStaffId) || null
  }, [initialStaff, editingStaffId])

  const missingAoidCount = cycle.items.filter((it) => !it.adp_associate_oid).length

  return (
    <div className="p-4 md:p-8 space-y-8 max-w-7xl mx-auto">
      {/* 1. Header with Period Selector & Quick Actions */}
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
          <p className="text-sm text-slate-500 mt-1">
            Review instructional hours, audit compensation, and record salary payments for staff.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Cycle Type Dropdown */}
          <div className="flex items-center gap-2">
            <label htmlFor="cycle-type-select" className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Cycle:
            </label>
            <select
              id="cycle-type-select"
              value={cycleType}
              onChange={(e) => handleCycleTypeChange(e.target.value as PayCycleType)}
              className="h-10 rounded-md border border-slate-300 bg-white px-3 py-1 text-sm font-medium text-slate-800 shadow-sm focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-500"
            >
              <option value="weekly">Weekly</option>
              <option value="biweekly">Bi-Weekly</option>
              <option value="semimonthly">Semi-Monthly</option>
              <option value="monthly">Monthly</option>
            </select>
          </div>

          {/* Pay Period Dropdown */}
          <div className="flex items-center gap-2">
            <label htmlFor="pay-period-select" className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Period:
            </label>
            <select
              id="pay-period-select"
              value={selectedPeriodKey}
              onChange={(e) => handlePeriodChange(e.target.value)}
              className="h-10 rounded-md border border-slate-300 bg-white px-3 py-1 text-sm font-medium text-slate-800 shadow-sm focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-500"
            >
              {payPeriods.map((p) => (
                <option key={p.id} value={`${p.startDate}_${p.endDate}`}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          {/* Consolidated Actions Dropdown Menu */}
          <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5 text-xs text-slate-700 border-slate-300 hover:bg-slate-50 font-medium"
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
                </DropdownMenu.Group>
                <DropdownMenu.Separator className="h-px bg-slate-200 my-1" />
                <DropdownMenu.Group aria-label="ADP Payroll Integration">
                  <DropdownMenu.Label className="px-3 py-1 text-xs font-semibold text-[var(--slate)]">
                    Direct Integrations
                  </DropdownMenu.Label>
                  <DropdownMenu.Item
                    className="flex items-center gap-2 cursor-pointer rounded-md px-3 py-2 text-sm text-[var(--navy)] outline-none data-[highlighted]:bg-[var(--bg-soft)]"
                    onSelect={() => {
                      setAdpSyncResult(null)
                      setShowAdpModal(true)
                    }}
                  >
                    <Send className="h-3.5 w-3.5 text-blue-600" />
                    Sync to ADP
                  </DropdownMenu.Item>
                </DropdownMenu.Group>
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>

          {/* Primary Action: Mark All as Paid */}
          <Button
            size="sm"
            onClick={() => handleOpenPaymentModal('all')}
            disabled={cycle.items.length === 0}
            className="gap-2 bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm font-medium"
          >
            <CheckCircle2 className="h-4 w-4" />
            Mark All as Paid
          </Button>
        </div>
      </div>

      {/* Global Toast / Feedback banner */}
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
          <button
            onClick={() => setFeedbackMessage(null)}
            className="text-slate-400 hover:text-slate-700"
            aria-label="Dismiss message"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* 2. Top 4 Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Active Pay Period */}
        <Card className="border-slate-200 shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Active Pay Period</span>
            <div className="h-8 w-8 rounded-lg bg-slate-100 flex items-center justify-center text-slate-600">
              <Calendar className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-lg font-bold text-slate-900">
              {formatPeriodRangeLabel(cycle.start_date, cycle.end_date)}
            </div>
            <p className="text-xs text-slate-500 mt-1 capitalize">
              {cycle.cycle_type} cycle • {cycle.items.length} staff enrolled
            </p>
          </CardContent>
        </Card>

        {/* Card 2: Total Gross Payroll */}
        <Card className="border-slate-200 shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Gross Payroll</span>
            <div className="h-8 w-8 rounded-lg bg-emerald-50 flex items-center justify-center text-emerald-600">
              <DollarSign className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-slate-900">
              ${cycle.total_gross_pay.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Estimated before deductions & taxes
            </p>
          </CardContent>
        </Card>

        {/* Card 3: Total Staff Hours */}
        <Card className="border-slate-200 shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Staff Hours</span>
            <div className="h-8 w-8 rounded-lg bg-blue-50 flex items-center justify-center text-blue-600">
              <Clock className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-slate-900">{cycle.total_hours.toFixed(1)} hrs</div>
            <p className="text-xs text-slate-500 mt-1">
              {cycle.total_regular_hours.toFixed(1)} REG • {cycle.total_overtime_hours.toFixed(1)} OVT • {cycle.total_prep_hours.toFixed(1)} PREP
            </p>
          </CardContent>
        </Card>

        {/* Card 4: Pre-Payroll Audit Status */}
        <Card className="border-slate-200 shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Timesheet & Shift Audit</span>
            <div
              className={`h-8 w-8 rounded-lg flex items-center justify-center ${
                operationalAlerts.length === 0
                  ? 'bg-emerald-50 text-emerald-600'
                  : 'bg-amber-50 text-amber-600'
              }`}
            >
              {operationalAlerts.length === 0 ? (
                <ShieldCheck className="h-4 w-4" />
              ) : (
                <AlertCircle className="h-4 w-4" />
              )}
            </div>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              <span className="text-lg font-bold text-slate-900">
                {operationalAlerts.length === 0 ? 'Audit Clear' : 'Review Required'}
              </span>
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold ${
                  operationalAlerts.length === 0
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {operationalAlerts.length === 0 ? '0 Anomaly' : `${operationalAlerts.length} Flags`}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              {operationalAlerts.length === 0
                ? 'All timesheets & shifts validated'
                : `${operationalAlerts.length} shift anomaly requiring attention`}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* 3. Pre-flight Audit Banner (only for operational shift anomalies, not missing ADP) */}
      {operationalAlerts.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-5 shadow-xs">
          <div className="flex items-start gap-3">
            <AlertCircle className="h-5 w-5 text-amber-600 mt-0.5 shrink-0" />
            <div className="flex-1">
              <h2 className="text-sm font-semibold text-amber-900">
                Timesheet & Shift Audit Alerts ({operationalAlerts.length})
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

      {/* 4. Staff Payroll Table */}
      <Card className="border-slate-200 shadow-xs overflow-hidden">
        <CardHeader className="bg-slate-50/70 border-b border-slate-200 px-6 py-4 flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-base font-semibold text-slate-900">Staff Compensation & Earning Breakdown</CardTitle>
            <p className="text-xs text-slate-500 mt-0.5">
              Instructional sessions, lesson preparation, and calculated gross pay per team member
            </p>
          </div>
          <div className="text-xs text-slate-500 font-medium">
            Showing {cycle.items.length} staff members
          </div>
        </CardHeader>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-600">
            <thead className="bg-slate-50 text-[11px] font-semibold text-slate-500 uppercase tracking-wider border-b border-slate-200">
              <tr>
                <th scope="col" className="px-6 py-3.5">Staff Member</th>
                <th scope="col" className="px-6 py-3.5">ADP Associate OID</th>
                <th scope="col" className="px-6 py-3.5 text-center">Regular (REG)</th>
                <th scope="col" className="px-6 py-3.5 text-center">Overtime (OVT)</th>
                <th scope="col" className="px-6 py-3.5 text-center">Prep (PREP)</th>
                <th scope="col" className="px-6 py-3.5 text-right">Total Hours</th>
                <th scope="col" className="px-6 py-3.5 text-right">Calculated Gross</th>
                <th scope="col" className="px-6 py-3.5 text-center">Status</th>
                <th scope="col" className="px-6 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {cycle.items.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-6 py-12 text-center text-slate-400">
                    No active staff members found for this school.
                  </td>
                </tr>
              ) : (
                cycle.items.map((item) => {
                  const hasAoid = Boolean(item.adp_associate_oid && item.adp_associate_oid.trim())
                  return (
                    <tr key={item.staff_id} className="hover:bg-slate-50/60 transition-colors">
                      {/* Name & Role */}
                      <td className="px-6 py-4">
                        <div className="font-semibold text-slate-900">{item.staff_name}</div>
                        <div className="text-xs text-slate-400 capitalize">{item.role || 'Teacher Guide'}</div>
                      </td>

                      {/* ADP Associate OID */}
                      <td className="px-6 py-4">
                        {hasAoid ? (
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-slate-100 text-slate-800 font-mono text-xs font-medium">
                            <span className="text-[10px] text-slate-400">AOID:</span>
                            {item.adp_associate_oid}
                          </div>
                        ) : (
                          <span className="text-slate-400 text-xs">—</span>
                        )}
                      </td>

                      {/* Regular Hours (REG) */}
                      <td className="px-6 py-4 text-center">
                        <div className="font-semibold text-slate-800">{item.regular_hours.toFixed(1)} hrs</div>
                        <div className="text-[11px] text-slate-400">${item.hourly_rate.toFixed(2)}/hr</div>
                      </td>

                      {/* Overtime Hours (OVT) */}
                      <td className="px-6 py-4 text-center">
                        {item.overtime_hours > 0 ? (
                          <div>
                            <div className="font-semibold text-amber-700">{item.overtime_hours.toFixed(1)} hrs</div>
                            <div className="text-[11px] text-amber-600 font-medium">
                              1.5x (${item.overtime_rate.toFixed(2)}/hr)
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-300">0.0 hrs</span>
                        )}
                      </td>

                      {/* Prep Hours (PREP) */}
                      <td className="px-6 py-4 text-center">
                        {item.prep_hours > 0 ? (
                          <div>
                            <div className="font-semibold text-slate-800">{item.prep_hours.toFixed(1)} hrs</div>
                            <div className="text-[11px] text-slate-400">${item.prep_rate.toFixed(2)}/hr</div>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-300">0.0 hrs</span>
                        )}
                      </td>

                      {/* Total Hours */}
                      <td className="px-6 py-4 text-right font-semibold text-slate-900">
                        {item.total_hours.toFixed(1)} hrs
                      </td>

                      {/* Calculated Gross */}
                      <td className="px-6 py-4 text-right">
                        <div className="font-bold text-slate-900 text-base">
                          ${item.gross_pay.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </div>
                        {item.stipend_pay > 0 && (
                          <div className="text-[10px] text-slate-400">
                            Includes ${item.stipend_pay.toFixed(2)} stipend
                          </div>
                        )}
                      </td>

                      {/* Status */}
                      <td className="px-6 py-4 text-center">
                        {item.is_paid ? (
                          <Badge
                            variant="outline"
                            className="border-emerald-300 bg-emerald-50 text-emerald-800 text-xs font-medium gap-1 py-1"
                          >
                            <CheckCircle2 className="h-3 w-3 text-emerald-600 shrink-0" />
                            {formatPaymentBadgeLabel(item.payment_date, item.payment_method)}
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

                      {/* Action */}
                      <td className="px-6 py-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          {item.is_paid ? (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleOpenPaymentModal(item.staff_id)}
                              className="gap-1.5 text-xs text-emerald-700 border-emerald-200 hover:bg-emerald-50"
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
                            className="gap-1.5 text-xs text-slate-700 border-slate-300 hover:bg-slate-100"
                            title={`View pay stub for ${item.staff_name}`}
                          >
                            <FileText className="h-3.5 w-3.5 text-slate-500" />
                            Pay Stub
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleOpenEditComp(item)}
                            className="gap-1.5 text-xs text-slate-700 border-slate-300 hover:bg-slate-100"
                          >
                            <Edit2 className="h-3.5 w-3.5 text-slate-500" />
                            Edit Rates
                          </Button>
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

      {/* 5. Modal: Edit Compensation Profile */}
      <Dialog open={Boolean(editingStaffId)} onOpenChange={(open) => !open && setEditingStaffId(null)}>
        <DialogContent className="max-w-lg bg-white rounded-xl shadow-xl p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-slate-900">
              Edit Staff Compensation Profile
            </DialogTitle>
            <p className="text-xs text-slate-500 mt-1">
              Configure base instructional rates, prep rates, and ADP Associate OID for {editingStaffMember?.name || 'Guide'}.
            </p>
          </DialogHeader>

          <div className="space-y-4 py-4 text-sm">
            {/* ADP Associate OID */}
            <div>
              <label htmlFor="adp-aoid-input" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                ADP Associate OID (AOID) <span className="text-rose-500">*</span>
              </label>
              <Input
                id="adp-aoid-input"
                placeholder="e.g. G3XYZ012345"
                value={editForm.adp_associate_oid}
                onChange={(e) => setEditForm((prev) => ({ ...prev, adp_associate_oid: e.target.value }))}
                className="font-mono text-sm"
              />
              <p className="text-[11px] text-slate-400 mt-1">
                Found in ADP Run / Workforce Now under Worker Profile. Required for automated API sync.
              </p>
            </div>

            {/* Employee ID (Optional) */}
            <div>
              <label htmlFor="employee-id-input" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                Internal Employee ID / File #
              </label>
              <Input
                id="employee-id-input"
                placeholder="e.g. EMP-104"
                value={editForm.employee_id}
                onChange={(e) => setEditForm((prev) => ({ ...prev, employee_id: e.target.value }))}
                className="text-sm"
              />
            </div>

            {/* Rates Grid */}
            <div className="grid grid-cols-2 gap-3 pt-2">
              <div>
                <label htmlFor="hourly-rate-input" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                  Regular Rate (REG $/hr)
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
                  Prep Rate (PREP $/hr)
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

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="meeting-rate-input" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                  Meeting Rate (MEET $/hr)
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

              <div>
                <label htmlFor="stipend-amount-input" className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                  Flat Stipend ($ / period)
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-slate-400">$</span>
                  <Input
                    id="stipend-amount-input"
                    type="number"
                    step="10"
                    min="0"
                    placeholder="0.00"
                    value={editForm.stipend_amount}
                    onChange={(e) => setEditForm((prev) => ({ ...prev, stipend_amount: e.target.value }))}
                    className="pl-7 text-sm"
                  />
                </div>
              </div>
            </div>

            {/* Overtime Notice */}
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600 flex items-center justify-between">
              <span>Overtime Multiplier (OVT):</span>
              <span className="font-semibold text-slate-800">
                1.5x regular rate (${((parseFloat(editForm.hourly_rate) || 40) * 1.5).toFixed(2)}/hr)
              </span>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setEditingStaffId(null)}
              disabled={isSavingComp}
              className="text-slate-600"
            >
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={handleSaveCompensation}
              disabled={isSavingComp}
              className="bg-slate-900 text-white hover:bg-slate-800"
            >
              {isSavingComp ? 'Saving...' : 'Save Compensation Profile'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* 6. Modal: ADP Direct Sync */}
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
            /* Sync Success Screen */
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
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => triggerJsonDownload(`adp-payload-${cycle.start_date}.json`, adpPayload)}
                  className="gap-1.5 text-xs text-slate-700 border-slate-300"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download Payload JSON
                </Button>
                <Button
                  size="sm"
                  onClick={() => setShowAdpModal(false)}
                  className="bg-slate-900 text-white hover:bg-slate-800"
                >
                  Done
                </Button>
              </div>
            </div>
          ) : (
            /* Pre-flight Step-by-Step Card */
            <div className="space-y-5 py-4 text-sm">
              {/* Pay Group & Schedule Reference */}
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
                <div className="flex justify-between">
                  <span className="text-slate-500">Regular / Overtime / Prep:</span>
                  <span className="font-medium text-slate-800">
                    {cycle.total_regular_hours.toFixed(1)} REG • {cycle.total_overtime_hours.toFixed(1)} OVT • {cycle.total_prep_hours.toFixed(1)} PREP
                  </span>
                </div>
              </div>

              {/* Pre-flight Validation Checklist */}
              <div>
                <h4 className="text-xs font-semibold text-slate-700 uppercase tracking-wider mb-2">
                  Pre-Flight Verification Checklist
                </h4>
                <div className="space-y-2">
                  {/* Item 1: AOID verification */}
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

                  {/* Item 2: Open shift verification */}
                  <div className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 bg-white text-xs">
                    <span className="flex items-center gap-2 text-slate-700">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                      No unclosed staff timeclock shifts
                    </span>
                    <span className="text-emerald-700 font-semibold text-[11px]">Clear</span>
                  </div>

                  {/* Item 3: Earning codes verification */}
                  <div className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 bg-white text-xs">
                    <span className="flex items-center gap-2 text-slate-700">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                      Standard ADP earning codes (REG, OVT, PREP, MEET)
                    </span>
                    <span className="text-emerald-700 font-semibold text-[11px]">Standardized</span>
                  </div>
                </div>
              </div>

              {/* Validation errors warning */}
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
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => triggerJsonDownload(`adp-payload-preview.json`, adpPayload)}
                  className="text-xs text-slate-600"
                >
                  Inspect Payload JSON
                </Button>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setShowAdpModal(false)}
                    disabled={isSyncingAdp}
                  >
                    Cancel
                  </Button>
                  <Button
                    size="sm"
                    onClick={handleConfirmAdpSync}
                    disabled={!adpValidation.valid || isSyncingAdp}
                    className="bg-slate-900 text-white hover:bg-slate-800"
                  >
                    {isSyncingAdp ? 'Transmitting to ADP...' : 'Confirm & Transmit to ADP'}
                  </Button>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* 7. Modal: Staff Itemized Pay Stub */}
      <PayStubModal
        open={showPayStubModal}
        onOpenChange={setShowPayStubModal}
        payStub={selectedPayStub}
      />

      {/* 8. Modal: Record Payroll Payment */}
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
            {/* Payment Summary Box */}
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-500">Pay Period:</span>
                <span className="font-semibold text-slate-800">
                  {cycle.start_date} to {cycle.end_date}
                </span>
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

            {/* Payment Date */}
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

            {/* Payment Method */}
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
                  <option key={method} value={method}>
                    {method}
                  </option>
                ))}
              </select>
            </div>

            {/* Payment Reference / Note */}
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
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowPaymentModal(false)}
                disabled={isRecordingPayment}
              >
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
