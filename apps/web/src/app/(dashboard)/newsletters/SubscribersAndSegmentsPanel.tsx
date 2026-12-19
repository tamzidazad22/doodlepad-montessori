'use client'

import { useId, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Plus, Trash2, Upload, X, ChevronDown, UserPlus, Database } from 'lucide-react'
import {
  AUDIENCE_TAG_LABELS,
  parseExternalAudienceCsv,
  VALID_AUDIENCE_TAGS,
  type AudienceGroup,
  type ExternalAudienceTag,
  type ExternalContact,
} from '@/lib/external-audience'

export type DatabaseContact = {
  id: string
  name: string
  email: string
  category: string
}

export type SubscriberCounts = {
  enrolled: number
  prospective: number
  prospectiveSubscribers: number
  inquirySynced: number
  grant_donor: number
  community: number
  volunteer: number
  alumni: number
  totalExternal: number
}

const btnPrimary =
  'inline-flex items-center justify-center gap-2 rounded-[7px] border-2 border-[#0F172A] bg-[#0F172A] px-4 py-2 text-sm font-bold text-white shadow-[3px_3px_0_#0F172A] transition-all hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-[#1B2A4A] hover:shadow-[5px_5px_0_#0F172A] active:translate-x-0 active:translate-y-0 active:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 disabled:translate-x-0 disabled:translate-y-0 disabled:shadow-none'
const field =
  'w-full rounded-[7px] border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0F172A] focus-visible:border-[#0F172A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]'
const card = 'rounded-[12px] border border-slate-200 bg-white p-4 sm:p-5 shadow-sm'

