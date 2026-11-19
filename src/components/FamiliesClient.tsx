'use client'
import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Plus, Search, Trash2, Upload, FileText, Download, AlertCircle, CheckCircle2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import FamilyManager, { ChildFields, emptyChild, initials, type ChildForm } from '@/components/FamilyManager'
import FamilyBillingProfileCard from '@/app/(dashboard)/families/FamilyBillingProfileCard'
import {
  parseFamilyBillingProfile,
  SLIDING_SCALE_TIERS,
  VOUCHER_PROGRAMS,
} from '@/lib/family-billing-profile'
import { activeChildren, searchFamilies, type FamilyView } from '@/lib/families'
import {
  AUDIENCE_TAG_VALUES,
  audienceLabel,
  exportContactsCsv,
} from '@/lib/audience-tags'
import type { GradeChoice } from '@/lib/grades'
import {
  parseFamilyRosterCsv,
  generateSampleFamilyRosterCsv,
  type ParseCsvResult,
} from '@/lib/family-import'

const label = 'mb-1 block text-sm font-medium text-[var(--navy)]'

/**
 * The school's families. Adding a parent creates a family, and children are added to it. In
 * onboarding (`compact`) the same screen shows only the add form and a short list.
 */
export default function FamiliesClient({
  initialFamilies,
  compact = false,
  bulkOnboarding = false,
  grades = [],
  currency = 'USD',
}: {
  initialFamilies: FamilyView[]
  compact?: boolean
  bulkOnboarding?: boolean
  grades?: GradeChoice[]
  currency?: string
}) {
  const router = useRouter()
  const [bulkInput, setBulkInput] = useState<'upload' | 'paste'>('upload')
  const [families, setFamilies] = useState(initialFamilies)
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const [statusFilter, setStatusFilter] = useState<'active' | 'archived' | 'all'>('active')
  const [audienceFilter, setAudienceFilter] = useState<string>('all')
  const [adding, setAdding] = useState(initialFamilies.length === 0 && compact && !bulkOnboarding)
  const [showSecondary, setShowSecondary] = useState(false)
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    secondary_parent_name: '',
    secondary_parent_email: '',
    secondary_parent_phone: '',
  })
  const [kids, setKids] = useState<ChildForm[]>([emptyChild()])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  // Bulk CSV Import State
  const [bulkModalOpen, setBulkModalOpen] = useState(false)
  const [csvText, setCsvText] = useState('')
  const [csvFileName, setCsvFileName] = useState('')
  const [parsedCsv, setParsedCsv] = useState<ParseCsvResult | null>(null)
  const [bulkImporting, setBulkImporting] = useState(false)
  const [bulkNotice, setBulkNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(null)

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setCsvFileName(file.name)
    setBulkNotice(null)
    const reader = new FileReader()
    reader.onload = (event) => {
      const text = String(event.target?.result || '')
      setCsvText(text)
      const res = parseFamilyRosterCsv(text)
      setParsedCsv(res)
    }
    reader.readAsText(file)
  }

  const handleDownloadSample = () => {
    const csvContent = generateSampleFamilyRosterCsv(!bulkOnboarding)
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.setAttribute('download', bulkOnboarding ? 'student-family-roster-template.csv' : 'sample-family-roster.csv')
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  const handleExecuteBulkImport = async () => {
    if (!csvText.trim()) return
    setBulkImporting(true)
    setBulkNotice(null)

    try {
      const res = await fetch('/api/families/bulk-import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ csvText }),
      })
      const data = await res.json()
      if (!res.ok || !data.ok) {
        setBulkNotice({
          type: 'error',
          message: data.error || 'Bulk import failed. Please verify your CSV format.',
        })
        return
      }

      // Re-fetch families to update the client state accurately
      const refreshRes = await fetch('/api/families')
      const refreshData = await refreshRes.json().catch(() => ({}))
      if (refreshData.families) {
        setFamilies(refreshData.families)
      }

      if (bulkOnboarding) router.refresh()
      setBulkNotice({
        type: 'success',
        message: `Successfully imported ${data.importedFamilies} families and ${data.importedStudents} students!`,
      })
      setTimeout(() => {
        setBulkModalOpen(false)
        setParsedCsv(null)
        setCsvText('')
        setCsvFileName('')
        setBulkNotice(null)
      }, 2000)
    } catch {
      setBulkNotice({
        type: 'error',
        message: 'A network error occurred during import. Check your connection.',
      })
    } finally {
      setBulkImporting(false)
    }
  }

  const inactiveCount = families.filter((f) => !f.active).length
  const shown = useMemo(
    () =>
      searchFamilies(
        families.filter(
          (f) =>
            (statusFilter === 'all' || f.active === (statusFilter === 'active')) &&
            (audienceFilter === 'all' || (f.audience || 'current_family') === audienceFilter),
        ),
        query,
      ),
    [families, query, statusFilter, audienceFilter],
  )
  const childCount = families.filter((f) => f.active).reduce((n, f) => n + activeChildren(f).length, 0)

  const replace = (family: FamilyView) =>
    setFamilies((current) => current.map((f) => (f.id === family.id ? family : f)))

  const startAdd = () => {
    setForm({
      name: '',
      email: '',
      phone: '',
      secondary_parent_name: '',
      secondary_parent_email: '',
      secondary_parent_phone: '',
    })
    setShowSecondary(false)
    setKids([emptyChild()])
    setError('')
    setAdding(true)
  }

  const setKid = (index: number, next: ChildForm) =>
    setKids((current) => current.map((k, i) => (i === index ? next : k)))

  const create = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const lastName = form.name.trim().split(/\s+/).slice(-1)[0] ?? ''
      const children = kids
        .filter((k) => k.first_name.trim() || k.last_name.trim())
        .map((k) => ({ ...k, last_name: k.last_name.trim() || lastName }))
      const res = await fetch('/api/families', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, children }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.family) {
        setError(data.error || 'The family could not be saved. Please try again.')
        return
      }
      setFamilies((current) => [...current, data.family].sort((a, b) => (a.name || a.email).localeCompare(b.name || b.email)))
      setOpen(data.family.id)
      setAdding(false)
    } catch {
      setError('The family could not be saved. Check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  const archive = async (family: FamilyView, status: 'active' | 'inactive') => {
    if (status === 'inactive' && !window.confirm(`Archive ${family.name}’s family? Their children become inactive and the parent loses access. You can restore them later.`)) return
    const res = await fetch(`/api/families/${family.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    })
    const data = await res.json().catch(() => ({}))
    if (res.ok && data.family) replace(data.family)
    else setError(data.error || 'That did not save. Please try again.')
  }

  const setAudience = async (family: FamilyView, audience: string) => {
    // Optimistic update keeps the badge and filter responsive.
    replace({ ...family, audience })
    const res = await fetch(`/api/families/${family.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ audience }),
    })
    const data = await res.json().catch(() => ({}))
    if (res.ok && data.family) replace(data.family)
    else {
      replace(family)
      setError(data.error || 'The audience tag could not be saved. Please try again.')
    }
  }

  const handleExportCsv = () => {
    const csv = exportContactsCsv(shown, audienceFilter)
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.setAttribute('download', 'family-contacts.csv')
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  const addForm = (
    <form onSubmit={create} className="space-y-5">
      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold text-[var(--navy)]">Parent or guardian</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className={label}>Name</label>
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </div>
          <div>
            <label className={label}>Email</label>
            <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
          </div>
          <div>
            <label className={label}>Phone (optional)</label>
            <Input type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </div>
        </div>
        <p className="text-xs text-[var(--slate)]">
          The email is where the parent’s invitation goes. They use it to sign in.
        </p>

        <div>
          <button
            type="button"
            className="text-xs font-semibold text-[var(--navy)] hover:underline inline-flex items-center gap-1"
            onClick={() => setShowSecondary(!showSecondary)}
          >
            {showSecondary ? '− Remove second parent or guardian' : '+ Add second parent or guardian (optional)'}
          </button>
        </div>

        {showSecondary && (
          <div className="rounded-lg border border-[var(--line)] bg-slate-50/60 p-3.5 space-y-3">
            <p className="text-xs font-semibold text-[var(--navy)]">Second Parent or Guardian</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className={label}>Name</label>
                <Input
                  value={form.secondary_parent_name}
                  onChange={(e) => setForm({ ...form, secondary_parent_name: e.target.value })}
                  placeholder="Second parent name"
                />
              </div>
              <div>
                <label className={label}>Email</label>
                <Input
                  type="email"
                  value={form.secondary_parent_email}
                  onChange={(e) => setForm({ ...form, secondary_parent_email: e.target.value })}
                  placeholder="second.parent@example.com"
                />
              </div>
              <div>
                <label className={label}>Phone (optional)</label>
                <Input
                  type="tel"
                  value={form.secondary_parent_phone}
                  onChange={(e) => setForm({ ...form, secondary_parent_phone: e.target.value })}
                  placeholder="Optional phone"
                />
              </div>
            </div>
          </div>
        )}
      </fieldset>
      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold text-[var(--navy)]">Children</legend>
        {kids.map((kid, i) => (
          <div key={i} className="rounded-lg border border-[var(--line)] p-3">
            <ChildFields form={kid} onChange={(next) => setKid(i, next)} grades={grades} currency={currency} requireGrade />
            {kids.length > 1 && (
              <button
                type="button"
                className="mt-2 inline-flex items-center gap-1 text-xs text-[var(--slate)] hover:text-red-600"
                onClick={() => setKids((current) => current.filter((_, j) => j !== i))}
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden /> Remove this child
              </button>
            )}
          </div>
        ))}
        {kids.length < 12 && (
          <Button type="button" variant="outline" size="sm" onClick={() => setKids((c) => [...c, emptyChild(form.name.trim().split(/\s+/).slice(-1)[0] ?? '')])}>
            <Plus className="mr-1 h-4 w-4" aria-hidden /> Add another child
          </Button>
        )}
        <p className="text-xs text-[var(--slate)]">You can add or change children later.</p>
      </fieldset>
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      <Button type="submit" disabled={busy}>
        {busy ? 'Saving…' : 'Save family'}
      </Button>
    </form>
  )

  return (
    <div className={compact ? 'space-y-5' : 'mx-auto max-w-6xl space-y-6 p-4 md:p-8'}>
      {bulkOnboarding && (
        <section aria-label="Add students and families" className="space-y-4">
          <p className="text-sm text-[var(--slate)]">Add your roster in bulk. Use one row per student; siblings with the same parent email are grouped into one family.</p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => { setBulkInput('upload'); setBulkModalOpen(true) }}><Upload className="mr-2 h-4 w-4" aria-hidden />Upload CSV</Button>
            <Button variant="outline" onClick={() => { setBulkInput('paste'); setBulkModalOpen(true) }}>Paste CSV</Button>
            <Button variant="outline" onClick={handleDownloadSample}><Download className="mr-2 h-4 w-4" aria-hidden />Download blank template</Button>
          </div>
          <p className="text-sm text-[var(--slate)]">Export your spreadsheet as CSV, or paste comma-separated text with the template headers.</p>
          <Link href={bulkOnboarding ? "/getting-started?step=enrolment" : "/enrolment"} className="inline-flex text-sm font-semibold text-[var(--navy)] underline">Collect details from families with an enrolment link →</Link>
          {families.length > 0 && <p className="text-sm text-[var(--slate)]">{families.filter((family) => family.active).length} active families · {childCount} children.</p>}
        </section>
      )}
      {!compact && (
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[var(--navy)]">Families</h1>
            <p className="mt-1 text-sm text-[var(--slate)]">
              {families.filter((f) => f.active).length}{' '}
              {families.filter((f) => f.active).length === 1 ? 'family' : 'families'} · {childCount}{' '}
              {childCount === 1 ? 'child' : 'children'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" onClick={() => setBulkModalOpen(true)}>
              <Upload className="mr-2 h-4 w-4" aria-hidden /> Bulk import (CSV)
            </Button>
            <Button onClick={startAdd}>
              <Plus className="mr-2 h-4 w-4" aria-hidden /> Add family
            </Button>
          </div>
        </header>
      )}

      {compact && !bulkOnboarding && families.length > 0 && !adding && (
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={() => setBulkModalOpen(true)}>
            <Upload className="mr-2 h-4 w-4" aria-hidden /> Bulk import (CSV)
          </Button>
          <Button variant="outline" onClick={startAdd}>
            <Plus className="mr-2 h-4 w-4" aria-hidden /> Add another family
          </Button>
        </div>
      )}
      {compact && adding && <div className="rounded-[13px] border border-[var(--line)] bg-white p-5">{addForm}</div>}

      {!bulkOnboarding && families.length > 0 && (
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-full sm:max-w-sm">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--slate-light)]" aria-hidden />
            <Input
              aria-label="Search families"
              placeholder="Search by parent, child, email or phone"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="pl-9"
            />
          </div>
          <label className="flex items-center gap-2 text-sm font-medium text-[var(--navy)]">
            Status
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
              className="h-10 rounded-lg border border-[var(--line)] bg-white px-3 text-sm"
            >
              <option value="active">Active</option>
              <option value="archived">Archived ({inactiveCount})</option>
              <option value="all">All statuses</option>
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm font-medium text-[var(--navy)]">
            Audience
            <select
              value={audienceFilter}
              onChange={(e) => setAudienceFilter(e.target.value)}
              className="h-10 rounded-lg border border-[var(--line)] bg-white px-3 text-sm"
            >
              <option value="all">All audiences</option>
              {AUDIENCE_TAG_VALUES.map((value) => (
                <option key={value} value={value}>
                  {audienceLabel(value)}
                </option>
              ))}
            </select>
          </label>
          <Button variant="outline" onClick={handleExportCsv} disabled={shown.length === 0}>
            <Download className="mr-2 h-4 w-4" aria-hidden /> Export CSV
          </Button>
        </div>
      )}

      {bulkOnboarding ? null : families.length === 0 && !adding ? (
        <div className="rounded-[13px] border border-dashed border-[var(--line)] bg-white py-14 text-center">
          <p className="font-medium text-[var(--navy)]">No families yet</p>
          <p className="mt-1 text-sm text-[var(--slate)]">
            Add a parent, then their children. You can invite the parent once the family exists, or upload a CSV spreadsheet.
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <Button variant="outline" onClick={() => setBulkModalOpen(true)}>
              <Upload className="mr-2 h-4 w-4" aria-hidden /> Bulk import (CSV)
            </Button>
            <Button onClick={startAdd}>
              <Plus className="mr-2 h-4 w-4" aria-hidden /> Add your first family
            </Button>
          </div>
        </div>
      ) : shown.length === 0 ? (
        <p className="py-8 text-center text-sm text-[var(--slate)]">No families match “{query}”.</p>
      ) : (
        <ul className="divide-y divide-[var(--line)] overflow-hidden rounded-[13px] border border-[var(--line)] bg-white">
          {shown.map((family) => {
            const isOpen = open === family.id
            const kidsNow = activeChildren(family)
            return (
              <li key={family.id} className={family.active ? '' : 'bg-[var(--bg)]'}>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3.5">
                  <div
                    aria-hidden
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--bg-soft)] text-sm font-bold text-[var(--slate)]"
                  >
                    {initials(family.name || family.email)}
                  </div>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpen(isOpen ? null : family.id)}
                    className="min-w-0 flex-1 basis-48 text-left"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate font-semibold text-[var(--navy)]">
                        {family.name}
                        {!family.active && ' · Archived'}
                      </p>
                      {(() => {
                        const prof = parseFamilyBillingProfile(family.payment_split_notes, family.id)
                        return (
                          <>
                            {prof.tier !== 'tier_1_full' && (
                              <span className="rounded bg-purple-50 px-1.5 py-0.2 text-[10px] font-semibold text-purple-700 border border-purple-200">
                                {prof.tier === 'custom' ? 'Custom Aid' : SLIDING_SCALE_TIERS[prof.tier]?.label.split(' - ')[0]}
                              </span>
                            )}
                            {prof.voucherProgram !== 'none' && (
                              <span className="rounded bg-amber-50 px-1.5 py-0.2 text-[10px] font-semibold text-amber-800 border border-amber-200">
                                {VOUCHER_PROGRAMS[prof.voucherProgram]?.defaultCode || 'Voucher'}
                              </span>
                            )}
                          </>
                        )
                      })()}
                      <span className="rounded-md border border-[var(--line)] bg-[var(--bg-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--slate)]">
                        {audienceLabel(family.audience)}
                      </span>
                    </div>
                    <p className="truncate text-sm text-[var(--slate)]">
                      {kidsNow.length
                        ? kidsNow.map((c) => `${c.first_name}${c.grade_level ? ` (${c.grade_level})` : ''}`).join(', ')
                        : 'No children yet'}
                    </p>
                  </button>
                  <span
                    className={`rounded-md px-2 py-0.5 text-xs font-medium ${
                      family.joined
                        ? 'bg-[var(--emerald-tint)] text-[var(--emerald-dark)]'
                        : family.invited
                          ? 'bg-amber-50 text-amber-800'
                          : 'bg-[var(--bg-soft)] text-[var(--slate)]'
                    }`}
                  >
                    {family.joined ? 'Joined' : family.invited ? 'Invite sent' : 'Not invited'}
                  </span>
                  <Button variant="outline" size="sm" onClick={() => setOpen(isOpen ? null : family.id)}>
                    {isOpen ? 'Close' : 'Manage'}
                  </Button>
                </div>
                {isOpen && (
                  <div className="space-y-4 border-t border-[var(--line)] bg-[var(--bg)] px-4 py-4">
                    <FamilyManager family={family} actor="operator" onChange={replace} grades={grades} currency={currency} />
                    <FamilyBillingProfileCard family={family} onUpdate={replace} currency={currency} />
                    <label className="flex flex-wrap items-center gap-2 border-t border-[var(--line)] pt-3 text-sm font-medium text-[var(--navy)]">
                      Audience tag
                      <select
                        value={family.audience || 'current_family'}
                        onChange={(e) => setAudience(family, e.target.value)}
                        className="h-10 rounded-lg border border-[var(--line)] bg-white px-3 text-sm"
                      >
                        {AUDIENCE_TAG_VALUES.map((value) => (
                          <option key={value} value={value}>
                            {audienceLabel(value)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <div className="border-t border-[var(--line)] pt-3">
                      <button
                        type="button"
                        className="text-sm text-[var(--slate)] underline underline-offset-2 hover:text-[var(--navy)]"
                        onClick={() => archive(family, family.active ? 'inactive' : 'active')}
                      >
                        {family.active ? 'Archive this family' : 'Restore this family'}
                      </button>
                    </div>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}

      {error && !adding && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}

      {!compact && (
        <Dialog open={adding} onOpenChange={setAdding}>
          <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Add family</DialogTitle>
            </DialogHeader>
            {addForm}
          </DialogContent>
        </Dialog>
      )}

      <Dialog open={bulkModalOpen} onOpenChange={setBulkModalOpen}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Bulk import families & students</DialogTitle>
            <DialogDescription>
              Upload or paste CSV with parent contacts and child details. Siblings sharing a parent email will be automatically linked to the same family account.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <label className="block space-y-1 text-sm font-medium text-[var(--navy)]">
              <span>CSV input</span>
              <select value={bulkInput} onChange={(event) => setBulkInput(event.target.value as 'upload' | 'paste')}
                className="w-full rounded-lg border border-[var(--line)] bg-white px-3 py-2">
                <option value="upload">Upload CSV file</option>
                <option value="paste">Paste CSV text</option>
              </select>
            </label>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--line)] bg-[var(--bg-soft)] p-3">
              <div className="flex items-center gap-2">
                <FileText className="h-5 w-5 text-[var(--navy)]" aria-hidden />
                <div>
                  <p className="text-xs font-semibold text-[var(--navy)]">Need the CSV template?</p>
                  <p className="text-xs text-[var(--slate)]">{bulkOnboarding ? 'Download column headers and fill in your roster.' : 'Download our pre-formatted sample with examples & headers.'}</p>
                </div>
              </div>
              <Button type="button" variant="outline" size="sm" onClick={handleDownloadSample}>
                <Download className="mr-1.5 h-3.5 w-3.5" aria-hidden /> {bulkOnboarding ? 'Download blank template' : 'Download sample CSV'}
              </Button>
            </div>

            {bulkInput === 'upload' ? <div className="rounded-lg border-2 border-dashed border-[var(--line)] p-5 text-center transition-colors hover:border-[var(--navy)]">
              <Upload className="mx-auto h-8 w-8 text-[var(--slate-light)]" aria-hidden />
              <p className="mt-2 text-sm font-medium text-[var(--navy)]">
                {csvFileName ? `Selected: ${csvFileName}` : 'Choose a .csv file from your computer'}
              </p>
              <label className="mt-3 inline-block cursor-pointer">
                <span className="rounded-lg border border-[var(--line)] bg-white px-3 py-1.5 text-xs font-medium text-[var(--navy)] shadow-sm hover:bg-[var(--bg-soft)]">
                  Browse files
                </span>
                <input
                  type="file"
                  accept=".csv,text/csv"
                  className="sr-only"
                  onChange={handleFileChange}
                />
              </label>
            </div> : (
              <label className="block space-y-2 text-sm font-medium text-[var(--navy)]">
                <span>Paste CSV including the header row</span>
                <textarea rows={8} value={csvText} onChange={(event) => {
                  const value = event.target.value
                  setCsvText(value)
                  setCsvFileName('')
                  setParsedCsv(value.trim() ? parseFamilyRosterCsv(value) : null)
                  setBulkNotice(null)
                }} className="w-full rounded-lg border border-[var(--line)] p-3 font-mono text-xs" />
              </label>
            )}

            {parsedCsv && (() => {
              const familyCount = parsedCsv.families.length
              const validStudentCount = parsedCsv.previewRows.filter((r) => r.status === 'valid').length
              return (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <div className="rounded-lg border border-[var(--line)] bg-white p-2 text-center">
                      <p className="text-xs text-[var(--slate)]">Total rows</p>
                      <p className="text-base font-bold text-[var(--navy)]">{parsedCsv.totalRows}</p>
                    </div>
                    <div className="rounded-lg border border-[var(--line)] bg-white p-2 text-center">
                      <p className="text-xs text-[var(--slate)]">Unique families</p>
                      <p className="text-base font-bold text-emerald-700">{familyCount}</p>
                    </div>
                    <div className="rounded-lg border border-[var(--line)] bg-white p-2 text-center">
                      <p className="text-xs text-[var(--slate)]">Valid students</p>
                      <p className="text-base font-bold text-emerald-700">{validStudentCount}</p>
                    </div>
                    <div className="rounded-lg border border-[var(--line)] bg-white p-2 text-center">
                      <p className="text-xs text-[var(--slate)]">Errors</p>
                      <p className={`text-base font-bold ${parsedCsv.errors.length > 0 ? 'text-red-600' : 'text-slate-400'}`}>
                        {parsedCsv.errors.length}
                      </p>
                    </div>
                  </div>

                  {parsedCsv.errors.length > 0 && (
                    <div className="max-h-32 overflow-y-auto rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                      <div className="flex items-center gap-1.5 font-semibold">
                        <AlertCircle className="h-4 w-4" aria-hidden /> Please fix these issues:
                      </div>
                      <ul className="mt-1.5 list-inside list-disc space-y-1">
                        {parsedCsv.errors.map((err, i) => (
                          <li key={i}>{err}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="rounded-lg border border-[var(--line)] bg-white">
                    <div className="border-b border-[var(--line)] px-3 py-2 text-xs font-semibold uppercase tracking-wider text-[var(--slate)]">
                      Roster Preview (First {Math.min(parsedCsv.previewRows.length, 5)} of {parsedCsv.previewRows.length})
                    </div>
                    <div className="max-h-48 overflow-y-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="sticky top-0 bg-[var(--bg-soft)] text-[var(--slate)]">
                          <tr>
                            <th className="px-3 py-2">Parent</th>
                            <th className="px-3 py-2">Email</th>
                            <th className="px-3 py-2">Student</th>
                            <th className="px-3 py-2">Grade</th>
                            <th className="px-3 py-2 text-right">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--line)]">
                          {parsedCsv.previewRows.slice(0, 5).map((row, idx) => (
                            <tr key={idx} className={row.status === 'valid' ? '' : 'bg-red-50/50'}>
                              <td className="px-3 py-2 font-medium text-[var(--navy)]">{row.parent_name || '—'}</td>
                              <td className="px-3 py-2 text-[var(--slate)]">{row.parent_email || '—'}</td>
                              <td className="px-3 py-2 text-[var(--navy)]">{row.child_name || '—'}</td>
                              <td className="px-3 py-2 text-[var(--slate)]">{row.grade_level || '—'}</td>
                              <td className="px-3 py-2 text-right">
                                {row.status === 'valid' ? (
                                  <span className="inline-flex items-center text-emerald-700">
                                    <CheckCircle2 className="mr-1 h-3.5 w-3.5" aria-hidden /> Ready
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center text-red-600">
                                    <AlertCircle className="mr-1 h-3.5 w-3.5" aria-hidden /> Incomplete
                                  </span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )
            })()}

            {bulkNotice && (
              <div
                role="alert"
                className={`flex items-start gap-2 rounded-lg border p-3 text-xs ${
                  bulkNotice.type === 'success'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : 'border-red-200 bg-red-50 text-red-900'
                }`}
              >
                {bulkNotice.type === 'success' ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden />
                ) : (
                  <AlertCircle className="h-4 w-4 shrink-0 text-red-600" aria-hidden />
                )}
                <span>{bulkNotice.message}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                disabled={bulkImporting}
                onClick={() => setBulkModalOpen(false)}
              >
                Cancel
              </Button>
              {(() => {
                const validCount = parsedCsv ? parsedCsv.previewRows.filter((r) => r.status === 'valid').length : 0
                return (
                  <Button
                    type="button"
                    disabled={bulkImporting || !parsedCsv || validCount === 0}
                    onClick={handleExecuteBulkImport}
                  >
                    {bulkImporting
                      ? 'Importing roster…'
                      : parsedCsv
                        ? `Import ${validCount} ${validCount === 1 ? 'student' : 'students'}`
                        : 'Import Roster'}
                  </Button>
                )
              })()}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
