'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { getPayPeriodRange } from '@/lib/timesheets'
import { formatPeriodLabel } from '@/lib/timesheet-view'
import { schoolToday } from '@/lib/attendance-timeclock'
import type { StaffHoursReport } from '@/lib/staff-hours-report'

interface StaffHoursReportDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Current pay period shown on the Timesheets tab (yyyy-mm-dd). */
  initialFrom: string
  initialTo: string
  timeZone: string
}

type ReportResponse = { schoolName: string; timeZone: string; report: StaffHoursReport }

const shortcutClass =
  'rounded-md px-2 py-1 text-sm font-medium text-[var(--slate)] hover:bg-slate-100 hover:text-[var(--navy)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--emerald)]'

const printCss = `
@media print {
  body * { visibility: hidden !important; }
  .staff-hours-print, .staff-hours-print * { visibility: visible !important; }
  .staff-hours-print {
    position: absolute !important; left: 0 !important; top: 0 !important;
    transform: none !important; width: 100% !important; max-width: none !important;
    box-shadow: none !important; padding: 0 !important; background: #fff !important;
  }
}
`

function hoursText(value: number) {
  return value.toFixed(2)
}

export default function StaffHoursReportDialog({
  open,
  onOpenChange,
  initialFrom,
  initialTo,
  timeZone,
}: StaffHoursReportDialogProps) {
  const [range, setRange] = useState({ from: initialFrom, to: initialTo })
  const validRange = /^\d{4}-\d{2}-\d{2}$/.test(range.from) && /^\d{4}-\d{2}-\d{2}$/.test(range.to) && range.from <= range.to
  const requestKey = `${range.from}|${range.to}`
  const [result, setResult] = useState<{ key: string; data: ReportResponse | null; error: string }>({
    key: '',
    data: null,
    error: '',
  })

  useEffect(() => {
    if (!open || !validRange) return
    const controller = new AbortController()
    const params = new URLSearchParams({ kind: 'staff', format: 'json', from: range.from, to: range.to })
    fetch(`/api/attendance/export?${params}`, { signal: controller.signal })
      .then(async (res) => {
        const body = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(body?.error || 'Could not load the report.')
        setResult({ key: requestKey, data: body as ReportResponse, error: '' })
      })
      .catch((err) => {
        if (controller.signal.aborted) return
        setResult({ key: requestKey, data: null, error: err instanceof Error ? err.message : 'Could not load the report.' })
      })
    return () => controller.abort()
  }, [open, range.from, range.to, requestKey, validRange])

  const loading = validRange && result.key !== requestKey
  const data = result.key === requestKey ? result.data : null
  const error = result.key === requestKey ? result.error : ''
  const generatedOn = useMemo(
    () => new Intl.DateTimeFormat('en-US', { timeZone, dateStyle: 'medium' }).format(new Date()),
    [timeZone],
  )

  const applyShortcut = useCallback(
    (kind: 'this_week' | 'last_week' | 'this_month') => {
      const today = schoolToday(timeZone)
      if (kind === 'this_month') {
        setRange({ from: `${today.slice(0, 8)}01`, to: today })
        return
      }
      const r = getPayPeriodRange(kind === 'this_week' ? 'current_week' : 'last_week', today)
      setRange({ from: r.start, to: r.end })
    },
    [timeZone],
  )

  const download = (format: 'detail' | 'summary') => {
    const params = new URLSearchParams({ kind: 'staff', from: range.from, to: range.to })
    if (format === 'summary') params.set('format', 'summary')
    window.location.href = `/api/attendance/export?${params}`
  }

  const report = data?.report
  const label = useMemo(() => formatPeriodLabel(range.from, range.to), [range.from, range.to])
  const hasEntries = Boolean(report && report.people.length > 0)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <style>{printCss}</style>
      <DialogContent className="staff-hours-print max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Staff hours</DialogTitle>
          <DialogDescription className="text-sm text-[var(--slate)]">
            {data?.schoolName ? `${data.schoolName} · ` : ''}
            {label}
            <span className="hidden print:inline"> · Generated {generatedOn}</span>
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 print:hidden">
          <div className="flex flex-wrap items-center gap-1">
            <button type="button" className={shortcutClass} onClick={() => applyShortcut('this_week')}>
              This week
            </button>
            <button type="button" className={shortcutClass} onClick={() => applyShortcut('last_week')}>
              Last week
            </button>
            <button type="button" className={shortcutClass} onClick={() => applyShortcut('this_month')}>
              This month
            </button>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-sm text-[var(--slate)]">
              <span className="mb-1 block">From</span>
              <Input
                type="date"
                value={range.from}
                onChange={(e) => setRange((prev) => ({ ...prev, from: e.target.value }))}
                className="w-40"
              />
            </label>
            <label className="text-sm text-[var(--slate)]">
              <span className="mb-1 block">To</span>
              <Input
                type="date"
                value={range.to}
                onChange={(e) => setRange((prev) => ({ ...prev, to: e.target.value }))}
                className="w-40"
              />
            </label>
          </div>
          {!validRange && (
            <p role="alert" className="text-sm text-red-600">
              Choose a start date that is on or before the end date.
            </p>
          )}
        </div>

        <div className="mt-4 space-y-5" aria-live="polite" aria-busy={loading}>
          {error && (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          )}
          {loading && !report && <p className="text-sm text-[var(--slate)]">Loading</p>}

          {report && validRange && !error && (
            <>
              {hasEntries ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <caption className="sr-only">Hours worked by each staff member</caption>
                    <thead>
                      <tr className="border-b border-[var(--line)] text-left text-[var(--slate)]">
                        <th scope="col" className="py-2 pr-4 font-medium">Name</th>
                        <th scope="col" className="py-2 pr-4 text-right font-medium">Days</th>
                        <th scope="col" className="py-2 text-right font-medium">Hours</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.people.map((p) => (
                        <tr key={p.key} className="border-b border-[var(--line)] text-[var(--navy)]">
                          <th scope="row" className="py-2 pr-4 text-left font-medium">{p.name}</th>
                          <td className="py-2 pr-4 text-right tabular-nums">{p.days}</td>
                          <td className="py-2 text-right tabular-nums">{hoursText(p.hours)}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="font-semibold text-[var(--navy)]">
                        <th scope="row" className="py-2 pr-4 text-left">Total</th>
                        <td className="py-2 pr-4" />
                        <td className="py-2 text-right tabular-nums">{hoursText(report.totalHours)}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              ) : (
                <p className="text-sm text-[var(--slate)]">No clock-ins in this period.</p>
              )}

              {report.exceptions.length > 0 && (
                <section aria-labelledby="staff-hours-attention">
                  <h3 id="staff-hours-attention" className="mb-1 text-sm font-semibold text-[var(--navy)]">
                    Needs attention
                  </h3>
                  <ul className="divide-y divide-[var(--line)] text-sm text-[var(--navy)]">
                    {report.exceptions.map((ex, i) => (
                      <li key={`${ex.kind}-${ex.date}-${ex.name}-${i}`} className="flex flex-wrap justify-between gap-x-4 py-1.5">
                        <span>
                          {ex.name} · {formatPeriodLabel(ex.date, ex.date)}
                        </span>
                        <span className="text-[var(--slate)]">{ex.message}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </>
          )}
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-2 print:hidden">
          <Button type="button" onClick={() => download('detail')} disabled={!validRange || !hasEntries}>
            Download CSV
          </Button>
          <Button type="button" variant="secondary" onClick={() => download('summary')} disabled={!validRange || !hasEntries}>
            Download summary CSV
          </Button>
          <Button type="button" variant="secondary" onClick={() => window.print()} disabled={!hasEntries}>
            Print
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