export default function SubscribersAndSegmentsPanel({
  contacts,
  allContacts,
  counts,
  loading,
  audienceGroups,
  loadingGroups,
  onAddSingle,
  onBulkImport,
  onDelete,
  onCreateGroup,
  onDeleteGroup,
}: {
  contacts: ExternalContact[]
  allContacts: DatabaseContact[]
  counts: SubscriberCounts | null
  loading: boolean
  audienceGroups: AudienceGroup[]
  loadingGroups: boolean
  onAddSingle: (input: { name: string; email: string; tag: ExternalAudienceTag }) => Promise<boolean>
  onBulkImport: (contacts: Array<{ name: string; email: string; tag: ExternalAudienceTag }>) => Promise<boolean>
  onDelete: (id: string) => Promise<void>
  onCreateGroup: (input: { name: string; description?: string; members: string[] }) => Promise<boolean>
  onDeleteGroup: (id: string) => Promise<void>
}) {
  const uid = useId()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [tag, setTag] = useState<ExternalAudienceTag>('prospective')
  const [savingSingle, setSavingSingle] = useState(false)

  const [csvText, setCsvText] = useState('')
  const [errors, setErrors] = useState<string[]>([])
  const [reading, setReading] = useState(false)
  const [importing, setImporting] = useState(false)
  const [dragActive, setDragActive] = useState(false)
  const [segmentFilter, setSegmentFilter] = useState<'all' | 'enrolled' | ExternalAudienceTag>('all')
  const [deletingId, setDeletingId] = useState<string | null>(null)

  const [showAddPanel, setShowAddPanel] = useState(false)
  const [showAddMenu, setShowAddMenu] = useState(false)
  const [addMode, setAddMode] = useState<'single' | 'csv' | 'database'>('single')
  const [dbSelectedIds, setDbSelectedIds] = useState<string[]>([])
  const [dbSearch, setDbSearch] = useState('')
  const [dbTag, setDbTag] = useState<ExternalAudienceTag>('community')
  const [importingDb, setImportingDb] = useState(false)

  const [showGroupForm, setShowGroupForm] = useState(false)
  const groupNameInputRef = useRef<HTMLInputElement>(null)
  const [groupName, setGroupName] = useState('')
  const [groupDescription, setGroupDescription] = useState('')
  const [selectedGroupEmails, setSelectedGroupEmails] = useState<string[]>([])
  const [contactSearch, setContactSearch] = useState('')
  const [extraGroupEmails, setExtraGroupEmails] = useState('')
  const [savingGroup, setSavingGroup] = useState(false)
  const [deletingGroupId, setDeletingGroupId] = useState<string | null>(null)

  function toggleGroupEmail(emailAddr: string) {
    const clean = emailAddr.trim().toLowerCase()
    setSelectedGroupEmails((prev) => (prev.includes(clean) ? prev.filter((e) => e !== clean) : [...prev, clean]))
  }

  async function handleCreateGroup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const parsedExtras = extraGroupEmails
      .split(/[\s,;]+/)
      .map((e) => e.trim().toLowerCase())
      .filter((e) => e.includes('@'))
    const allEmails = [...new Set([...selectedGroupEmails, ...parsedExtras])]
    if (!groupName.trim()) {
      groupNameInputRef.current?.focus()
      return
    }
    if (allEmails.length === 0) return
    setSavingGroup(true)
    const ok = await onCreateGroup({
      name: groupName.trim(),
      description: groupDescription.trim() || undefined,
      members: allEmails,
    })
    setSavingGroup(false)
    if (ok) {
      setGroupName('')
      setGroupDescription('')
      setSelectedGroupEmails([])
      setContactSearch('')
      setExtraGroupEmails('')
      setShowGroupForm(false)
    }
  }

  async function handleAddSingle(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!name.trim() || !email.trim()) return
    setSavingSingle(true)
    const ok = await onAddSingle({ name: name.trim(), email: email.trim().toLowerCase(), tag })
    setSavingSingle(false)
    if (ok) {
      setName('')
      setEmail('')
    }
  }

  async function readCsvFile(file: File) {
    setReading(true)
    setErrors([])
    try {
      setCsvText(await file.text())
    } catch {
      setErrors(['Could not read the CSV file. Choose it again or paste the CSV below.'])
    } finally {
      setReading(false)
    }
  }

  async function readCsv(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (!file) return
    await readCsvFile(file)
  }

  async function importCsv(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const result = parseExternalAudienceCsv(csvText)
    if (result.contacts.length === 0) {
      setErrors(result.errors.length ? result.errors : ['Add at least one contact below the header row.'])
      return
    }
    setImporting(true)
    const ok = await onBulkImport(result.contacts.map((c) => ({ name: c.name, email: c.email, tag: c.tag })))
    setImporting(false)
    if (ok) {
      setErrors(result.errors)
      setCsvText('')
    }
  }

  const enrolledContacts = allContacts.filter((c) => c.category === 'Enrolled Family')
  const filteredContacts: Array<{
    id: string
    name: string
    email: string
    segmentLabel: string
    isEnrolled: boolean
  }> =
    segmentFilter === 'enrolled'
      ? enrolledContacts.map((c) => ({
          id: c.id,
          name: c.name,
          email: c.email,
          segmentLabel: 'Enrolled Family',
          isEnrolled: true,
        }))
      : (segmentFilter === 'all' ? contacts : contacts.filter((c) => c.tag === segmentFilter)).map((c) => ({
          id: c.id,
          name: c.name,
          email: c.email,
          segmentLabel: AUDIENCE_TAG_LABELS[c.tag],
          isEnrolled: false,
        }))

  return (
    <div className="space-y-5">
      {showAddPanel && (
        <section className="rounded-[12px] border border-slate-200 bg-white p-5 shadow-sm" aria-labelledby={`${uid}-add-panel`}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="flex flex-wrap items-center gap-3">
              <h2 id={`${uid}-add-panel`} className="text-base font-bold text-[#0F172A]">
                Add subscribers to directory
              </h2>
              <div role="tablist" aria-label="Add subscriber mode" className="inline-flex gap-1 rounded-[7px] border border-slate-200 bg-slate-100 p-1">
                <button
                  type="button"
                  role="tab"
                  aria-selected={addMode === 'single'}
                  onClick={() => setAddMode('single')}
                  className={`rounded-[5px] px-3 py-1.5 text-xs transition-all ${
                    addMode === 'single'
                      ? 'bg-white font-bold text-[#0F172A] shadow-sm'
                      : 'font-semibold text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  Single contact
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={addMode === 'csv'}
                  onClick={() => setAddMode('csv')}
                  className={`rounded-[5px] px-3 py-1.5 text-xs transition-all ${
                    addMode === 'csv'
                      ? 'bg-white font-bold text-[#0F172A] shadow-sm'
                      : 'font-semibold text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  Import CSV
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={addMode === 'database'}
                  onClick={() => setAddMode('database')}
                  className={`rounded-[5px] px-3 py-1.5 text-xs transition-all ${
                    addMode === 'database'
                      ? 'bg-white font-bold text-[#0F172A] shadow-sm'
                      : 'font-semibold text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  Pick from school database
                </button>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowAddPanel(false)}
              aria-label="Close add subscribers panel"
              className="inline-flex items-center gap-1 rounded-[7px] border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 hover:text-[#0F172A]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              Close
            </button>
          </div>

          {addMode === 'single' ? (
            <div className="mt-4">
              <form className="space-y-3" onSubmit={(e) => void handleAddSingle(e)}>
                <div className="grid gap-3 sm:grid-cols-3">
                  <label className="block text-sm font-medium text-[#0F172A]">
                    Name
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Jordan Taylor"
                      className={`${field} mt-1`}
                    />
                  </label>
                  <label className="block text-sm font-medium text-[#0F172A]">
                    Email
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="jordan@example.com"
                      className={`${field} mt-1`}
                    />
                  </label>
                  <label className="block text-sm font-medium text-[#0F172A]">
                    Audience segment
                    <select
                      value={tag}
                      onChange={(e) => setTag(e.target.value as ExternalAudienceTag)}
                      className={`${field} mt-1`}
                    >
                      {VALID_AUDIENCE_TAGS.map((t) => (
                        <option key={t} value={t}>
                          {AUDIENCE_TAG_LABELS[t]}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <button type="submit" className={btnPrimary} disabled={savingSingle || !name.trim() || !email.trim()}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  {savingSingle ? 'Saving...' : 'Add to segment'}
                </button>
              </form>
            </div>
          ) : addMode === 'csv' ? (
            <div className="mt-4">
              <p id={`${uid}-format`} className="text-xs text-[#64748B]">
                Supports CSV exports with name, email, and optional tags.
              </p>
              <form className="mt-3 space-y-3" onSubmit={(e) => void importCsv(e)}>
                <div
                  onDragOver={(e) => {
                    e.preventDefault()
                    setDragActive(true)
                  }}
                  onDragLeave={() => setDragActive(false)}
                  onDrop={(e) => {
                    e.preventDefault()
                    setDragActive(false)
                    const dropped = e.dataTransfer.files?.[0]
                    if (dropped) void readCsvFile(dropped)
                  }}
                  className={`rounded-[12px] border border-dashed p-4 text-center transition-colors ${
                    dragActive ? 'border-[#10B981] bg-[rgba(16,185,129,0.13)]' : 'border-[#CBD5E1] bg-[#F1F5F9]'
                  }`}
                >
                  <Upload className="mx-auto h-5 w-5 text-[#64748B]" aria-hidden="true" />
                  <p className="mt-1.5 text-xs font-medium text-[#0F172A]">
                    Drag and drop your contacts CSV here, or{' '}
                    <label className="cursor-pointer font-semibold text-[#0E9E72] underline underline-offset-2">
                      browse file
                      <input
                        type="file"
                        accept=".csv,text/csv"
                        aria-describedby={`${uid}-format`}
                        className="sr-only"
                        disabled={reading || importing}
                        onChange={(event) => void readCsv(event)}
                      />
                    </label>
                  </p>
                </div>
                <label className="block text-sm font-medium text-[#0F172A]">
                  CSV contents
                  <textarea
                    className={`${field} mt-1 font-mono text-xs`}
                    rows={4}
                    value={csvText}
                    aria-describedby={`${uid}-format`}
                    placeholder={'name, email, tag\nJordan Taylor, jordan@example.com, community'}
                    disabled={reading || importing}
                    onChange={(event) => setCsvText(event.target.value)}
                  />
                </label>
                <button type="submit" className={btnPrimary} disabled={reading || importing || !csvText.trim()}>
                  {importing ? 'Importing...' : reading ? 'Reading CSV...' : 'Import contacts CSV'}
                </button>
                {errors.length > 0 && (
                  <ul role="alert" className="space-y-1 rounded-[7px] border border-[#DC2626]/30 bg-[#FEF2F2] p-3 text-xs text-[#DC2626]">
                    {errors.map((error) => (
                      <li key={error}>{error}</li>
                    ))}
                  </ul>
                )}
              </form>
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-[#64748B]">
                  Check contacts from your school database to add them to an audience segment.
                </p>
                <div className="flex items-center gap-2">
                  <label htmlFor={`${uid}-db-tag`} className="text-xs font-semibold text-[#0F172A]">
                    Audience segment:
                  </label>
                  <select
                    id={`${uid}-db-tag`}
                    value={dbTag}
                    onChange={(e) => setDbTag(e.target.value as ExternalAudienceTag)}
                    className="rounded-[7px] border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-bold text-[#0F172A] outline-none transition focus:border-[#0F172A] focus:ring-2 focus:ring-[#10B981]"
                  >
                    {VALID_AUDIENCE_TAGS.map((t) => (
                      <option key={t} value={t}>
                        {AUDIENCE_TAG_LABELS[t]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {(() => {
                const q = dbSearch.trim().toLowerCase()
                const filtered = q
                  ? allContacts.filter(
                      (c) =>
                        c.name.toLowerCase().includes(q) ||
                        c.email.toLowerCase().includes(q) ||
                        c.category.toLowerCase().includes(q),
                    )
                  : allContacts

                return (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="relative flex-1">
                        <input
                          type="search"
                          value={dbSearch}
                          onChange={(e) => setDbSearch(e.target.value)}
                          placeholder="Search database contacts by name or email..."
                          aria-label="Search database contacts"
                          className={field}
                        />
                      </div>
                      {filtered.length > 0 && (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              const toAdd = filtered.map((c) => c.id)
                              setDbSelectedIds((prev) => [...new Set([...prev, ...toAdd])])
                            }}
                            className="rounded-[6px] border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-[#0F172A] hover:bg-slate-100"
                          >
                            Select all ({filtered.length})
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const toRemove = new Set(filtered.map((c) => c.id))
                              setDbSelectedIds((prev) => prev.filter((id) => !toRemove.has(id)))
                            }}
                            className="rounded-[6px] border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                          >
                            Deselect all
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="max-h-60 overflow-y-auto rounded-[8px] border border-slate-200 bg-white divide-y divide-slate-100">
                      {allContacts.length === 0 ? (
                        <p className="px-3 py-4 text-xs text-slate-500">
                          No database contacts found.
                        </p>
                      ) : filtered.length === 0 ? (
                        <p className="px-3 py-4 text-xs text-slate-500">
                          No contacts match &ldquo;{dbSearch}&rdquo;.
                        </p>
                      ) : (
                        filtered.map((c) => {
                          const checked = dbSelectedIds.includes(c.id)
                          return (
                            <label
                              key={c.id}
                              className="flex cursor-pointer items-center justify-between gap-3 px-3 py-2 text-xs hover:bg-slate-50"
                            >
                              <span className="flex min-w-0 items-center gap-2.5">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => {
                                    setDbSelectedIds((prev) =>
                                      prev.includes(c.id)
                                        ? prev.filter((id) => id !== c.id)
                                        : [...prev, c.id],
                                    )
                                  }}
                                  className="h-4 w-4 shrink-0 rounded-[4px] border border-slate-300 text-[#10B981] focus:ring-[#10B981]"
                                />
                                <span className="truncate font-semibold text-[#0F172A]">{c.name}</span>
                                <span className="truncate text-slate-500">&lt;{c.email}&gt;</span>
                              </span>
                              <span className="shrink-0 rounded-[4px] border border-slate-200 bg-[#F1F5F9] px-2 py-0.5 text-[11px] font-semibold text-[#475569]">
                                {c.category}
                              </span>
                            </label>
                          )
                        })
                      )}
                    </div>

                    <div className="flex items-center gap-3 pt-2">
                      <button
                        type="submit"
                        disabled={importingDb || dbSelectedIds.length === 0}
                        onClick={async () => {
                          const selected = allContacts.filter((c) => dbSelectedIds.includes(c.id))
                          if (selected.length === 0) return
                          setImportingDb(true)
                          const ok = await onBulkImport(
                            selected.map((c) => ({
                              name: c.name,
                              email: c.email,
                              tag: dbTag,
                            })),
                          )
                          setImportingDb(false)
                          if (ok) {
                            setDbSelectedIds([])
                            setShowAddPanel(false)
                          }
                        }}
                        className={btnPrimary}
                      >
                        <Plus className="h-4 w-4" aria-hidden="true" />
                        {importingDb
                          ? 'Adding...'
                          : `Add ${dbSelectedIds.length} contact${dbSelectedIds.length === 1 ? '' : 's'} to ${AUDIENCE_TAG_LABELS[dbTag]}`}
                      </button>
                    </div>
                  </div>
                )
              })()}
            </div>
          )}
        </section>
      )}

      <section className={card} aria-labelledby={`${uid}-directory`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id={`${uid}-directory`} className="text-base font-bold text-[#0F172A]">
              Subscriber directory ({filteredContacts.length})
            </h2>
            <p className="text-xs text-[#64748B]">
              Manage subscriber segments.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <label htmlFor="subscriber-segment-filter" className="text-xs font-semibold text-[#64748B]">
                Filter segment:
              </label>
              <select
                id="subscriber-segment-filter"
                value={segmentFilter}
                onChange={(e) => setSegmentFilter(e.target.value as ExternalAudienceTag | 'all' | 'enrolled')}
                className="rounded-[7px] border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-bold text-[#0F172A] outline-none transition focus:border-[#0F172A] focus:ring-2 focus:ring-[#10B981]"
              >
                <option value="all">All external subscribers ({contacts.length})</option>
                <option value="enrolled">Enrolled families ({loading ? '—' : (counts?.enrolled ?? enrolledContacts.length)})</option>
                {VALID_AUDIENCE_TAGS.map((t) => (
                  <option key={t} value={t}>
                    {AUDIENCE_TAG_LABELS[t]} ({contacts.filter((c) => c.tag === t).length})
                  </option>
                ))}
              </select>
            </div>
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowAddMenu((v) => !v)}
                className={btnPrimary}
                aria-expanded={showAddMenu}
                aria-haspopup="menu"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Add</span>
                <ChevronDown className="h-3.5 w-3.5 text-white/80" aria-hidden="true" />
              </button>

              {showAddMenu && (
                <>
                  <div
                    className="fixed inset-0 z-10"
                    onClick={() => setShowAddMenu(false)}
                    aria-hidden="true"
                  />
                  <div className="absolute right-0 top-full z-20 mt-1 w-56 rounded-[10px] border border-[#E2E8F0] bg-white p-1.5 shadow-lg">
                    <button
                      type="button"
                      onClick={() => {
                        setAddMode('single')
                        setShowAddPanel(true)
                        setShowAddMenu(false)
                      }}
                      className="flex w-full items-center gap-2.5 rounded-[7px] px-3 py-2 text-left text-xs font-semibold text-[#0F172A] hover:bg-[#F1F5F9]"
                    >
                      <UserPlus className="h-4 w-4 text-[#10B981]" aria-hidden="true" />
                      Single contact
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAddMode('csv')
                        setShowAddPanel(true)
                        setShowAddMenu(false)
                      }}
                      className="flex w-full items-center gap-2.5 rounded-[7px] px-3 py-2 text-left text-xs font-semibold text-[#0F172A] hover:bg-[#F1F5F9]"
                    >
                      <Upload className="h-4 w-4 text-[#10B981]" aria-hidden="true" />
                      Import CSV
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAddMode('database')
                        setShowAddPanel(true)
                        setShowAddMenu(false)
                      }}
                      className="flex w-full items-center gap-2.5 rounded-[7px] px-3 py-2 text-left text-xs font-semibold text-[#0F172A] hover:bg-[#F1F5F9]"
                    >
                      <Database className="h-4 w-4 text-[#10B981]" aria-hidden="true" />
                      Pick from school database
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {loading ? (
          <p className="mt-4 text-sm text-[#64748B]">Loading subscribers...</p>
        ) : filteredContacts.length === 0 ? (
          <p className="mt-4 text-sm text-[#64748B]">
            {segmentFilter === 'enrolled'
              ? 'No active enrolled families yet.'
              : 'No subscribers in this segment yet.'}
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto rounded-[12px] border border-[#E2E8F0]">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-bold uppercase tracking-wide text-[#64748B]">
                  <th className="px-3 py-2.5">Name</th>
                  <th className="px-3 py-2.5">Email</th>
                  <th className="px-3 py-2.5">Segment</th>
                  <th className="px-3 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {filteredContacts.map((contact) => (
                  <tr key={contact.id} className="hover:bg-[#F8FAFC]">
                    <td className="px-3 py-2.5 font-medium text-[#0F172A]">{contact.name}</td>
                    <td className="px-3 py-2.5 text-[#64748B]">{contact.email}</td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`inline-flex rounded-[6px] border px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider ${
                          contact.isEnrolled
                            ? 'border-[#10B981]/30 bg-[#ECFDF5] text-[#0E9E72]'
                            : 'border-[#E2E8F0] bg-[#F1F5F9] text-[#0F172A]'
                        }`}
                      >
                        {contact.segmentLabel}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {contact.isEnrolled ? (
                        <span className="inline-flex rounded-[6px] border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-500">
                          Synced from active cohorts
                        </span>
                      ) : (
                        <button
                          type="button"
                          aria-label={`Remove ${contact.name}`}
                          disabled={deletingId === contact.id}
                          onClick={async () => {
                            setDeletingId(contact.id)
                            await onDelete(contact.id)
                            setDeletingId(null)
                          }}
                          className="inline-flex items-center gap-1 rounded-[7px] border border-[#CBD5E1] bg-white px-2.5 py-1 text-xs font-bold text-[#DC2626] hover:bg-[#FEF2F2] disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Remove
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className={card} aria-labelledby={`${uid}-groups`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id={`${uid}-groups`} className="text-base font-bold text-[#0F172A]">
              Custom audience groups ({audienceGroups.length})
            </h2>
            <p className="text-xs text-[#64748B]">
              Reusable recipient lists for broadcasts.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowGroupForm((v) => !v)}
            className={btnPrimary}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {showGroupForm ? 'Close form' : 'Create audience group'}
          </button>
        </div>

        {showGroupForm && (
          <form
            onSubmit={(e) => void handleCreateGroup(e)}
            className="mt-4 space-y-3 rounded-[12px] border border-[#CBD5E1] bg-[#F8FAFC] p-4"
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm font-medium text-[#0F172A]">
                Group name
                <input
                  ref={groupNameInputRef}
                  type="text"
                  required
                  maxLength={80}
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                  placeholder="e.g., Summer Camp 2027 Leads"
                  className={`${field} mt-1`}
                />
              </label>
              <label className="block text-sm font-medium text-[#0F172A]">
                Description (optional)
                <input
                  type="text"
                  maxLength={240}
                  value={groupDescription}
                  onChange={(e) => setGroupDescription(e.target.value)}
                  placeholder="e.g., Parents who toured campus for summer camp"
                  className={`${field} mt-1`}
                />
              </label>
            </div>

            {(() => {
              const q = contactSearch.trim().toLowerCase()
              const filteredDbContacts = q
                ? allContacts.filter(
                    (c) =>
                      c.name.toLowerCase().includes(q) ||
                      c.email.toLowerCase().includes(q) ||
                      c.category.toLowerCase().includes(q),
                  )
                : allContacts

              return (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                      Pick contacts from database ({selectedGroupEmails.length} selected)
                    </p>
                    {filteredDbContacts.length > 0 && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const toAdd = filteredDbContacts.map((c) => c.email.trim().toLowerCase())
                            setSelectedGroupEmails((prev) => [...new Set([...prev, ...toAdd])])
                          }}
                          className="rounded-[6px] border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-[#0F172A] hover:bg-slate-100"
                        >
                          Select all ({filteredDbContacts.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const toRemove = new Set(filteredDbContacts.map((c) => c.email.trim().toLowerCase()))
                            setSelectedGroupEmails((prev) => prev.filter((e) => !toRemove.has(e)))
                          }}
                          className="rounded-[6px] border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                        >
                          Deselect all
                        </button>
                      </div>
                    )}
                  </div>

                  <input
                    type="search"
                    value={contactSearch}
                    onChange={(e) => setContactSearch(e.target.value)}
                    placeholder="Search contacts by name or email..."
                    aria-label="Search contacts by name or email"
                    className={field}
                  />

                  <div className="max-h-52 overflow-y-auto rounded-[8px] border border-slate-200 bg-white divide-y divide-slate-100">
                    {allContacts.length === 0 ? (
                      <p className="px-3 py-4 text-xs text-slate-500">
                        No contacts in the database yet. Add subscribers above or paste additional emails below.
                      </p>
                    ) : filteredDbContacts.length === 0 ? (
                      <p className="px-3 py-4 text-xs text-slate-500">
                        No contacts match &ldquo;{contactSearch}&rdquo;.
                      </p>
                    ) : (
                      filteredDbContacts.map((c) => {
                        const clean = c.email.trim().toLowerCase()
                        const checked = selectedGroupEmails.includes(clean)
                        return (
                          <label
                            key={c.id}
                            className="flex cursor-pointer items-center justify-between gap-3 px-3 py-2 text-xs hover:bg-slate-50"
                          >
                            <span className="flex min-w-0 items-center gap-2.5">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleGroupEmail(clean)}
                                className="h-4 w-4 shrink-0 rounded-[4px] border border-slate-300 text-[#10B981] focus:ring-[#10B981]"
                              />
                              <span className="truncate font-semibold text-[#0F172A]">{c.name}</span>
                              <span className="truncate text-slate-500">&lt;{clean}&gt;</span>
                            </span>
                            <span className="shrink-0 rounded-[4px] border border-slate-200 bg-[#F1F5F9] px-2 py-0.5 text-[11px] font-semibold text-[#475569]">
                              {c.category}
                            </span>
                          </label>
                        )
                      })
                    )}
                  </div>
                </div>
              )
            })()}

            <label className="block text-sm font-medium text-[#0F172A]">
              Additional emails (comma or newline separated)
              <textarea
                rows={2}
                value={extraGroupEmails}
                onChange={(e) => setExtraGroupEmails(e.target.value)}
                placeholder="parent1@example.com, donor@dekko.org"
                className={`${field} mt-1 font-mono text-xs`}
              />
            </label>

            {selectedGroupEmails.length === 0 && !extraGroupEmails.trim() ? (
              <p className="text-xs text-[#64748B]">Select at least one contact or enter an email address.</p>
            ) : !groupName.trim() ? (
              <p className="text-xs text-[#64748B]">Enter a group name to save.</p>
            ) : null}

            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                className={btnPrimary}
                disabled={savingGroup || (selectedGroupEmails.length === 0 && !extraGroupEmails.trim())}
              >
                {savingGroup ? 'Saving...' : 'Save audience group'}
              </button>
              <button
                type="button"
                onClick={() => setShowGroupForm(false)}
                className="inline-flex items-center justify-center rounded-[7px] border border-[#CBD5E1] bg-white px-4 py-2 text-sm font-bold text-[#0F172A] hover:bg-[#F1F5F9]"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {loadingGroups ? (
          <p className="mt-4 text-sm text-[#64748B]">Loading audience groups...</p>
        ) : audienceGroups.length === 0 ? (
          <p className="mt-4 text-sm text-[#64748B]">
            No custom audience groups yet. Create a group above to save reusable recipient lists for broadcasts.
          </p>
        ) : (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {audienceGroups.map((group) => (
              <div
                key={group.id}
                className="flex items-start justify-between gap-3 rounded-[12px] border border-slate-200 bg-[#F8FAFC] p-4 shadow-sm"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-bold text-[#0F172A]">{group.name}</h3>
                    <span className="rounded-[6px] border border-[#10B981]/30 bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-bold text-[#0E9E72]">
                      {group.members.length} {group.members.length === 1 ? 'member' : 'members'}
                    </span>
                  </div>
                  {group.description && (
                    <p className="mt-1 text-xs text-[#64748B]">{group.description}</p>
                  )}
                </div>
                <button
                  type="button"
                  aria-label={`Delete ${group.name}`}
                  disabled={deletingGroupId === group.id}
                  onClick={async () => {
                    setDeletingGroupId(group.id)
                    await onDeleteGroup(group.id)
                    setDeletingGroupId(null)
                  }}
                  className="inline-flex shrink-0 items-center gap-1 rounded-[7px] border border-[#CBD5E1] bg-white px-2.5 py-1 text-xs font-bold text-[#DC2626] hover:bg-[#FEF2F2] disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Delete
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
