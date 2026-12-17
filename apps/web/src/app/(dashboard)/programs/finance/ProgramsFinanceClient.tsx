'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import Link from 'next/link'
import {
  Award,
  Check,
  ChevronLeft,
  Copy,
  Download,
  FileSpreadsheet,
  FileText,
  HandCoins,
  Paperclip,
  Pencil,
  Plus,
  ReceiptText,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react'
import type { Program } from '@/lib/classes'
import {
  AID_TIERS,
  calculateGrantReportSummary,
  calculateProgramFinance,
  EXTENDED_AID_TIERS,
  formatProgramMoney,
  generateGrantReportCsv,
  getGivingGardensSeedRecords,
  GRANT_COMPETENCY_OUTCOMES,
  matchGivingGardensProgramId,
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

export interface ProgramTuitionSchedule {
  id: string
  name: string
  cadence: string
  rate: string
  frequency: string
  description: string
  deposit: string
}

export const PROGRAM_TUITION_SCHEDULES: ProgramTuitionSchedule[] = [
  {
    id: 'farm-forest-3day',
    name: 'Farm & Forest Core (3-Day)',
    cadence: '3-Day Pod',
    rate: '$850.00',
    frequency: '/ mo',
    description: 'Elementary nature pod with seasonal homesteading, outdoor skills, and forest ecology.',
    deposit: '$14 deposit',
  },
  {
    id: 'farm-forest-5day',
    name: 'Farm & Forest Full Pod (5-Day)',
    cadence: '5-Day Full Pod',
    rate: '$1,250.00',
    frequency: '/ mo',
    description: 'Comprehensive weekly nature microschool cohort with multi-age academic and field discovery.',
    deposit: '$14 deposit',
  },
  {
    id: 'wild-willow-ms',
    name: 'Wild Willow Middle School',
    cadence: 'Middle School',
    rate: '$750.00',
    frequency: '/ mo',
    description: 'Hands-on land stewardship, permaculture, trail design, and adolescent project-based science.',
    deposit: '$14 deposit',
  },
  {
    id: 'little-willows-ec',
    name: 'Little Willows Early Childhood',
    cadence: 'Early Childhood',
    rate: '$650.00',
    frequency: '/ mo',
    description: 'Early childhood nature exploration with sensory motor play and caregiver accompaniment.',
    deposit: '$14 deposit',
  },
  {
    id: 'summer-camp-wk',
    name: 'Summer Nature Camp (Weekly)',
    cadence: 'Weekly Camp',
    rate: '$350.00',
    frequency: '/ wk',
    description: 'Weekly outdoor day camp cohorts featuring canoeing, soil lab, and wilderness shelter craft.',
    deposit: '$150 seat deposit',
  },
]



export default function ProgramsFinanceClient({
  schoolId,
  schoolName,
  programs,
  canManageDeposits,
  canManageAid,
}: Props) {
  const storageKey = `doodlepad_program_finance_${schoolId}`
  const tuitionStorageKey = `doodlepad_tuition_schedules_${schoolId}`
  const [activeTab, setActiveTab] = useState<'ledger' | 'grant_reports'>('ledger')
  const [records, setRecords] = useState<ProgramFinanceRecord[]>(() =>
    getGivingGardensSeedRecords(programs),
  )
  const [selectedId, setSelectedId] = useState<string | null>(() => {
    const initial = getGivingGardensSeedRecords(programs)
    return initial[0]?.id || null
  })
  const [tuitionSchedules, setTuitionSchedules] = useState<ProgramTuitionSchedule[]>(
    () => PROGRAM_TUITION_SCHEDULES,
  )
  const [showManageFeesModal, setShowManageFeesModal] = useState(false)
  const [editingSchedules, setEditingSchedules] = useState<ProgramTuitionSchedule[]>([])

  // Support localStorage caching or defaulting so the operator immediately sees active records
  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(storageKey)
      if (stored) {
        const parsed = JSON.parse(stored) as ProgramFinanceRecord[]
        if (Array.isArray(parsed) && parsed.length > 0) {
          setRecords(parsed)
          return
        }
      }
    } catch {
      // Fallback to initial seed records on storage error
    }
  }, [storageKey])

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(tuitionStorageKey)
      if (stored) {
        const parsed = JSON.parse(stored) as ProgramTuitionSchedule[]
        if (Array.isArray(parsed) && parsed.length > 0) {
          setTuitionSchedules(parsed)
        }
      }
    } catch {
      // Fallback to initial schedules on storage error
    }
  }, [tuitionStorageKey])

  useEffect(() => {
    try {
      if (records.length > 0) {
        window.localStorage.setItem(storageKey, JSON.stringify(records))
      }
    } catch {
      // Ignore storage write issues
    }
  }, [records, storageKey])

  const [showAddRecord, setShowAddRecord] = useState(false)
  const [draft, setDraft] = useState<RecordDraft>(() => emptyDraft(programs))
  const [formError, setFormError] = useState('')
  const [hourlyRate, setHourlyRate] = useState(10)
  const [workDate, setWorkDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [workHours, setWorkHours] = useState('')
  const [workDescription, setWorkDescription] = useState('')
  const [workError, setWorkError] = useState('')
  const [proofFileName, setProofFileName] = useState<string | null>(null)
  const [proofFileUrl, setProofFileUrl] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)

  const programName = (programId: string) => {
    const matched = programs.find((program) => program.id === programId)
    if (matched) return matched.name
    if (programId === 'farm-and-forest' || programId === 'farm-forest') return 'Farm & Forest'
    if (programId === 'little-willows') return 'Little Willows'
    if (programId === 'wild-willow') return 'Wild Willow'
    if (programId === 'summer-camps' || programId === 'summer-camp') return 'Summer Camps'
    return 'Program'
  }

  const [selectedProgramFilter, setSelectedProgramFilter] = useState<string>('all')

  const programFilterOptions = useMemo(() => {
    const map = new Map<string, string>()
    for (const p of programs) {
      if (p.id) map.set(p.id, p.name || programName(p.id))
    }
    for (const r of records) {
      if (r.programId && !map.has(r.programId)) {
        map.set(r.programId, programName(r.programId))
      }
    }
    return [
      { id: 'all', label: 'All Programs' },
      ...Array.from(map.entries()).map(([id, label]) => ({ id, label })),
    ]
  }, [programs, records])

  const filteredRecords = useMemo(() => {
    if (selectedProgramFilter === 'all') return records
    return records.filter((r) => {
      const pName = programName(r.programId).toLowerCase()
      const filterLower = selectedProgramFilter.toLowerCase()
      const rName = ((r as { programName?: string }).programName || '').toLowerCase()
      return (
        r.programId === selectedProgramFilter ||
        r.programId.toLowerCase() === filterLower ||
        pName === filterLower ||
        rName === filterLower
      )
    })
  }, [records, selectedProgramFilter, programs])

  useEffect(() => {
    if (filteredRecords.length > 0) {
      const isSelectedInFiltered = filteredRecords.some((r) => r.id === selectedId)
      if (!isSelectedInFiltered) {
        setSelectedId(filteredRecords[0]?.id || null)
      }
    }
  }, [filteredRecords, selectedId])

  const selectedRecord =
    filteredRecords.find((record) => record.id === selectedId) || filteredRecords[0] || null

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

  const grantSummary = useMemo(
    () => calculateGrantReportSummary(records, hourlyRate),
    [records, hourlyRate],
  )

  const handleDownloadCsv = () => {
    const csv = generateGrantReportCsv(records, {
      schoolName,
      hourlyRate,
      timestamp: new Date().toISOString(),
    })
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.setAttribute(
      'download',
      `dekko-grant-outcome-report-${new Date().toISOString().slice(0, 10)}.csv`,
    )
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  const selectedSummary = selectedRecord
    ? calculateProgramFinance(selectedRecord, hourlyRate)
    : null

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

  const handleProofFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setProofFileName(file.name)
    const reader = new FileReader()
    reader.onload = () => {
      setProofFileUrl(reader.result as string)
    }
    reader.readAsDataURL(file)
  }

  const clearProofFile = () => {
    setProofFileName(null)
    setProofFileUrl(null)
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  const handleOpenManageFees = () => {
    setEditingSchedules(JSON.parse(JSON.stringify(tuitionSchedules)))
    setShowManageFeesModal(true)
  }

  const handleUpdateScheduleField = (
    index: number,
    field: keyof ProgramTuitionSchedule,
    value: string,
  ) => {
    setEditingSchedules((prev) => {
      const next = [...prev]
      next[index] = { ...next[index], [field]: value }
      return next
    })
  }

  const handleAddSchedule = () => {
    setEditingSchedules((prev) => [
      ...prev,
      {
        id: makeId('schedule'),
        name: 'New Program Cohort',
        cadence: 'Full-time',
        rate: '$500.00',
        frequency: '/ mo',
        description: 'Cohort program tuition schedule with personalized learning.',
        deposit: '$14 deposit',
      },
    ])
  }

  const handleDeleteSchedule = (index: number) => {
    setEditingSchedules((prev) => prev.filter((_, i) => i !== index))
  }

  const handleResetSchedules = () => {
    setEditingSchedules(JSON.parse(JSON.stringify(PROGRAM_TUITION_SCHEDULES)))
  }

  const handleSaveSchedules = () => {
    setTuitionSchedules(editingSchedules)
    try {
      window.localStorage.setItem(tuitionStorageKey, JSON.stringify(editingSchedules))
    } catch {
      // Ignore storage write issues
    }
    setShowManageFeesModal(false)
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
          proofFileName: proofFileName || null,
          proofFileUrl: proofFileUrl || null,
        },
      ],
    })
    setWorkHours('')
    setWorkDescription('')
    setWorkError('')
    clearProofFile()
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
            Tuition, Aid &amp; Grants
          </h1>
          <p className="max-w-2xl text-sm text-[var(--slate)]">
            Track tuition schedules, seat deposits, grants, and 501(c)(3) foundation grant reports for {schoolName}.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {activeTab === 'grant_reports' ? (
            <button
              type="button"
              onClick={handleDownloadCsv}
              className="inline-flex items-center justify-center gap-2 rounded-[7px] border-2 border-[#0F172A] bg-[#0F172A] px-4 py-2 text-sm font-bold text-white shadow-[3px_3px_0_#0F172A] transition-all hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-[#1B2A4A] hover:shadow-[5px_5px_0_#0F172A]"
            >
              <Download className="h-4 w-4" />
              Download grant report (CSV)
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setShowAddRecord(true)}
              disabled={programs.length === 0}
              className="inline-flex items-center justify-center gap-2 rounded-[7px] border-2 border-[#0F172A] bg-[#0F172A] px-4 py-2 text-sm font-bold text-white shadow-[3px_3px_0_#0F172A] transition-all hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-[#1B2A4A] hover:shadow-[5px_5px_0_#0F172A] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              Add finance record
            </button>
          )}
        </div>
      </header>

      {/* Clean Underline Tabs */}
      <div className="space-y-6">
        <div role="tablist" aria-label="Finance sections" className="relative flex gap-1 border-b border-[#E2E8F0]">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'ledger'}
            onClick={() => setActiveTab('ledger')}
            className={`-mb-px inline-flex items-center gap-2 rounded-t-[6px] border-b-2 px-4 py-3 text-sm transition-all ${
              activeTab === 'ledger'
                ? 'border-[#10B981] bg-transparent font-bold text-[#0F172A]'
                : 'border-transparent font-semibold text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
            }`}
          >
            Tuition, Aid &amp; Grants
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'grant_reports'}
            onClick={() => setActiveTab('grant_reports')}
            className={`-mb-px inline-flex items-center gap-2 rounded-t-[6px] border-b-2 px-4 py-3 text-sm transition-all ${
              activeTab === 'grant_reports'
                ? 'border-[#10B981] bg-transparent font-bold text-[#0F172A]'
                : 'border-transparent font-semibold text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
            }`}
          >
            Grant &amp; Foundation Reports
          </button>
        </div>

        <div className="space-y-6">
          {activeTab === 'ledger' && (
            <>
              <div className="grid gap-5 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.35fr)]">
                <section className="overflow-hidden rounded-[12px] border border-slate-200 bg-white shadow-sm">
                  <div className="border-b border-slate-100 px-5 py-4">
                    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <h2 className="text-sm font-bold text-[var(--navy)]">Enrollment finances</h2>
                        <p className="mt-1 text-xs text-slate-500">Select a learner to manage their balance.</p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <label htmlFor="program-filter-select" className="shrink-0 text-xs font-semibold text-slate-500">
                          Program:
                        </label>
                        <select
                          id="program-filter-select"
                          aria-label="Filter by program"
                          value={selectedProgramFilter}
                          onChange={(e) => setSelectedProgramFilter(e.target.value)}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-[var(--navy)] focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                        >
                          {programFilterOptions.map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>

                  {records.length === 0 ? (
                    <div className="px-6 py-12 text-center">
                      <ReceiptText className="mx-auto h-6 w-6 text-slate-300" />
                      <p className="mt-3 text-sm font-semibold text-[var(--navy)]">No finance records yet</p>
                      <p className="mx-auto mt-1 max-w-xs text-xs leading-5 text-slate-500">
                        Add an enrolled learner to begin tracking their deposit and tuition balance.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          const seeded = getGivingGardensSeedRecords(programs)
                          setRecords(seeded)
                          setSelectedId(seeded[0]?.id || null)
                        }}
                        className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-slate-50 px-3 py-1.5 text-xs font-semibold text-[var(--navy)] hover:bg-slate-100"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Load Giving Gardens records
                      </button>
                    </div>
                  ) : filteredRecords.length === 0 ? (
                    <div className="px-6 py-12 text-center">
                      <ReceiptText className="mx-auto h-6 w-6 text-slate-300" />
                      <p className="mt-3 text-sm font-semibold text-[var(--navy)]">No learners found in this program</p>
                      <p className="mx-auto mt-1 max-w-xs text-xs leading-5 text-slate-500">
                        Try selecting another program or view all programs.
                      </p>
                      <button
                        type="button"
                        onClick={() => setSelectedProgramFilter('all')}
                        className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-slate-50 px-3 py-1.5 text-xs font-semibold text-[var(--navy)] hover:bg-slate-100"
                      >
                        View All Programs
                      </button>
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {filteredRecords.map((record) => {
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
                            className={`mt-2 inline-flex rounded-[6px] border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                              record.depositStatus === 'paid'
                                ? 'border-[#10B981]/30 bg-[#ECFDF5] text-[#0E9E72]'
                                : 'border-[#E2E8F0] bg-[#F1F5F9] text-[#64748B]'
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

            <section className="min-w-0 rounded-[12px] border border-slate-200 bg-white shadow-sm">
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
                          {EXTENDED_AID_TIERS.map((tier) => (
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

                          {/* Work-trade volunteer credit proof attachment */}
                          <div className="sm:col-span-2 flex flex-wrap items-center gap-2 pt-0.5">
                            <input
                              ref={fileInputRef}
                              type="file"
                              accept="image/*,.pdf"
                              onChange={handleProofFileChange}
                              className="hidden"
                              id="work-trade-proof-file"
                            />
                            {!proofFileName ? (
                              <label
                                htmlFor="work-trade-proof-file"
                                className="inline-flex cursor-pointer items-center gap-1.5 rounded-[7px] border border-dashed border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:border-emerald-500 hover:text-emerald-700 hover:bg-emerald-50/50"
                              >
                                <Paperclip className="h-3.5 w-3.5 text-slate-400" />
                                Attach proof (PDF, image, slip)
                              </label>
                            ) : (
                              <div className="inline-flex items-center gap-1.5 rounded-[7px] border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800">
                                <FileText className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                                <span className="max-w-[200px] truncate">{proofFileName}</span>
                                <button
                                  type="button"
                                  onClick={clearProofFile}
                                  className="ml-1 rounded p-0.5 text-emerald-600 hover:bg-emerald-100 hover:text-emerald-900"
                                  aria-label="Remove attached proof"
                                  title="Remove attached file"
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              </div>
                            )}
                          </div>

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
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <p className="truncate font-semibold text-[var(--navy)]">{entry.description}</p>
                                    {entry.proofFileUrl && (
                                      <a
                                        href={entry.proofFileUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        download={entry.proofFileName || 'volunteer-proof'}
                                        className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800 transition"
                                        title={entry.proofFileName ? `View or download ${entry.proofFileName}` : 'View or download proof'}
                                      >
                                        <Paperclip className="h-2.5 w-2.5" />
                                        <span className="max-w-[130px] truncate">{entry.proofFileName || 'Proof slip'}</span>
                                      </a>
                                    )}
                                  </div>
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

          {/* Program Tuition Rates & Schedules */}
          <section className="overflow-hidden rounded-xl border border-[var(--line)] bg-white p-6 shadow-sm">
            <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base font-bold text-[var(--navy)]">
                  Program Tuition Rates &amp; Schedules
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Standard tuition schedules, seat deposits, and billing cycles for Giving Gardens nature programs.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleOpenManageFees}
                  className="inline-flex items-center gap-1.5 rounded-[7px] border border-[var(--line)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--navy)] shadow-xs hover:bg-slate-50 transition"
                >
                  <Pencil className="h-3.5 w-3.5 text-slate-500" />
                  Manage Fees
                </button>
                <span className="inline-flex items-center gap-1.5 self-start rounded-[6px] border border-[#10B981]/30 bg-[#ECFDF5] px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-[#0E9E72] sm:self-auto">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  Active tuition schedules
                </span>
              </div>
            </div>

            <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {tuitionSchedules.map((sched) => (
                <div
                  key={sched.id || sched.name}
                  className="group relative flex flex-col justify-between rounded-lg border border-[var(--line)] bg-slate-50/70 p-4 transition-colors hover:bg-slate-50"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                        {sched.cadence}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {sched.deposit && (
                          <span className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                            {sched.deposit}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={handleOpenManageFees}
                          className="opacity-0 group-hover:opacity-100 transition rounded p-0.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60"
                          title="Edit fee schedule"
                          aria-label={`Edit ${sched.name} fee schedule`}
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                    <h3 className="mt-1.5 text-sm font-bold text-[var(--navy)]">
                      {sched.name}
                    </h3>
                    <p className="mt-1 text-xs text-slate-500">
                      {sched.description}
                    </p>
                  </div>
                  <div className="mt-4 border-t border-slate-200/60 pt-3">
                    <p className="text-lg font-bold text-[var(--navy)]">
                      {sched.rate}
                      <span className="text-xs font-normal text-slate-500"> {sched.frequency}</span>
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <p className="text-center text-[11px] text-slate-400">
            Draft ledger for this session. Confirm adjustments before posting them to family billing.
          </p>
        </>
      )}

      {activeTab === 'grant_reports' && (
        <div className="space-y-8">
          {/* Top Aggregate Impact Metrics */}
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-[var(--line)] bg-white p-5 shadow-sm">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                Total Learners Served
              </p>
              <p className="mt-2 text-3xl font-bold tracking-tight text-[var(--navy)]">
                {grantSummary.totalLearnersServed}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Enrolled across all nature programs &amp; cohorts
              </p>
            </div>

            <div className="rounded-xl border border-[var(--line)] bg-white p-5 shadow-sm">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                Financial Aid &amp; Subsidies Granted
              </p>
              <p className="mt-2 text-3xl font-bold tracking-tight text-emerald-700">
                {formatProgramMoney(grantSummary.totalAidGranted)}
              </p>
              <div className="mt-2 space-y-1 text-xs text-slate-600">
                <div className="flex justify-between">
                  <span>DEKKO 100% Full Tuition:</span>
                  <span className="font-semibold">{grantSummary.dekkoFullCount} ({formatProgramMoney(grantSummary.dekkoFullAid)})</span>
                </div>
                <div className="flex justify-between">
                  <span>DEKKO 50% Partial Tuition:</span>
                  <span className="font-semibold">{grantSummary.dekkoHalfCount} ({formatProgramMoney(grantSummary.dekkoHalfAid)})</span>
                </div>
                <div className="flex justify-between">
                  <span>Choice Voucher 25%:</span>
                  <span className="font-semibold">{grantSummary.voucherQuarterCount} ({formatProgramMoney(grantSummary.voucherQuarterAid)})</span>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-[var(--line)] bg-white p-5 shadow-sm">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                Volunteer Work-Trade Contributed
              </p>
              <p className="mt-2 text-3xl font-bold tracking-tight text-[var(--navy)]">
                {grantSummary.totalVolunteerHours} hrs
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {formatProgramMoney(grantSummary.volunteerCreditValue)} credit value (${hourlyRate}/hr credit rate)
              </p>
              <div className="mt-3 rounded-lg bg-emerald-50 p-2.5 text-xs text-emerald-800">
                Direct family stewardship hours invested into campus trails, gardening, and community facilities.
              </div>
            </div>
          </div>

          {/* Core Grant Competency Outcomes */}
          <section className="rounded-xl border border-[var(--line)] bg-white p-6 shadow-sm">
            <div className="border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2">
                <Award className="h-5 w-5 text-amber-500" />
                <h2 className="text-base font-bold text-[var(--navy)]">
                  Core Grant Competency Outcomes
                </h2>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Verified cohort milestone mastery rates reported to DEKKO Foundation and philanthropic grantors.
              </p>
            </div>

            <div className="mt-6 grid gap-5 sm:grid-cols-3">
              {grantSummary.competencyOutcomes.map((comp) => (
                <div
                  key={comp.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-100 bg-slate-50/70 p-4"
                >
                  <div>
                    <div className="flex items-baseline justify-between">
                      <span className="text-2xl font-extrabold text-[var(--navy)]">
                        {comp.masteryRate}%
                      </span>
                      <span className="rounded-[6px] border border-[#10B981]/30 bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#0E9E72]">
                        Mastery
                      </span>
                    </div>
                    {/* Progress Bar */}
                    <div className="mt-2.5 h-2 w-full overflow-hidden rounded-[2px] bg-[#E2E8F0]">
                      <div
                        className="h-full rounded-[2px] bg-[#10B981] transition-all duration-500"
                        style={{ width: `${comp.masteryRate}%` }}
                      />
                    </div>
                    <h3 className="mt-3 text-sm font-bold text-[var(--navy)]">
                      {comp.name}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                      {comp.description}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Learner Financial Aid & Grant Breakdown Table */}
          <section className="overflow-hidden rounded-xl border border-[var(--line)] bg-white shadow-sm">
            <div className="flex flex-col gap-3 border-b border-slate-100 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-sm font-bold text-[var(--navy)]">
                  Learner Aid &amp; Grant Distribution Roster
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Individual accounting of grant distributions, tuition offsets, and family co-pays.
                </p>
              </div>
              <button
                type="button"
                onClick={handleDownloadCsv}
                className="inline-flex items-center gap-1.5 rounded-[7px] border border-[var(--line)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--navy)] shadow-xs hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5 text-slate-500" />
                Export CSV
              </button>
            </div>

            {records.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <ReceiptText className="mx-auto h-6 w-6 text-slate-300" />
                <p className="mt-3 text-sm font-semibold text-[var(--navy)]">No learner records logged yet</p>
                <p className="mx-auto mt-1 max-w-sm text-xs leading-5 text-slate-500">
                  Add learners in the Deposits &amp; Aid tab to generate individualized grant aid breakdowns.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-100 bg-slate-50/80 font-semibold text-slate-600">
                    <tr>
                      <th className="px-4 py-3">Learner</th>
                      <th className="px-4 py-3">Household</th>
                      <th className="px-4 py-3">Program</th>
                      <th className="px-4 py-3">Tuition</th>
                      <th className="px-4 py-3">Aid Award Tier</th>
                      <th className="px-4 py-3">Aid Granted</th>
                      <th className="px-4 py-3">Volunteer Hours</th>
                      <th className="px-4 py-3">Net Due</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    {records.map((record) => {
                      const detail = calculateProgramFinance(record, hourlyRate)
                      const aidTier = AID_TIERS.find((t) => t.value === record.aidTier)
                      return (
                        <tr key={record.id} className="hover:bg-slate-50/50">
                          <td className="px-4 py-3 font-semibold text-[var(--navy)]">
                            {record.learnerName}
                          </td>
                          <td className="px-4 py-3 text-slate-500">{record.householdName}</td>
                          <td className="px-4 py-3 text-slate-600">{programName(record.programId)}</td>
                          <td className="px-4 py-3 font-medium">{formatProgramMoney(record.tuition)}</td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex rounded-[6px] border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                                record.aidTier === 'full'
                                  ? 'border-[#10B981]/30 bg-[#ECFDF5] text-[#0E9E72]'
                                  : record.aidTier === 'half'
                                  ? 'border-[#0F172A]/20 bg-[#F1F5F9] text-[#0F172A]'
                                  : record.aidTier === 'quarter'
                                  ? 'border-[#D97706]/30 bg-[#FFFBEB] text-[#D97706]'
                                  : 'border-[#E2E8F0] bg-[#F1F5F9] text-[#64748B]'
                              }`}
                            >
                              {aidTier?.label ?? record.aidTier}
                            </span>
                          </td>
                          <td className="px-4 py-3 font-semibold text-emerald-700">
                            {formatProgramMoney(detail.aidAmount)}
                          </td>
                          <td className="px-4 py-3">
                            {detail.volunteerHours > 0 ? (
                              <span>{detail.volunteerHours} hrs ({formatProgramMoney(detail.workTradeCredit)})</span>
                            ) : (
                              <span className="text-slate-400">0 hrs</span>
                            )}
                          </td>
                          <td className="px-4 py-3 font-bold text-[var(--navy)]">
                            {formatProgramMoney(detail.balanceDue)}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
        </div>
      </div>

      {showAddRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/35 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-finance-title"
            className="w-full max-w-md rounded-[12px] border border-slate-200 bg-white shadow-lg"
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

      {showManageFeesModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/35 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="manage-fees-title"
            className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-[12px] border border-slate-200 bg-white shadow-xl"
          >
            <div className="flex items-start justify-between border-b border-slate-100 px-6 py-5">
              <div>
                <h2 id="manage-fees-title" className="text-lg font-bold text-[var(--navy)]">
                  Manage Program Tuition Rates &amp; Schedules
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Define which program&apos;s fees are how much, seat deposit amounts, and billing frequencies.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowManageFeesModal(false)}
                aria-label="Close"
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-4 px-6 py-5">
              {editingSchedules.map((schedule, index) => (
                <div
                  key={schedule.id || index}
                  className="relative rounded-lg border border-[var(--line)] bg-slate-50/70 p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-slate-200/60 pb-2">
                    <span className="text-xs font-bold text-[var(--navy)]">
                      Program Fee Schedule #{index + 1}
                    </span>
                    {editingSchedules.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleDeleteSchedule(index)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-red-600 hover:text-red-700 transition"
                        title="Delete schedule"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Remove</span>
                      </button>
                    )}
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="space-y-1 text-xs font-semibold text-[var(--navy)]">
                      Program Name
                      <input
                        value={schedule.name}
                        onChange={(e) =>
                          handleUpdateScheduleField(index, 'name', e.target.value)
                        }
                        placeholder="e.g. Farm & Forest Core (3-Day)"
                        className="w-full rounded-[7px] border border-[var(--line)] bg-white px-3 py-1.5 text-xs font-normal outline-none focus:border-emerald-500"
                      />
                    </label>

                    <label className="space-y-1 text-xs font-semibold text-[var(--navy)]">
                      Cohort / Cadence Label
                      <input
                        value={schedule.cadence}
                        onChange={(e) =>
                          handleUpdateScheduleField(index, 'cadence', e.target.value)
                        }
                        placeholder="e.g. 3-Day Pod, Weekly Camp"
                        className="w-full rounded-[7px] border border-[var(--line)] bg-white px-3 py-1.5 text-xs font-normal outline-none focus:border-emerald-500"
                      />
                    </label>

                    <label className="space-y-1 text-xs font-semibold text-[var(--navy)]">
                      Tuition Rate
                      <input
                        value={schedule.rate}
                        onChange={(e) =>
                          handleUpdateScheduleField(index, 'rate', e.target.value)
                        }
                        placeholder="e.g. $850.00"
                        className="w-full rounded-[7px] border border-[var(--line)] bg-white px-3 py-1.5 text-xs font-normal outline-none focus:border-emerald-500"
                      />
                    </label>

                    <div className="grid grid-cols-2 gap-2">
                      <label className="space-y-1 text-xs font-semibold text-[var(--navy)]">
                        Frequency
                        <select
                          value={schedule.frequency}
                          onChange={(e) =>
                            handleUpdateScheduleField(index, 'frequency', e.target.value)
                          }
                          className="w-full rounded-[7px] border border-[var(--line)] bg-white px-2 py-1.5 text-xs font-normal outline-none focus:border-emerald-500"
                        >
                          <option value="/ mo">/ mo (Monthly)</option>
                          <option value="/ wk">/ wk (Weekly)</option>
                          <option value="/ term">/ term (Term)</option>
                          <option value="/ yr">/ yr (Annual)</option>
                        </select>
                      </label>

                      <label className="space-y-1 text-xs font-semibold text-[var(--navy)]">
                        Seat Deposit
                        <input
                          value={schedule.deposit}
                          onChange={(e) =>
                            handleUpdateScheduleField(index, 'deposit', e.target.value)
                          }
                          placeholder="e.g. $14 deposit"
                          className="w-full rounded-[7px] border border-[var(--line)] bg-white px-2 py-1.5 text-xs font-normal outline-none focus:border-emerald-500"
                        />
                      </label>
                    </div>

                    <label className="space-y-1 text-xs font-semibold text-[var(--navy)] sm:col-span-2">
                      Description
                      <input
                        value={schedule.description}
                        onChange={(e) =>
                          handleUpdateScheduleField(index, 'description', e.target.value)
                        }
                        placeholder="Brief summary of what this program schedule covers..."
                        className="w-full rounded-[7px] border border-[var(--line)] bg-white px-3 py-1.5 text-xs font-normal outline-none focus:border-emerald-500"
                      />
                    </label>
                  </div>
                </div>
              ))}

              <button
                type="button"
                onClick={handleAddSchedule}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-[7px] border border-dashed border-slate-300 py-2.5 text-xs font-semibold text-slate-600 hover:border-emerald-500 hover:bg-emerald-50/40 hover:text-emerald-700 transition"
              >
                <Plus className="h-4 w-4" />
                Add program fee schedule
              </button>
            </div>

            <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/80 px-6 py-4">
              <button
                type="button"
                onClick={handleResetSchedules}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800 transition"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset to defaults
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowManageFeesModal(false)}
                  className="rounded-[7px] border border-[var(--line)] bg-white px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveSchedules}
                  className="rounded-[7px] bg-[var(--navy)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--navy-hover)]"
                >
                  Save fee schedules
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
