'use client'

import { useState, useMemo } from 'react'
import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import {
  UsersRound,
  Clock,
  ChevronLeft,
  ChevronRight,
  MoreHorizontal,
  Check,
  AlertCircle,
  Briefcase,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import StaffClient from './StaffClient'
import TimesheetRow from './TimesheetRow'
import StaffHoursReportDialog from './StaffHoursReportDialog'
import type { SchoolArchetype } from '@/lib/modules'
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
import {
  buildSummaryLine,
  countUnapproved,
  deriveRowFlags,
  formatHours,
  formatPeriodLabel,
  shiftReferenceDate,
  sortFlaggedFirst,
} from '@/lib/timesheet-view'
import {
  TIMESHEETS_PROGRAM_OPTIONS,
  type TimesheetsProgramFilter,
  getStaffProgram,
} from '@/lib/program-finance'

const periodOptions: Array<{ value: PayPeriodType; label: string }> = [
  { value: 'current_week', label: 'Current week' },
  { value: 'last_week', label: 'Last week' },
  { value: 'biweekly', label: 'Bi-weekly' },
  { value: 'monthly', label: 'Monthly' },
]

const timesheetMenuItemClass = 'cursor-pointer rounded-md px-3 py-2 text-sm text-[var(--navy)] outline-none data-[highlighted]:bg-[var(--bg-soft)]'

interface StaffTimesheetsClientProps {
  schoolModel?: SchoolArchetype
  initialStaff: StaffMember[]
  classNames?: Record<string, string[]>
  initialSessions?: SessionRecord[]
  initialOpenEntries?: Array<{ id: string; staff_member_id?: string; clock_in_at?: string; clock_out_at?: string | null }>
  compact?: boolean
  defaultTab?: 'roster' | 'timesheets'
  linkedRecordId?: string
  schoolTimeZone?: string
  isTeacher?: boolean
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
  linkedRecordId,
  schoolModel = 'custom',
  schoolTimeZone = 'America/New_York',
  isTeacher = false,
}: StaffTimesheetsClientProps) {
  const [showHoursReport, setShowHoursReport] = useState(false)
  const [activeTab, setActiveTab] = useState<'roster' | 'timesheets'>(defaultTab)
  const [selectedProgram, setSelectedProgram] = useState<TimesheetsProgramFilter>('All Programs')
  const [payPeriod, setPayPeriod] = useState<PayPeriodType>('current_week')
  const [anchorDate, setAnchorDate] = useState(() => new Date())
  const [expandedId, setExpandedId] = useState<string | null>(null)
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

  const periodRange = useMemo(() => getPayPeriodRange(payPeriod, anchorDate), [payPeriod, anchorDate])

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
      `Synced ${syncedEntries.length} teaching sessions (${totalSyncedHours.toFixed(1)} hrs) from schedule for ${periodRange.label}.`
    )
    setTimeout(() => setNotice(''), 6000)
  }

  const shiftPeriod = (direction: -1 | 1) => {
    setAnchorDate((prev) => shiftReferenceDate(payPeriod, prev, direction))
  }

  const openStaleShiftDialog = (id: string, name: string, clockInAt: string) => {
    const suggested = suggestShiftEndTime(clockInAt)
    setStaleShiftToClose({ id, name, clock_in_at: clockInAt, suggestedOut: suggested })
    setCloseShiftTime(suggested.slice(0, 16))
    setCloseShiftNote('Operator closed stale shift (>10 hrs open)')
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
    setNotice(`Added ${newEntry.hours} hrs of ${newEntry.category} for ${newEntry.staffName}.`)
    setTimeout(() => setNotice(''), 5000)
  }

  // Program staff counts and filtering
  const programStaffCounts = useMemo(() => {
    const counts: Record<TimesheetsProgramFilter, number> = {
      'All Programs': initialStaff.length,
      'Farm & Forest': 0,
      'Wild Willow': 0,
      'Little Willows': 0,
    }
    for (const member of initialStaff) {
      const prog = getStaffProgram(member.name || member.email)
      if (prog && prog in counts) {
        counts[prog]++
      }
    }
    return counts
  }, [initialStaff])

  const filteredStaff = useMemo(() => {
    if (selectedProgram === 'All Programs') return initialStaff
    return initialStaff.filter((member) => {
      const prog = getStaffProgram(member.name || member.email)
      return prog === selectedProgram
    })
  }, [initialStaff, selectedProgram])

  // Computed timesheets for all staff in the selected period and program
  const staffTimesheets = useMemo(() => {
    return filteredStaff.map((member) => {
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
  }, [filteredStaff, timeEntries, periodRange, rates, statuses])

  const unapprovedCount = useMemo(() => countUnapproved(staffTimesheets), [staffTimesheets])
  const summaryLine = useMemo(() => buildSummaryLine(staffTimesheets), [staffTimesheets])
  const totalFilteredHours = useMemo(
    () => staffTimesheets.reduce((sum, t) => sum + (t.totalHours || 0), 0),
    [staffTimesheets],
  )
  const periodLabel = formatPeriodLabel(periodRange.start, periodRange.end)

  // Approve all staff timesheets for this period
  const handleApproveAll = () => {
    const updated: Record<string, TimesheetStatus> = { ...statuses }
    for (const ts of staffTimesheets) {
      if (ts.status !== 'exported') updated[ts.staffId] = 'approved'
    }
    setStatuses(updated)
    setNotice(`Approved ${unapprovedCount} ${unapprovedCount === 1 ? 'timesheet' : 'timesheets'} for ${periodLabel}. Ready for payroll export.`)
    setTimeout(() => setNotice(''), 6000)
  }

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

  const entriesByStaff = useMemo(() => {
    const map = new Map<string, TimeEntry[]>()
    for (const entry of timeEntries) {
      if (entry.date < periodRange.start || entry.date > periodRange.end) continue
      const list = map.get(entry.staffId) || []
      list.push(entry)
      map.set(entry.staffId, list)
    }
    for (const list of map.values()) list.sort((a, b) => a.date.localeCompare(b.date))
    return map
  }, [timeEntries, periodRange])

  // Row view model: flags derived per staff member, flagged rows first
  const rows = useMemo(() => {
    const built = staffTimesheets.map((ts) => {
      const openEntry = openEntriesByStaffId.get(ts.staffId)
      const hasOpenShift = Boolean(openEntry)
      const stale = Boolean(openEntry?.clock_in_at && isStaleShift(openEntry.clock_in_at, 10))
      const flags = deriveRowFlags({
        overtimeHours: ts.overtimeHours,
        hasOpenShift,
        isStaleShift: stale,
      })
      return { ts, flags, openEntry }
    })
    return sortFlaggedFirst(built, (row) => row.flags.length)
  }, [staffTimesheets, openEntriesByStaffId])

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
        setNotice(data.error || 'Could not close the shift. Try again.')
        setIsClosingShift(false)
        return
      }

      setOpenEntries((prev) => prev.filter((e) => e.id !== staleShiftToClose.id))
      setNotice(`Closed stale shift for ${staleShiftToClose.name}. Shift finalized at ${new Date(clockOutIso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.`)
      setStaleShiftToClose(null)
      setTimeout(() => setNotice(''), 6000)
    } catch {
      setNotice('Could not reach the server. Check your connection and try again.')
    } finally {
      setIsClosingShift(false)
    }
  }

  // CSV Export Handlers
  const handleExportGusto = () => {
    const csv = exportGustoPayrollCsv(staffTimesheets)
    triggerCsvDownload(`gusto-payroll-${periodRange.start}-to-${periodRange.end}.csv`, csv)
    setExportNotice('Gusto Payroll CSV downloaded successfully.')
    setTimeout(() => setExportNotice(''), 5000)
  }

  const handleExportAdp = () => {
    const csv = exportAdpPayrollCsv(staffTimesheets, {
      companyCode: 'MICROCAMPUS',
      batchId: `BATCH-${periodRange.end.replace(/-/g, '')}`,
    })
    triggerCsvDownload(`adp-run-payroll-${periodRange.start}-to-${periodRange.end}.csv`, csv)
    setExportNotice('ADP Run Payroll CSV downloaded successfully.')
    setTimeout(() => setExportNotice(''), 5000)
  }

  const handleExportWave = () => {
    const csv = exportWavePayrollCsv(staffTimesheets)
    triggerCsvDownload(`wave-payroll-${periodRange.start}-to-${periodRange.end}.csv`, csv)
    setExportNotice('Wave / Sage Payroll CSV downloaded successfully.')
    setTimeout(() => setExportNotice(''), 5000)
  }

  // If in compact mode, render StaffClient directly
  if (compact) {
    return <StaffClient compact={compact} initialStaff={initialStaff} classNames={classNames} linkedRecordId={linkedRecordId} schoolModel={schoolModel} />
  }

  return (
    <div className="space-y-6">
      {/* Top Tab Bar Navigation */}
      {!isTeacher && (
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
              Timesheets
            </button>
          </div>
        </div>
      )}

      {activeTab === 'roster' ? (
        <div className="-mt-6">
          <StaffClient compact={false} initialStaff={initialStaff} classNames={classNames} linkedRecordId={linkedRecordId} schoolModel={schoolModel} />
        </div>
      ) : (
        <div className="mx-auto max-w-3xl space-y-4 px-4 pb-8 md:px-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-2xl font-bold text-[var(--navy)]">Timesheets</h1>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => shiftPeriod(-1)}
                  aria-label="Previous pay period"
                  className="rounded-md p-1.5 text-[var(--slate)] hover:bg-slate-100 hover:text-[var(--navy)]"
                >
                  <ChevronLeft aria-hidden="true" className="h-4 w-4" />
                </button>
                <DropdownMenu.Root>
                  <DropdownMenu.Trigger asChild>
                    <button
                      type="button"
                      aria-label={`Pay period ${periodLabel}. Change period type`}
                      className="rounded-md px-2 py-1 text-sm font-semibold text-[var(--navy)] hover:bg-slate-100"
                    >
                      <time dateTime={periodRange.start}>{periodLabel}</time>
                    </button>
                  </DropdownMenu.Trigger>
                  <DropdownMenu.Portal>
                    <DropdownMenu.Content
                      align="center"
                      sideOffset={4}
                      className="z-50 min-w-44 rounded-[12px] border border-[var(--line)] bg-white p-1 shadow-[var(--shadow-hover)]"
                    >
                      <DropdownMenu.RadioGroup
                        value={payPeriod}
                        onValueChange={(value) => {
                          setPayPeriod(value as PayPeriodType)
                          setAnchorDate(new Date())
                        }}
                      >
                        {periodOptions.map((option) => (
                          <DropdownMenu.RadioItem key={option.value} value={option.value} className={timesheetMenuItemClass}>
                            <span className="inline-block w-5">
                              <DropdownMenu.ItemIndicator>
                                <Check aria-hidden="true" className="h-3.5 w-3.5 text-[var(--emerald-dark)]" />
                              </DropdownMenu.ItemIndicator>
                            </span>
                            {option.label}
                          </DropdownMenu.RadioItem>
                        ))}
                      </DropdownMenu.RadioGroup>
                    </DropdownMenu.Content>
                  </DropdownMenu.Portal>
                </DropdownMenu.Root>
                <button
                  type="button"
                  onClick={() => shiftPeriod(1)}
                  aria-label="Next pay period"
                  className="rounded-md p-1.5 text-[var(--slate)] hover:bg-slate-100 hover:text-[var(--navy)]"
                >
                  <ChevronRight aria-hidden="true" className="h-4 w-4" />
                </button>
              </div>

              {!isTeacher && unapprovedCount > 0 && (
                <Button type="button" onClick={handleApproveAll}>
                  Approve all ({unapprovedCount})
                </Button>
              )}

              <DropdownMenu.Root>
                <DropdownMenu.Trigger asChild>
                  <button
                    type="button"
                    aria-label="More actions"
                    className="rounded-md p-2 text-[var(--slate)] hover:bg-slate-100 hover:text-[var(--navy)]"
                  >
                    <MoreHorizontal aria-hidden="true" className="h-5 w-5" />
                  </button>
                </DropdownMenu.Trigger>
                <DropdownMenu.Portal>
                  <DropdownMenu.Content
                    align="end"
                    sideOffset={4}
                    className="z-50 min-w-52 rounded-[12px] border border-[var(--line)] bg-white p-1 shadow-[var(--shadow-hover)]"
                  >
                    <DropdownMenu.Item className={timesheetMenuItemClass} onSelect={() => setShowHoursReport(true)}>
                      Hours report
                    </DropdownMenu.Item>
                    <DropdownMenu.Item className={timesheetMenuItemClass} onSelect={handleSyncSessions}>
                      Sync hours from sessions
                    </DropdownMenu.Item>
                    {!isTeacher && (
                      <>
                        <DropdownMenu.Separator className="my-1 h-px bg-[var(--line)]" />
                        <DropdownMenu.Group aria-label="Export CSV">
                          <DropdownMenu.Label className="px-3 py-1 text-xs font-semibold text-[var(--slate)]">
                            Export CSV
                          </DropdownMenu.Label>
                          <DropdownMenu.Item className={timesheetMenuItemClass} onSelect={handleExportGusto}>
                            Gusto
                          </DropdownMenu.Item>
                          <DropdownMenu.Item className={timesheetMenuItemClass} onSelect={handleExportAdp}>
                            ADP Run
                          </DropdownMenu.Item>
                          <DropdownMenu.Item className={timesheetMenuItemClass} onSelect={handleExportWave}>
                            Wave
                          </DropdownMenu.Item>
                        </DropdownMenu.Group>
                      </>
                    )}
                  </DropdownMenu.Content>
                </DropdownMenu.Portal>
              </DropdownMenu.Root>
            </div>
          </div>

          {/* Program filter pill bar */}
          <div className="flex flex-wrap items-center gap-2" data-testid="timesheets-program-filter">
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--slate)] mr-1">
              Program:
            </span>
            {TIMESHEETS_PROGRAM_OPTIONS.map((prog) => {
              const isSelected = selectedProgram === prog
              const count = programStaffCounts[prog]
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

          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <p className="text-sm text-[var(--slate)]">{summaryLine} · {formatHours(totalFilteredHours)}</p>
            <button
              type="button"
              onClick={() => setShowLogModal(true)}
              className="text-sm font-medium text-[var(--slate)] hover:text-[var(--navy)]"
            >
              + Log hours
            </button>
          </div>

          {!isTeacher && audit.hasOpenShifts && (
            <p role="status" className="text-sm text-amber-800">
              {audit.openShiftsCount} {audit.openShiftsCount === 1 ? 'guide is' : 'guides are'} still clocked in. Check
              open shifts before you approve.
            </p>
          )}

          {/* Feedback Notices */}
          {notice && (
            <div role="status" className="rounded-lg border border-[var(--line)] bg-[var(--bg-soft)] p-3 text-sm text-[var(--navy)]">
              {notice}
            </div>
          )}
          {exportNotice && (
            <div role="status" className="rounded-lg border border-[var(--line)] bg-[var(--bg-soft)] p-3 text-sm text-[var(--navy)]">
              {exportNotice}
            </div>
          )}

          {filteredStaff.length === 0 ? (
            <Card>
              <CardContent className="p-10 text-center">
                <Briefcase className="mx-auto h-10 w-10 text-[var(--slate-light)]" />
                <h2 className="mt-4 text-lg font-bold text-[var(--navy)]">No staff members found</h2>
                <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-[var(--slate)]">
                  {selectedProgram !== 'All Programs'
                    ? `No staff members are assigned to ${selectedProgram}.`
                    : 'Add teachers in the Staff Roster tab to track scheduled teaching sessions, log prep hours, and export payroll.'}
                </p>
                {selectedProgram !== 'All Programs' ? (
                  <Button className="mt-5" variant="outline" onClick={() => setSelectedProgram('All Programs')}>
                    View All Programs
                  </Button>
                ) : !isTeacher ? (
                  <Button className="mt-5" onClick={() => setActiveTab('roster')}>
                    Go to Staff Roster
                  </Button>
                ) : null}
              </CardContent>
            </Card>
          ) : (
            <Card className="overflow-hidden border-[var(--line)] shadow-sm">
              <div className="hidden grid-cols-[1fr_11rem_8rem] gap-x-4 border-b border-[var(--line)] px-4 py-2 text-xs font-medium text-[var(--slate)] sm:grid">
                <span className="pl-6">Name</span>
                <span>Hours · Pay</span>
                <span>Status</span>
              </div>
              <ul>
                {rows.map(({ ts, flags, openEntry }) => (
                  <TimesheetRow
                    key={ts.staffId}
                    timesheet={ts}
                    flags={flags}
                    entries={entriesByStaff.get(ts.staffId) || []}
                    rate={rates[ts.staffId] || 40}
                    expanded={expandedId === ts.staffId}
                    onToggle={() => setExpandedId((prev) => (prev === ts.staffId ? null : ts.staffId))}
                    onRateChange={(rate) => setRates((prev) => ({ ...prev, [ts.staffId]: rate }))}
                    onToggleApprove={() => handleToggleApprove(ts.staffId)}
                    onFix={
                      flags.some((f) => f.key === 'no_clock_out') && openEntry?.clock_in_at
                        ? () => openStaleShiftDialog(openEntry.id, ts.staffName, openEntry.clock_in_at!)
                        : undefined
                    }
                  />
                ))}
              </ul>
            </Card>
          )}
        </div>
      )}

      {/* Manual Hours Logging Dialog */}
      <Dialog open={showLogModal} onOpenChange={setShowLogModal}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Log hours</DialogTitle>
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
      {showHoursReport && (
        <StaffHoursReportDialog
          open
          onOpenChange={setShowHoursReport}
          initialFrom={periodRange.start}
          initialTo={periodRange.end}
          timeZone={schoolTimeZone}
        />
      )}
    </div>
  )
}
