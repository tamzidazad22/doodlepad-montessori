'use client'

import { useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import Link from 'next/link'
import {
  Check,
  ChevronLeft,
  Copy,
  HandCoins,
  Plus,
  ReceiptText,
  X,
} from 'lucide-react'
import type { Program } from '@/lib/classes'
import {
  AID_TIERS,
  calculateProgramFinance,
  formatProgramMoney,
  type AidTier,
  type ProgramFinanceRecord,
} from '@/lib/program-finance'

interface Props {
  schoolId: string
  schoolName: string
  programs: Program[]
  canManageDeposits: boolean
  canManageAid: boolean
}

interface RecordDraft {
  learnerName: string
  householdName: string
  programId: string
  tuition: string
  depositAmount: string
}

const emptyDraft = (programs: Program[]): RecordDraft => ({
  learnerName: '',
  householdName: '',
  programId: programs[0]?.id || '',
  tuition: '',
  depositAmount: '14',
})

const makeId = (prefix: string) =>
  `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

export default function ProgramsFinanceClient({
  schoolId,
  schoolName,
  programs,
  canManageDeposits,
  canManageAid,
}: Props) {
  const [records, setRecords] = useState<ProgramFinanceRecord[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [showAddRecord, setShowAddRecord] = useState(false)
  const [draft, setDraft] = useState<RecordDraft>(() => emptyDraft(programs))
  const [formError, setFormError] = useState('')
  const [hourlyRate, setHourlyRate] = useState(10)
  const [workDate, setWorkDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [workHours, setWorkHours] = useState('')
  const [workDescription, setWorkDescription] = useState('')
  const [workError, setWorkError] = useState('')
  const [copiedId, setCopiedId] = useState<string | null>(null)

  const selectedRecord = records.find((record) => record.id === selectedId) || null

  const totals = useMemo(
    () =>
      records.reduce(
        (sum, record) => {
          const detail = calculateProgramFinance(record, hourlyRate)
          sum.balance += detail.balanceDue
          sum.deposits += detail.depositCredit
          sum.aidAndCredits += detail.aidAmount + detail.workTradeCredit
          return sum
        },
        { balance: 0, deposits: 0, aidAndCredits: 0 },
      ),
    [hourlyRate, records],
  )

  const selectedSummary = selectedRecord
    ? calculateProgramFinance(selectedRecord, hourlyRate)
    : null

  const programName = (programId: string) =>
    programs.find((program) => program.id === programId)?.name || 'Program'

  const updateRecord = (
    recordId: string,
    patch: Partial<ProgramFinanceRecord>,
  ) => {
    setRecords((current) =>
      current.map((record) => (record.id === recordId ? { ...record, ...patch } : record)),
    )
  }

  const addRecord = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const tuition = Number(draft.tuition)
    const depositAmount = Number(draft.depositAmount)

    if (!draft.learnerName.trim() || !draft.householdName.trim() || !draft.programId) {
      setFormError('Add the learner, household, and program.')
      return
    }
    if (!Number.isFinite(tuition) || tuition < 0) {
      setFormError('Enter a valid tuition amount.')
      return
    }
    if (canManageDeposits && (!Number.isFinite(depositAmount) || depositAmount < 0)) {
      setFormError('Enter a valid deposit amount.')
      return
    }

    const record: ProgramFinanceRecord = {
      id: makeId('finance'),
      learnerName: draft.learnerName.trim(),
      householdName: draft.householdName.trim(),
      programId: draft.programId,
      tuition,
      depositAmount: canManageDeposits ? depositAmount : 0,
      depositStatus: 'pending',
      paymentLink: '',
      aidTier: 'none',
      workTradeEntries: [],
    }

    setRecords((current) => [record, ...current])
    setSelectedId(record.id)
    setDraft(emptyDraft(programs))
    setFormError('')
    setShowAddRecord(false)
  }

  const addWorkTrade = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!selectedRecord) return
    const hours = Number(workHours)
    if (!workDate || !workDescription.trim() || !Number.isFinite(hours) || hours <= 0) {
      setWorkError('Add the date, completed work, and volunteer hours.')
      return
    }

    updateRecord(selectedRecord.id, {
      workTradeEntries: [
        ...selectedRecord.workTradeEntries,
        {
          id: makeId('work'),
          date: workDate,
          description: workDescription.trim(),
          hours,
        },
      ],
    })
    setWorkHours('')
    setWorkDescription('')
    setWorkError('')
  }

  const copyPaymentLink = async (record: ProgramFinanceRecord) => {
    if (!record.paymentLink) return
    try {
      await navigator.clipboard.writeText(record.paymentLink)
      setCopiedId(record.id)
      window.setTimeout(() => setCopiedId(null), 1800)
    } catch {
      setCopiedId(null)
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-7 pb-12">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <Link
            href="/programs"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 transition-colors hover:text-[var(--navy)]"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Campus programs
          </Link>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--navy)]">
            Deposits & Aid
          </h1>
          <p className="max-w-2xl text-sm text-[var(--slate)]">
            Track seat deposits, volunteer credits, and tuition awards for {schoolName}.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAddRecord(true)}
          disabled={programs.length === 0}
          className="inline-flex items-center justify-center gap-2 rounded-[7px] bg-[var(--navy)] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[var(--navy-hover)] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Plus className="h-4 w-4" />
          Add finance record
        </button>
      </header>

      <div className="grid gap-3 sm:grid-cols-3">
        {[
          ['Outstanding balance', formatProgramMoney(totals.balance)],
          ['Deposits collected', formatProgramMoney(totals.deposits)],
          ['Aid & work-trade', formatProgramMoney(totals.aidAndCredits)],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl border border-[var(--line)] bg-white p-5 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">{label}</p>
            <p className="mt-2 text-2xl font-bold tracking-tight text-[var(--navy)]">{value}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.35fr)]">
        <section className="overflow-hidden rounded-xl border border-[var(--line)] bg-white shadow-sm">
          <div className="border-b border-slate-100 px-5 py-4">
            <h2 className="text-sm font-bold text-[var(--navy)]">Enrollment finances</h2>
            <p className="mt-1 text-xs text-slate-500">Select a learner to manage their balance.</p>
          </div>

          {records.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <ReceiptText className="mx-auto h-6 w-6 text-slate-300" />
              <p className="mt-3 text-sm font-semibold text-[var(--navy)]">No finance records yet</p>
              <p className="mx-auto mt-1 max-w-xs text-xs leading-5 text-slate-500">
                Add an enrolled learner to begin tracking their deposit and tuition balance.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {records.map((record) => {
                const detail = calculateProgramFinance(record, hourlyRate)
                const active = record.id === selectedId
                return (
                  <button
                    key={record.id}
                    type="button"
                    onClick={() => setSelectedId(record.id)}
                    className={`w-full px-5 py-4 text-left transition-colors ${
                      active ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[var(--navy)]">
                          {record.learnerName}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-slate-500">
                          {programName(record.programId)} · {record.householdName}
                        </p>
                      </div>
                      <p className="shrink-0 text-sm font-bold text-[var(--navy)]">
                        {formatProgramMoney(detail.balanceDue)}
                      </p>
                    </div>
                    {canManageDeposits && (
                      <span
                        className={`mt-2 inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                          record.depositStatus === 'paid'
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            : 'border-slate-200 bg-slate-50 text-slate-600'
                        }`}
                      >
                        Deposit {record.depositStatus}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          )}
        </section>

        <section className="min-w-0 rounded-xl border border-[var(--line)] bg-white shadow-sm">
          {!selectedRecord || !selectedSummary ? (
            <div className="flex min-h-80 items-center justify-center p-8 text-center">
              <div>
                <HandCoins className="mx-auto h-6 w-6 text-slate-300" />
                <p className="mt-3 text-sm font-semibold text-[var(--navy)]">Select a finance record</p>
                <p className="mt-1 text-xs text-slate-500">Deposit, aid, and credit details appear here.</p>
              </div>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              <div className="flex flex-col gap-4 px-6 py-5 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                    {programName(selectedRecord.programId)}
                  </p>
                  <h2 className="mt-1 text-lg font-bold text-[var(--navy)]">{selectedRecord.learnerName}</h2>
                  <p className="text-xs text-slate-500">{selectedRecord.householdName}</p>
                </div>
                <div className="text-left sm:text-right">
                  <p className="text-xs text-slate-500">Balance due</p>
                  <p className="text-xl font-bold text-[var(--navy)]">
                    {formatProgramMoney(selectedSummary.balanceDue)}
                  </p>
                </div>
              </div>

              {canManageDeposits && (
                <div className="space-y-4 px-6 py-5">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <h3 className="text-sm font-bold text-[var(--navy)]">Camp seat deposit</h3>
                      <p className="mt-1 text-xs text-slate-500">
                        {formatProgramMoney(selectedRecord.depositAmount)} · Non-refundable
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        updateRecord(selectedRecord.id, {
                          depositStatus: selectedRecord.depositStatus === 'paid' ? 'pending' : 'paid',
                        })
                      }
                      className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                        selectedRecord.depositStatus === 'paid'
                          ? 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                          : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                      }`}
                    >
                      {selectedRecord.depositStatus === 'paid' ? 'Mark pending' : 'Mark deposit paid'}
                    </button>
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="payment-link" className="text-xs font-semibold text-[var(--navy)]">
                      Payment link
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="payment-link"
                        type="url"
                        value={selectedRecord.paymentLink}
                        onChange={(event) =>
                          updateRecord(selectedRecord.id, { paymentLink: event.target.value })
                        }
                        placeholder={`https://payments.example/${schoolId.slice(0, 8)}`}
                        className="min-w-0 flex-1 rounded-[7px] border border-[var(--line)] px-3 py-2 text-sm text-[var(--navy)] outline-none transition focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                      />
                      <button
                        type="button"
                        disabled={!selectedRecord.paymentLink}
                        onClick={() => void copyPaymentLink(selectedRecord)}
                        className="inline-flex items-center gap-1.5 rounded-[7px] border border-[var(--line)] bg-slate-50 px-3 text-xs font-semibold text-[var(--navy)] hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {copiedId === selectedRecord.id ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        {copiedId === selectedRecord.id ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {canManageAid && (
                <>
                  <div className="space-y-4 px-6 py-5">
                    <div>
                      <h3 className="text-sm font-bold text-[var(--navy)]">Foundation & voucher aid</h3>
                      <p className="mt-1 text-xs text-slate-500">Apply one award tier to tuition.</p>
                    </div>
                    <select
                      aria-label="Financial aid tier"
                      value={selectedRecord.aidTier}
                      onChange={(event) =>
                        updateRecord(selectedRecord.id, { aidTier: event.target.value as AidTier })
                      }
                      className="w-full rounded-[7px] border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--navy)] outline-none transition focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                    >
                      {AID_TIERS.map((tier) => (
                        <option key={tier.value} value={tier.value}>
                          {tier.label} — {tier.description}
                        </option>
                      ))}
                    </select>
                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div className="rounded-lg bg-slate-50 p-3">
                        <p className="text-slate-500">Tuition</p>
                        <p className="mt-1 font-bold text-[var(--navy)]">
                          {formatProgramMoney(selectedRecord.tuition)}
                        </p>
                      </div>
                      <div className="rounded-lg bg-emerald-50 p-3">
                        <p className="text-emerald-700">Aid applied</p>
                        <p className="mt-1 font-bold text-emerald-800">
                          {formatProgramMoney(selectedSummary.aidAmount)}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-4 px-6 py-5">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                      <div>
                        <h3 className="text-sm font-bold text-[var(--navy)]">Work-trade volunteer credit</h3>
                        <p className="mt-1 text-xs text-slate-500">
                          {selectedSummary.volunteerHours} hours · {formatProgramMoney(selectedSummary.workTradeCredit)} invoice offset
                        </p>
                      </div>
                      <label className="flex items-center gap-2 text-xs font-medium text-slate-600">
                        Hourly credit
                        <span className="flex items-center rounded-[7px] border border-[var(--line)] bg-white px-2 py-1.5">
                          $
                          <input
                            aria-label="Work-trade hourly credit"
                            type="number"
                            min="0"
                            step="0.5"
                            value={hourlyRate}
                            onChange={(event) => setHourlyRate(Math.max(0, Number(event.target.value) || 0))}
                            className="w-14 bg-transparent text-right text-xs font-semibold text-[var(--navy)] outline-none"
                          />
                          /hr
                        </span>
                      </label>
                    </div>

                    <form onSubmit={addWorkTrade} className="grid gap-3 rounded-[7px] bg-slate-50 p-4 sm:grid-cols-2">
                      {workError && (
                        <p className="sm:col-span-2 text-xs font-medium text-red-700">{workError}</p>
                      )}
                      <input
                        aria-label="Volunteer date"
                        type="date"
                        value={workDate}
                        onChange={(event) => setWorkDate(event.target.value)}
                        className="rounded-[7px] border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--navy)] outline-none focus:border-emerald-500"
                      />
                      <input
                        aria-label="Volunteer hours"
                        type="number"
                        min="0.25"
                        step="0.25"
                        value={workHours}
                        onChange={(event) => setWorkHours(event.target.value)}
                        placeholder="Hours"
                        className="rounded-[7px] border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--navy)] outline-none focus:border-emerald-500"
                      />
                      <input
                        aria-label="Completed volunteer work"
                        value={workDescription}
                        onChange={(event) => setWorkDescription(event.target.value)}
                        placeholder="Completed work"
                        className="rounded-[7px] border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--navy)] outline-none focus:border-emerald-500 sm:col-span-2"
                      />
                      <button
                        type="submit"
                        className="rounded-[7px] bg-[var(--navy)] px-3 py-2 text-xs font-semibold text-white hover:bg-[var(--navy-hover)] sm:col-span-2"
                      >
                        Log volunteer credit
                      </button>
                    </form>

                    {selectedRecord.workTradeEntries.length > 0 && (
                      <div className="divide-y divide-slate-100 rounded-[7px] border border-[var(--line)]">
                        {selectedRecord.workTradeEntries.map((entry) => (
                          <div key={entry.id} className="flex items-center justify-between gap-4 px-3 py-2.5 text-xs">
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-[var(--navy)]">{entry.description}</p>
                              <p className="text-slate-500">{new Date(`${entry.date}T12:00:00`).toLocaleDateString()}</p>
                            </div>
                            <div className="shrink-0 text-right">
                              <p className="font-bold text-[var(--navy)]">{entry.hours} hr</p>
                              <p className="text-emerald-700">{formatProgramMoney(entry.hours * hourlyRate)}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}

              <div className="grid grid-cols-2 gap-4 bg-slate-50 px-6 py-4 text-xs sm:grid-cols-4">
                <div>
                  <p className="text-slate-500">Tuition</p>
                  <p className="mt-1 font-bold text-[var(--navy)]">{formatProgramMoney(selectedRecord.tuition)}</p>
                </div>
                <div>
                  <p className="text-slate-500">Deposit</p>
                  <p className="mt-1 font-bold text-[var(--navy)]">−{formatProgramMoney(selectedSummary.depositCredit)}</p>
                </div>
                <div>
                  <p className="text-slate-500">Aid & credit</p>
                  <p className="mt-1 font-bold text-[var(--navy)]">
                    −{formatProgramMoney(selectedSummary.aidAmount + selectedSummary.workTradeCredit)}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Balance due</p>
                  <p className="mt-1 font-bold text-[var(--navy)]">{formatProgramMoney(selectedSummary.balanceDue)}</p>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      <p className="text-center text-[11px] text-slate-400">
        Draft ledger for this session. Confirm adjustments before posting them to family billing.
      </p>

      {showAddRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/35 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-finance-title"
            className="w-full max-w-md rounded-xl border border-[var(--line)] bg-white shadow-xl"
          >
            <div className="flex items-start justify-between border-b border-slate-100 px-6 py-5">
              <div>
                <h2 id="add-finance-title" className="text-lg font-bold text-[var(--navy)]">
                  Add finance record
                </h2>
                <p className="mt-1 text-xs text-slate-500">Set the tuition and seat deposit for one learner.</p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddRecord(false)}
                aria-label="Close"
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={addRecord} className="space-y-4 px-6 py-5">
              {formError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {formError}
                </div>
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="space-y-1.5 text-xs font-semibold text-[var(--navy)]">
                  Learner
                  <input
                    value={draft.learnerName}
                    onChange={(event) => setDraft({ ...draft, learnerName: event.target.value })}
                    placeholder="Full name"
                    className="w-full rounded-[7px] border border-[var(--line)] px-3 py-2 text-sm font-normal outline-none focus:border-emerald-500"
                  />
                </label>
                <label className="space-y-1.5 text-xs font-semibold text-[var(--navy)]">
                  Household
                  <input
                    value={draft.householdName}
                    onChange={(event) => setDraft({ ...draft, householdName: event.target.value })}
                    placeholder="Family name"
                    className="w-full rounded-[7px] border border-[var(--line)] px-3 py-2 text-sm font-normal outline-none focus:border-emerald-500"
                  />
                </label>
              </div>
              <label className="block space-y-1.5 text-xs font-semibold text-[var(--navy)]">
                Program
                <select
                  value={draft.programId}
                  onChange={(event) => setDraft({ ...draft, programId: event.target.value })}
                  className="w-full rounded-[7px] border border-[var(--line)] bg-white px-3 py-2 text-sm font-normal outline-none focus:border-emerald-500"
                >
                  {programs.map((program) => (
                    <option key={program.id} value={program.id}>{program.name}</option>
                  ))}
                </select>
              </label>
              <div className={`grid gap-4 ${canManageDeposits ? 'sm:grid-cols-2' : ''}`}>
                <label className="space-y-1.5 text-xs font-semibold text-[var(--navy)]">
                  Tuition
                  <span className="flex items-center rounded-[7px] border border-[var(--line)] px-3">
                    <span className="text-sm font-normal text-slate-400">$</span>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={draft.tuition}
                      onChange={(event) => setDraft({ ...draft, tuition: event.target.value })}
                      placeholder="0.00"
                      className="w-full px-2 py-2 text-sm font-normal outline-none"
                    />
                  </span>
                </label>
                {canManageDeposits && (
                  <label className="space-y-1.5 text-xs font-semibold text-[var(--navy)]">
                    Non-refundable deposit
                    <span className="flex items-center rounded-[7px] border border-[var(--line)] px-3">
                      <span className="text-sm font-normal text-slate-400">$</span>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={draft.depositAmount}
                        onChange={(event) => setDraft({ ...draft, depositAmount: event.target.value })}
                        className="w-full px-2 py-2 text-sm font-normal outline-none"
                      />
                    </span>
                  </label>
                )}
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddRecord(false)}
                  className="rounded-[7px] border border-[var(--line)] px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-[7px] bg-[var(--navy)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[var(--navy-hover)]"
                >
                  Add record
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
