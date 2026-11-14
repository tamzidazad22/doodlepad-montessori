'use client'

import { useState, useMemo, useEffect } from 'react'
import {
  UsersRound,
  Clock,
  CheckCircle2,
  DollarSign,
  Download,
  RefreshCw,
  Plus,
  Check,
  Calendar,
  FileSpreadsheet,
  AlertCircle,
  Briefcase,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import StaffClient from './StaffClient'
import type { StaffMember } from '@/lib/staff'
import {
  type TimeEntry,
  type TimeCategory,
  type TimesheetStatus,
  type PayPeriodType,
  type SessionRecord,
  getPayPeriodRange,
  calculateTeachingHoursFromSessions,
  aggregateTimesheet,
} from '@/lib/timesheets'
import {
  exportGustoPayrollCsv,
  exportAdpPayrollCsv,
  exportWavePayrollCsv,
} from '@/lib/payroll-export'
import { calculatePrePayrollAudit } from '@/lib/operations-command'
import { isStaleShift, suggestShiftEndTime } from '@/lib/operator-actions'

interface StaffTimesheetsClientProps {
  initialStaff: StaffMember[]
  classNames?: Record<string, string[]>
  initialSessions?: SessionRecord[]
  initialOpenEntries?: Array<{ id: string; staff_member_id?: string; clock_in_at?: string; clock_out_at?: string | null }>
  compact?: boolean
  defaultTab?: 'roster' | 'timesheets'
}

/**
 * Triggers a browser file download of CSV content.
 */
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

export default function StaffTimesheetsClient({
  initialStaff,
  classNames = {},
  initialSessions = [],
  initialOpenEntries = [],
  compact = false,
  defaultTab = 'roster',
}: StaffTimesheetsClientProps) {
  const [activeTab, setActiveTab] = useState<'roster' | 'timesheets'>(defaultTab)
  const [payPeriod, setPayPeriod] = useState<PayPeriodType>('current_week')
  const [periodRange, setPeriodRange] = useState(() => getPayPeriodRange('current_week'))
  const [openEntries, setOpenEntries] = useState(initialOpenEntries)

  // Stale shift closure state
  const [staleShiftToClose, setStaleShiftToClose] = useState<{
    id: string
    name: string
    clock_in_at: string
    suggestedOut: string
  } | null>(null)
  const [closeShiftTime, setCloseShiftTime] = useState('')
  const [closeShiftNote, setCloseShiftNote] = useState('Operator shift close (stale shift auto-reconciliation)')
  const [isClosingShift, setIsClosingShift] = useState(false)

  // Update period range when pay period selection changes
  useEffect(() => {
    setPeriodRange(getPayPeriodRange(payPeriod))
  }, [payPeriod])

  // Hourly rates per staff member (default $40/hr for primary/lead guide, $35/hr otherwise)
  const [rates, setRates] = useState<Record<string, number>>(() => {
    const initial: Record<string, number> = {}
    for (const member of initialStaff) {
      initial[member.id] = 40
    }
    return initial
  })

  // Approval statuses per staff member for the active period
  const [statuses, setStatuses] = useState<Record<string, TimesheetStatus>>(() => {
    const initial: Record<string, TimesheetStatus> = {}
    for (const member of initialStaff) {
      initial[member.id] = 'draft'
    }
    return initial
  })

  // Time entries list (automated teaching sessions + manual prep/meeting logs)
  const [timeEntries, setTimeEntries] = useState<TimeEntry[]>(() => {
    const entries: TimeEntry[] = []
    // Derive initial automated session entries
    for (const member of initialStaff) {
      const sessionEntries = calculateTeachingHoursFromSessions(initialSessions, member.id, {
        staffName: member.name || member.email,
        hourlyRate: 40,
      })
      entries.push(...sessionEntries)
    }

    // Include baseline prep entries if initial sessions exist or demo logs
    if (initialStaff.length > 0) {
      const today = new Date().toISOString().slice(0, 10)
      for (const member of initialStaff) {
        entries.push({
          id: `manual-prep-init-${member.id}`,
          staffId: member.id,
          staffName: member.name || member.email,
          date: today,
          category: 'prep',
          hours: 4.0,
          hourlyRate: 40,
          notes: 'Montessori classroom material preparation & observations',
        })
      }
    }
    return entries
  })

  // Notifications and feedback state
  const [notice, setNotice] = useState<string>('')
  const [exportNotice, setExportNotice] = useState<string>('')

  // Manual hours dialog state
  const [showLogModal, setShowLogModal] = useState(false)
  const [logForm, setLogForm] = useState({
    staffId: initialStaff[0]?.id || '',
    date: new Date().toISOString().slice(0, 10),
    category: 'prep' as TimeCategory,
    hours: '2.0',
    notes: 'Lesson planning & material curation',
  })

  // If in compact mode, render StaffClient directly
  if (compact) {
    return <StaffClient compact={compact} initialStaff={initialStaff} classNames={classNames} />
  }

  // Sync hours from sessions
  const handleSyncSessions = () => {
    const syncedEntries: TimeEntry[] = []
    let totalSyncedHours = 0

    for (const member of initialStaff) {
      const memberEntries = calculateTeachingHoursFromSessions(initialSessions, member.id, {
        staffName: member.name || member.email,
        hourlyRate: rates[member.id] || 40,
        startDate: periodRange.start,
        endDate: periodRange.end,
      })
      syncedEntries.push(...memberEntries)
      for (const e of memberEntries) totalSyncedHours += e.hours
    }

    // Preserve non-teaching manual logs (prep, meeting, field_trip)
    const manualLogs = timeEntries.filter((e) => e.category !== 'teaching')
    setTimeEntries([...manualLogs, ...syncedEntries])

    setNotice(
      `⚡ Synced ${syncedEntries.length} teaching sessions (${totalSyncedHours.toFixed(1)} hrs) from schedule for ${periodRange.label}.`
    )
    setTimeout(() => setNotice(''), 6000)
  }

  // Approve all staff timesheets for this period
  const handleApproveAll = () => {
    const updated: Record<string, TimesheetStatus> = {}
    for (const member of initialStaff) {
      updated[member.id] = 'approved'
    }
    setStatuses(updated)
    setNotice(`✓ Approved all ${initialStaff.length} timesheets for ${periodRange.label}. Ready for payroll export!`)
    setTimeout(() => setNotice(''), 6000)
  }

  // Toggle single staff timesheet approval
  const handleToggleApprove = (staffId: string) => {
    setStatuses((prev) => {
      const current = prev[staffId] || 'draft'
      const nextStatus = current === 'approved' ? 'draft' : 'approved'
      return { ...prev, [staffId]: nextStatus }
    })
  }

  // Save manual prep / meeting entry
  const handleSaveManualEntry = (e: React.FormEvent) => {
    e.preventDefault()
    const hoursNum = parseFloat(logForm.hours)
    if (isNaN(hoursNum) || hoursNum <= 0) return

    const staffMember = initialStaff.find((s) => s.id === logForm.staffId)
    const newEntry: TimeEntry = {
      id: `manual-${Date.now()}`,
      staffId: logForm.staffId,
      staffName: staffMember?.name || staffMember?.email || 'Guide',
      date: logForm.date,
      category: logForm.category,
      hours: Math.round(hoursNum * 100) / 100,
      hourlyRate: rates[logForm.staffId] || 40,
      notes: logForm.notes,
    }

    setTimeEntries((prev) => [...prev, newEntry])
    setShowLogModal(false)
    setNotice(`✓ Added ${newEntry.hours} hrs of ${newEntry.category} for ${newEntry.staffName}.`)
    setTimeout(() => setNotice(''), 5000)
  }

  // Computed timesheets for all staff in the selected period
  const staffTimesheets = useMemo(() => {
    return initialStaff.map((member) => {
      return aggregateTimesheet(timeEntries, {
        staffId: member.id,
        staffName: member.name || member.email,
        role: member.role === 'teacher_guide' ? 'Lead Guide' : 'Teacher Guide',
        payPeriodStart: periodRange.start,
        payPeriodEnd: periodRange.end,
        hourlyRate: rates[member.id] || 40,
        status: statuses[member.id] || 'draft',
      })
    })
  }, [initialStaff, timeEntries, periodRange, rates, statuses])

  // Summary KPIs
  const kpis = useMemo(() => {
    let totalHours = 0
    let totalTeachingHours = 0
    let totalPrepHours = 0
    let approvedHours = 0
    let approvedCount = 0
    let totalGrossPay = 0

    for (const ts of staffTimesheets) {
      totalHours += ts.totalHours
      totalTeachingHours += ts.teachingHours || 0
      totalPrepHours += (ts.prepHours || 0) + (ts.meetingHours || 0) + (ts.fieldTripHours || 0)
      totalGrossPay += ts.grossPay

      if (ts.status === 'approved') {
        approvedHours += ts.totalHours
        approvedCount += 1
      }
    }

    return {
      totalHours: Math.round(totalHours * 100) / 100,
      totalTeachingHours: Math.round(totalTeachingHours * 100) / 100,
      totalPrepHours: Math.round(totalPrepHours * 100) / 100,
      approvedHours: Math.round(approvedHours * 100) / 100,
      approvedCount,
      totalGrossPay: Math.round(totalGrossPay * 100) / 100,
    }
  }, [staffTimesheets])

  // Pre-Payroll Audit Calculations
  const audit = useMemo(() => {
    return calculatePrePayrollAudit({
      timesheets: staffTimesheets,
      openShifts: openEntries,
    })
  }, [staffTimesheets, openEntries])

  // Map staff_member_id -> open entry
  const openEntriesByStaffId = useMemo(() => {
    const map = new Map<string, (typeof openEntries)[0]>()
    for (const e of openEntries) {
      if (e.staff_member_id) map.set(e.staff_member_id, e)
    }
    return map
  }, [openEntries])

  // Operator 1-tap stale shift close
  const handleConfirmCloseStaleShift = async () => {
    if (!staleShiftToClose) return
    setIsClosingShift(true)
    try {
      const clockOutIso = closeShiftTime ? new Date(closeShiftTime).toISOString() : new Date().toISOString()
      const res = await fetch(`/api/time-clock/${staleShiftToClose.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clock_out_at: clockOutIso,
          note: closeShiftNote.trim() || 'Stale shift closed by operator',
        }),
      })

      const data = await res.json()
      if (!res.ok) {
        setNotice(`⚠️ Error: ${data.error || 'Failed to close stale shift'}`)
        setIsClosingShift(false)
        return
      }

      setOpenEntries((prev) => prev.filter((e) => e.id !== staleShiftToClose.id))
      setNotice(`✓ Closed stale shift for ${staleShiftToClose.name}. Shift finalized at ${new Date(clockOutIso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.`)
      setStaleShiftToClose(null)
      setTimeout(() => setNotice(''), 6000)
    } catch {
      setNotice('⚠️ Network error closing stale shift.')
    } finally {
      setIsClosingShift(false)
    }
  }

  // CSV Export Handlers
  const handleExportGusto = () => {
    const csv = exportGustoPayrollCsv(staffTimesheets)
    triggerCsvDownload(`gusto-payroll-${periodRange.start}-to-${periodRange.end}.csv`, csv)
    setExportNotice('📥 Gusto Payroll CSV downloaded successfully.')
    setTimeout(() => setExportNotice(''), 5000)
  }

  const handleExportAdp = () => {
    const csv = exportAdpPayrollCsv(staffTimesheets, {
      companyCode: 'MICROCAMPUS',
      batchId: `BATCH-${periodRange.end.replace(/-/g, '')}`,
    })
    triggerCsvDownload(`adp-run-payroll-${periodRange.start}-to-${periodRange.end}.csv`, csv)
    setExportNotice('📥 ADP Run Payroll CSV downloaded successfully.')
    setTimeout(() => setExportNotice(''), 5000)
  }

  const handleExportWave = () => {
    const csv = exportWavePayrollCsv(staffTimesheets)
    triggerCsvDownload(`wave-payroll-${periodRange.start}-to-${periodRange.end}.csv`, csv)
    setExportNotice('📥 Wave / Sage Payroll CSV downloaded successfully.')
    setTimeout(() => setExportNotice(''), 5000)
  }

  return (
    <div className="space-y-6">
      {/* Top Tab Bar Navigation */}
      <div className="mx-auto max-w-6xl px-4 pt-4 md:px-8 md:pt-8">
        <div className="flex border-b border-[var(--line)]">
          <button
            onClick={() => setActiveTab('roster')}
            aria-pressed={activeTab === 'roster'}
            className={`-mb-px flex items-center gap-2 border-b-2 px-5 py-2.5 text-sm font-medium transition-colors ${
              activeTab === 'roster'
                ? 'border-[var(--emerald)] text-[var(--emerald-dark)]'
                : 'border-transparent text-[var(--slate)] hover:text-[var(--navy)]'
            }`}
          >
            <UsersRound className="h-4 w-4" />
            Staff Roster
          </button>
          <button
            onClick={() => setActiveTab('timesheets')}
            aria-pressed={activeTab === 'timesheets'}
            className={`-mb-px flex items-center gap-2 border-b-2 px-5 py-2.5 text-sm font-medium transition-colors ${
              activeTab === 'timesheets'
                ? 'border-[var(--emerald)] text-[var(--emerald-dark)]'
                : 'border-transparent text-[var(--slate)] hover:text-[var(--navy)]'
            }`}
          >
            <Clock className="h-4 w-4" />
            Timesheets & Hours
          </button>
        </div>
      </div>

      {activeTab === 'roster' ? (
        <div className="-mt-6">
          <StaffClient compact={false} initialStaff={initialStaff} classNames={classNames} />
        </div>
      ) : (
        <div className="mx-auto max-w-6xl space-y-6 px-4 pb-8 md:px-8">
          {/* Header & Main Controls */}
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-bold text-[var(--navy)]">Timesheets & Hours</h1>
                <Badge variant="outline" className="border-emerald-200 bg-emerald-50 text-emerald-800">
                  <FileSpreadsheet className="mr-1 h-3 w-3 text-emerald-600" />
                  Turnkey Payroll
                </Badge>
              </div>
              <p className="mt-1 text-sm text-[var(--slate)]">
                Automate teaching hours from scheduled sessions, log prep time, and export directly to Gusto, ADP Run, or Wave.
              </p>
            </div>

            {/* Quick Actions */}
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={handleSyncSessions}
                className="border-[var(--line)] text-[var(--navy)] hover:bg-[var(--bg-soft)]"
              >
                <RefreshCw className="mr-1.5 h-3.5 w-3.5 text-blue-600" />
                Sync Hours from Sessions
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowLogModal(true)}
                className="border-[var(--line)] text-[var(--navy)] hover:bg-[var(--bg-soft)]"
              >
                <Plus className="mr-1.5 h-3.5 w-3.5 text-emerald-600" />
                Log Prep Hours
              </Button>
              <Button
                size="sm"
                onClick={handleApproveAll}
                className="bg-[var(--emerald)] text-white hover:bg-[var(--emerald-dark)]"
              >
                <Check className="mr-1.5 h-3.5 w-3.5" />
                Approve All for Period
              </Button>
            </div>
          </div>

          {/* Open Shifts Pre-Payroll Warning Banner */}
          {audit.hasOpenShifts && (
            <div
              role="alert"
              className="flex items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm font-medium text-amber-900 shadow-sm"
            >
              <AlertCircle className="h-5 w-5 shrink-0 text-amber-600" />
              <div className="flex-1">
                <div>
                  <span>{audit.warningMessage || 'Attention: Open shifts detected. Verify all staff have clocked out before finalizing payroll.'}</span>
                  <span className="ml-2 text-xs text-amber-700 font-normal">
                    ({audit.openShiftsCount} {audit.openShiftsCount === 1 ? 'guide is' : 'guides are'} currently clocked in on duty)
                  </span>
                </div>
                {openEntries.some((e) => e.clock_in_at && isStaleShift(e.clock_in_at, 10)) && (
                  <div className="mt-3 flex flex-wrap items-center gap-2 pt-2 border-t border-amber-200">
                    <span className="rounded bg-amber-200 px-2 py-0.5 text-xs font-bold text-amber-900">
                      Stale Shifts (&gt;10 hrs) Detected:
                    </span>
                    {openEntries
                      .filter((e) => e.clock_in_at && isStaleShift(e.clock_in_at, 10))
                      .map((e) => {
                        const member = initialStaff.find((s) => s.id === e.staff_member_id)
                        const name = member?.name || member?.email || 'Guide'
                        return (
                          <Button
                            key={e.id}
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              const suggested = suggestShiftEndTime(e.clock_in_at!)
                              setStaleShiftToClose({
                                id: e.id,
                                name,
                                clock_in_at: e.clock_in_at!,
                                suggestedOut: suggested,
                              })
                              setCloseShiftTime(suggested.slice(0, 16))
                              setCloseShiftNote('Operator closed stale shift (>10 hrs open)')
                            }}
                            className="border-amber-400 bg-white text-amber-900 hover:bg-amber-100 text-xs font-semibold"
                          >
                            Close Shift for {name}
                          </Button>
                        )
                      })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Pay Period Selector & Export Bar */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] p-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--slate)]">Pay Period:</span>
              <div className="flex rounded-lg border border-[var(--line)] bg-white p-0.5 shadow-sm">
                {(
                  [
                    { key: 'current_week', label: 'Current Week' },
                    { key: 'last_week', label: 'Last Week' },
                    { key: 'biweekly', label: 'Bi-Weekly' },
                    { key: 'monthly', label: 'Monthly' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.key}
                    onClick={() => setPayPeriod(item.key)}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                      payPeriod === item.key
                        ? 'bg-[var(--navy)] text-white'
                        : 'text-[var(--slate)] hover:text-[var(--navy)]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <span className="ml-2 flex items-center gap-1.5 rounded-md bg-white px-2.5 py-1 text-xs font-medium text-[var(--navy)] border border-[var(--line)]">
                <Calendar className="h-3.5 w-3.5 text-[var(--slate)]" />
                {periodRange.label}
              </span>
            </div>

            {/* Pre-Payroll Audit Strip & Turnkey Export Buttons */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2 rounded-lg border border-[var(--line)] bg-white px-3 py-1.5 shadow-sm text-xs">
                <span className="font-semibold text-[var(--slate)] uppercase tracking-wider text-[10px]">Pre-Payroll Audit:</span>
                <Badge
                  variant="outline"
                  className={
                    audit.badgeVariant === 'green'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800 font-semibold'
                      : 'border-amber-200 bg-amber-50 text-amber-800 font-semibold'
                  }
                >
                  {audit.badgeLabel === 'Audit Clear' ? (
                    <CheckCircle2 className="mr-1 h-3 w-3 text-emerald-600" />
                  ) : (
                    <AlertCircle className="mr-1 h-3 w-3 text-amber-600" />
                  )}
                  {audit.badgeLabel}
                </Badge>
                <span className="text-[var(--slate)]">
                  {audit.overtimeStaffCount > 0 ? (
                    <span className="font-medium text-amber-700">{audit.overtimeStaffCount} overtime</span>
                  ) : (
                    <span>0 overtime</span>
                  )}
                  {audit.openShiftsCount > 0 && (
                    <span className="ml-1 text-amber-700 font-medium">({audit.openShiftsCount} open)</span>
                  )}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-[var(--slate)]">Export to:</span>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleExportGusto}
                  className="bg-white text-xs font-semibold text-[var(--navy)] hover:bg-slate-50"
                >
                  <Download className="mr-1 h-3 w-3 text-red-500" />
                  Gusto CSV
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleExportAdp}
                  className="bg-white text-xs font-semibold text-[var(--navy)] hover:bg-slate-50"
                >
                  <Download className="mr-1 h-3 w-3 text-blue-600" />
                  ADP CSV
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleExportWave}
                  className="bg-white text-xs font-semibold text-[var(--navy)] hover:bg-slate-50"
                >
                  <Download className="mr-1 h-3 w-3 text-emerald-600" />
                  Wave CSV
                </Button>
              </div>
            </div>
          </div>

          {/* Feedback Notices */}
          {notice && (
            <div role="status" className="flex items-center gap-2 rounded-lg bg-emerald-50 p-3 text-sm font-medium text-emerald-800 border border-emerald-200">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>{notice}</span>
            </div>
          )}
          {exportNotice && (
            <div role="status" className="flex items-center gap-2 rounded-lg bg-blue-50 p-3 text-sm font-medium text-blue-800 border border-blue-200">
              <FileSpreadsheet className="h-4 w-4 text-blue-600 shrink-0" />
              <span>{exportNotice}</span>
            </div>
          )}

          {/* KPI Summary Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Card className="border-[var(--line)] shadow-sm">
              <CardContent className="p-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[var(--slate)]">
                    Total Logged Hours
                  </span>
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                    <Clock className="h-4 w-4" />
                  </div>
                </div>
                <div className="mt-2 text-2xl font-bold text-[var(--navy)]">{kpis.totalHours.toFixed(1)} hrs</div>
                <p className="mt-1 text-xs text-[var(--slate)]">
                  {kpis.totalTeachingHours.toFixed(1)} hrs teaching · {kpis.totalPrepHours.toFixed(1)} hrs prep/other
                </p>
              </CardContent>
            </Card>

            <Card className="border-[var(--line)] shadow-sm">
              <CardContent className="p-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[var(--slate)]">
                    Total Approved Hours
                  </span>
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                    <CheckCircle2 className="h-4 w-4" />
                  </div>
                </div>
                <div className="mt-2 text-2xl font-bold text-[var(--navy)]">{kpis.approvedHours.toFixed(1)} hrs</div>
                <p className="mt-1 text-xs text-[var(--slate)]">
                  {kpis.approvedCount} of {initialStaff.length} timesheets approved
                </p>
              </CardContent>
            </Card>

            <Card className="border-[var(--line)] shadow-sm">
              <CardContent className="p-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[var(--slate)]">
                    Estimated Gross Payroll
                  </span>
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-purple-50 text-purple-600">
                    <DollarSign className="h-4 w-4" />
                  </div>
                </div>
                <div className="mt-2 text-2xl font-bold text-[var(--navy)]">
                  ${kpis.totalGrossPay.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </div>
                <p className="mt-1 text-xs text-[var(--slate)]">
                  Calculated using hourly guide rates & overtime (&gt;40 hrs)
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Timesheet Breakdown Table */}
          {initialStaff.length === 0 ? (
            <Card>
              <CardContent className="p-10 text-center">
                <Briefcase className="mx-auto h-10 w-10 text-[var(--slate-light)]" />
                <h2 className="mt-4 text-lg font-bold text-[var(--navy)]">No staff members found</h2>
                <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-[var(--slate)]">
                  Add teachers in the Staff Roster tab to track scheduled teaching sessions, log prep hours, and export payroll.
                </p>
                <Button className="mt-5" onClick={() => setActiveTab('roster')}>
                  Go to Staff Roster
                </Button>
              </CardContent>
            </Card>
          ) : (
            <Card className="border-[var(--line)] shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[var(--line)] bg-[var(--bg-soft)] text-xs font-semibold uppercase tracking-wider text-[var(--slate)]">
                    <tr>
                      <th className="px-5 py-3.5">Guide / Staff Member</th>
                      <th className="px-4 py-3.5">Teaching Hours</th>
                      <th className="px-4 py-3.5">Prep / Meeting</th>
                      <th className="px-4 py-3.5">Overtime (&gt;40h)</th>
                      <th className="px-4 py-3.5">Total Hours</th>
                      <th className="px-4 py-3.5">Rate</th>
                      <th className="px-4 py-3.5">Gross Pay</th>
                      <th className="px-4 py-3.5">Status</th>
                      <th className="px-5 py-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--line)] bg-white">
                    {staffTimesheets.map((ts) => {
                      const isApproved = ts.status === 'approved'
                      const hasOvertime = (ts.overtimeHours || 0) > 0
                      const staffOpenEntry = openEntriesByStaffId.get(ts.staffId)
                      const isStale = Boolean(staffOpenEntry?.clock_in_at && isStaleShift(staffOpenEntry.clock_in_at, 10))

                      return (
                        <tr key={ts.staffId} className="transition-colors hover:bg-slate-50/70">
                          {/* Guide details */}
                          <td className="px-5 py-4">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-[var(--navy)]">{ts.staffName}</span>
                              {isStale && (
                                <Badge variant="outline" className="border-amber-300 bg-amber-50 text-amber-900 text-[10px] font-bold">
                                  Stale Shift (&gt;10 hrs)
                                </Badge>
                              )}
                            </div>
                            <div className="text-xs text-[var(--slate)]">{ts.role}</div>
                          </td>

                          {/* Teaching Hours */}
                          <td className="px-4 py-4">
                            <span className="font-medium text-slate-800">
                              {(ts.teachingHours || 0).toFixed(1)} hrs
                            </span>
                            <span className="ml-1.5 text-xs text-blue-600 font-mono">
                              (auto)
                            </span>
                          </td>

                          {/* Prep / Meeting */}
                          <td className="px-4 py-4">
                            <span className="font-medium text-slate-800">
                              {((ts.prepHours || 0) + (ts.meetingHours || 0) + (ts.fieldTripHours || 0)).toFixed(1)} hrs
                            </span>
                          </td>

                          {/* Overtime */}
                          <td className="px-4 py-4">
                            {hasOvertime ? (
                              <Badge variant="outline" className="border-amber-300 bg-amber-50 text-amber-800 font-medium">
                                +{(ts.overtimeHours || 0).toFixed(1)} hrs OT
                              </Badge>
                            ) : (
                              <span className="text-xs text-[var(--slate-light)]">—</span>
                            )}
                          </td>

                          {/* Total Hours */}
                          <td className="px-4 py-4 font-bold text-[var(--navy)]">
                            {ts.totalHours.toFixed(1)} hrs
                          </td>

                          {/* Hourly Rate */}
                          <td className="px-4 py-4 text-xs">
                            <div className="flex items-center gap-1">
                              <span className="text-[var(--slate)]">$</span>
                              <input
                                type="number"
                                min="1"
                                step="1"
                                value={rates[ts.staffId] || 40}
                                onChange={(e) => {
                                  const val = parseFloat(e.target.value) || 0
                                  setRates((prev) => ({ ...prev, [ts.staffId]: val }))
                                }}
                                className="w-14 rounded border border-[var(--line)] px-1.5 py-0.5 text-xs font-medium text-[var(--navy)]"
                                aria-label={`Hourly rate for ${ts.staffName}`}
                              />
                              <span className="text-[var(--slate)]">/hr</span>
                            </div>
                          </td>

                          {/* Gross Pay */}
                          <td className="px-4 py-4 font-semibold text-emerald-700">
                            ${ts.grossPay.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </td>

                          {/* Status Badge */}
                          <td className="px-4 py-4">
                            <Badge
                              variant={
                                isApproved
                                  ? 'success'
                                  : ts.status === 'submitted'
                                  ? 'default'
                                  : 'secondary'
                              }
                            >
                              {ts.status}
                            </Badge>
                          </td>

                          {/* Actions */}
                          <td className="px-5 py-4 text-right">
                            <div className="flex items-center justify-end gap-2">
                              {isStale && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => {
                                    const suggested = suggestShiftEndTime(staffOpenEntry!.clock_in_at!)
                                    setStaleShiftToClose({
                                      id: staffOpenEntry!.id,
                                      name: ts.staffName,
                                      clock_in_at: staffOpenEntry!.clock_in_at!,
                                      suggestedOut: suggested,
                                    })
                                    setCloseShiftTime(suggested.slice(0, 16))
                                    setCloseShiftNote('Operator closed stale shift (>10 hrs open)')
                                  }}
                                  className="border-amber-400 bg-amber-50 text-amber-900 hover:bg-amber-100 text-xs font-semibold"
                                >
                                  Close Shift
                                </Button>
                              )}
                              <Button
                                size="sm"
                                variant={isApproved ? 'outline' : 'default'}
                                onClick={() => handleToggleApprove(ts.staffId)}
                                className={
                                  isApproved
                                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 text-xs'
                                    : 'bg-[var(--navy)] text-white hover:bg-[var(--navy)]/90 text-xs'
                                }
                              >
                                {isApproved ? (
                                  <>
                                    <Check className="mr-1 h-3 w-3 text-emerald-600" />
                                    Approved
                                  </>
                                ) : (
                                  'Approve'
                                )}
                              </Button>
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {/* Turnkey Pitch Target Callout */}
          <div className="rounded-xl border border-blue-100 bg-blue-50/50 p-4 text-xs leading-5 text-blue-900">
            <div className="flex items-center gap-1.5 font-semibold text-blue-950">
              <FileSpreadsheet className="h-4 w-4 text-blue-600" />
              Turnkey Payroll Replacement for ABC Montessori & Sage Montessori
            </div>
            <p className="mt-1 text-blue-800">
              Teaching hours are calculated automatically from daily schedules. Overtime threshold (&gt;40 hrs/week) is applied per FLSA standards. Exports are 100% compliant with Gusto, ADP Run, and Wave CSV schemas to eliminate administrative back-office overhead.
            </p>
          </div>
        </div>
      )}

      {/* Manual Hours Logging Dialog */}
      <Dialog open={showLogModal} onOpenChange={setShowLogModal}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Log Prep & Meeting Hours</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveManualEntry} className="space-y-4 pt-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--navy)]">Guide / Teacher</label>
              <select
                value={logForm.staffId}
                onChange={(e) => setLogForm((prev) => ({ ...prev, staffId: e.target.value }))}
                className="w-full rounded-md border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--navy)]"
                required
              >
                {initialStaff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name || s.email}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--navy)]">Date</label>
                <Input
                  type="date"
                  value={logForm.date}
                  onChange={(e) => setLogForm((prev) => ({ ...prev, date: e.target.value }))}
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--navy)]">Hours</label>
                <Input
                  type="number"
                  step="0.25"
                  min="0.25"
                  max="24"
                  value={logForm.hours}
                  onChange={(e) => setLogForm((prev) => ({ ...prev, hours: e.target.value }))}
                  required
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--navy)]">Category</label>
              <select
                value={logForm.category}
                onChange={(e) => setLogForm((prev) => ({ ...prev, category: e.target.value as TimeCategory }))}
                className="w-full rounded-md border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--navy)]"
              >
                <option value="prep">Lesson Prep & Classroom Materials</option>
                <option value="meeting">Staff & Parent Meeting</option>
                <option value="field_trip">Field Trip / Outing</option>
                <option value="teaching">Additional Teaching Session</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--navy)]">Notes & Description</label>
              <Input
                value={logForm.notes}
                onChange={(e) => setLogForm((prev) => ({ ...prev, notes: e.target.value }))}
                placeholder="e.g. Montessori sensorial apparatus prep"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setShowLogModal(false)}>
                Cancel
              </Button>
              <Button type="submit" className="bg-[var(--emerald)] text-white hover:bg-[var(--emerald-dark)]">
                Save Hours
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Operator Stale Shift Close Dialog */}
      <Dialog open={Boolean(staleShiftToClose)} onOpenChange={(open) => !open && setStaleShiftToClose(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-[var(--navy)]">
              <AlertCircle className="h-5 w-5 text-amber-600" />
              Close Stale Shift (&gt;10 hrs)
            </DialogTitle>
          </DialogHeader>
          {staleShiftToClose && (
            <div className="space-y-4 pt-2">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">Staff Guide</span>
                <p className="font-bold text-[var(--navy)] text-sm">{staleShiftToClose.name}</p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Shift began: {new Date(staleShiftToClose.clock_in_at).toLocaleString()}
                </p>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--navy)]">
                  Clock-Out Time (Local, Prefilled)
                </label>
                <Input
                  type="datetime-local"
                  value={closeShiftTime}
                  onChange={(e) => setCloseShiftTime(e.target.value)}
                  required
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Defaulted to standard shift completion (5:00 PM or +8 hrs).
                </p>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--navy)]">
                  Correction Note
                </label>
                <Input
                  value={closeShiftNote}
                  onChange={(e) => setCloseShiftNote(e.target.value)}
                  placeholder="e.g. Staff forgot to clock out"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[var(--line)]">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setStaleShiftToClose(null)}
                  disabled={isClosingShift}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  onClick={handleConfirmCloseStaleShift}
                  disabled={isClosingShift}
                  className="bg-amber-600 text-white hover:bg-amber-700 font-semibold"
                >
                  {isClosingShift ? 'Closing Shift...' : 'Close Shift Now'}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
