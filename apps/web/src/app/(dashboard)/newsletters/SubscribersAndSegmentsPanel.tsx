'use client'

import { useId, useState, type ChangeEvent, type FormEvent } from 'react'
import { Plus, Trash2, Upload } from 'lucide-react'
import {
  AUDIENCE_TAG_LABELS,
  parseExternalAudienceCsv,
  VALID_AUDIENCE_TAGS,
  type ExternalAudienceTag,
  type ExternalContact,
} from '@/lib/external-audience'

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
  'inline-flex items-center justify-center gap-2 rounded-lg bg-[var(--navy)] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[var(--navy-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--emerald)] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50'
const field =
  'w-full rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--navy)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--emerald)]'
const card = 'rounded-[12px] border border-[var(--line)] bg-white p-4 sm:p-5'

export default function SubscribersAndSegmentsPanel({
  contacts,
  counts,
  loading,
  onAddSingle,
  onBulkImport,
  onDelete,
}: {
  contacts: ExternalContact[]
  counts: SubscriberCounts | null
  loading: boolean
  onAddSingle: (input: { name: string; email: string; tag: ExternalAudienceTag }) => Promise<boolean>
  onBulkImport: (contacts: Array<{ name: string; email: string; tag: ExternalAudienceTag }>) => Promise<boolean>
  onDelete: (id: string) => Promise<void>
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
  const [segmentFilter, setSegmentFilter] = useState<'all' | ExternalAudienceTag>('all')
  const [deletingId, setDeletingId] = useState<string | null>(null)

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

  const metricCards = [
    {
      key: 'enrolled',
      label: 'Enrolled Families',
      value: counts?.enrolled ?? 0,
      hint: 'Auto-synced from active cohorts',
    },
    {
      key: 'prospective',
      label: 'Prospective & Waitlist',
      value: counts?.prospective ?? contacts.filter((c) => c.tag === 'prospective').length,
      hint: counts?.inquirySynced ? `${counts.inquirySynced} admissions inquiries synced` : 'Inquiries & waitlist signups',
    },
    {
      key: 'grant_donor',
      label: 'Grant Donors',
      value: counts?.grant_donor ?? contacts.filter((c) => c.tag === 'grant_donor').length,
      hint: 'DEKKO & philanthropic sponsors',
    },
    {
      key: 'community',
      label: 'Community Supporters',
      value: counts?.community ?? contacts.filter((c) => c.tag === 'community').length,
      hint: 'Local supporters & friends',
    },
    {
      key: 'alumni',
      label: 'Alumni',
      value: counts?.alumni ?? contacts.filter((c) => c.tag === 'alumni').length,
      hint: `${counts?.volunteer ?? contacts.filter((c) => c.tag === 'volunteer').length} volunteers`,
    },
  ]

  const filteredContacts = segmentFilter === 'all' ? contacts : contacts.filter((c) => c.tag === segmentFilter)

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {metricCards.map((m) => (
          <div key={m.key} className={card}>
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--slate)]">{m.label}</p>
            <p className="mt-1.5 text-2xl font-bold text-[var(--navy)]">{loading ? '—' : m.value}</p>
            <p className="mt-1 text-xs text-[var(--slate)]">{m.hint}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className={card} aria-labelledby={`${uid}-add`}>
          <h2 id={`${uid}-add`} className="text-base font-bold text-[var(--navy)]">
            Add Subscriber
          </h2>
          <p className="mt-1 text-xs text-[var(--slate)]">
            Add a donor, prospective parent, volunteer, or community supporter directly to your school list.
          </p>
          <form className="mt-4 space-y-3" onSubmit={(e) => void handleAddSingle(e)}>
            <label className="block text-sm font-medium text-[var(--navy)]">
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
            <label className="block text-sm font-medium text-[var(--navy)]">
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
            <label className="block text-sm font-medium text-[var(--navy)]">
              Audience Segment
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
            <button type="submit" className={btnPrimary} disabled={savingSingle || !name.trim() || !email.trim()}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              {savingSingle ? 'Saving...' : 'Add to Segment'}
            </button>
          </form>
        </section>

        <section className={card} aria-labelledby={`${uid}-csv`}>
          <h2 id={`${uid}-csv`} className="text-base font-bold text-[var(--navy)]">
            One-Click Mailchimp &amp; CSV Import
          </h2>
          <p id={`${uid}-format`} className="mt-1 text-xs text-[var(--slate)]">
            Supports Mailchimp exports (<code>Email Address,First Name,Last Name,Tags</code>) or <code>name,email,tag</code>.
            Contacts are saved permanently to your school.
          </p>
          <form className="mt-4 space-y-3" onSubmit={(e) => void importCsv(e)}>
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
              className={`rounded-xl border border-dashed p-4 text-center transition-colors ${
                dragActive ? 'border-[var(--emerald)] bg-[var(--emerald-tint)]' : 'border-[var(--line)] bg-[var(--bg-soft)]'
              }`}
            >
              <Upload className="mx-auto h-5 w-5 text-[var(--slate)]" aria-hidden="true" />
              <p className="mt-1.5 text-xs font-medium text-[var(--navy)]">
                Drag and drop your Mailchimp CSV here, or{' '}
                <label className="cursor-pointer font-semibold text-emerald-700 underline underline-offset-2">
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
            <label className="block text-sm font-medium text-[var(--navy)]">
              CSV contents
              <textarea
                className={`${field} mt-1 font-mono text-xs`}
                rows={4}
                value={csvText}
                aria-describedby={`${uid}-format`}
                placeholder={'name,email,tag\nDEKKO Foundation,grants@dekko.org,grant_donor'}
                disabled={reading || importing}
                onChange={(event) => setCsvText(event.target.value)}
              />
            </label>
            <button type="submit" className={btnPrimary} disabled={reading || importing || !csvText.trim()}>
              {importing ? 'Importing...' : reading ? 'Reading CSV...' : 'Import & Save Contacts'}
            </button>
            {errors.length > 0 && (
              <ul role="alert" className="space-y-1 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                {errors.map((error) => (
                  <li key={error}>{error}</li>
                ))}
              </ul>
            )}
          </form>
        </section>
      </div>

      <section className={card} aria-labelledby={`${uid}-directory`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id={`${uid}-directory`} className="text-base font-bold text-[var(--navy)]">
              Subscriber Directory ({filteredContacts.length})
            </h2>
            <p className="text-xs text-[var(--slate)]">
              Persisted external contacts across your microschool segments.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setSegmentFilter('all')}
              className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                segmentFilter === 'all'
                  ? 'border-[var(--emerald)] bg-[var(--emerald-tint)] text-emerald-900'
                  : 'border-[var(--line)] bg-white text-[var(--slate)] hover:bg-[var(--bg-soft)]'
              }`}
            >
              All ({contacts.length})
            </button>
            {VALID_AUDIENCE_TAGS.map((t) => {
              const count = contacts.filter((c) => c.tag === t).length
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => setSegmentFilter(t)}
                  className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                    segmentFilter === t
                      ? 'border-[var(--emerald)] bg-[var(--emerald-tint)] text-emerald-900'
                      : 'border-[var(--line)] bg-white text-[var(--slate)] hover:bg-[var(--bg-soft)]'
                  }`}
                >
                  {AUDIENCE_TAG_LABELS[t]} ({count})
                </button>
              )
            })}
          </div>
        </div>

        {loading ? (
          <p className="mt-4 text-sm text-[var(--slate)]">Loading subscribers...</p>
        ) : filteredContacts.length === 0 ? (
          <p className="mt-4 text-sm text-[var(--slate)]">
            No external subscribers in this segment yet. Add a contact above, import a CSV, or share your Public Subscribe Link.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--line)] text-xs font-semibold uppercase tracking-wide text-[var(--slate)]">
                  <th className="py-2 pr-3">Name</th>
                  <th className="py-2 pr-3">Email</th>
                  <th className="py-2 pr-3">Segment</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {filteredContacts.map((contact) => (
                  <tr key={contact.id}>
                    <td className="py-2.5 pr-3 font-medium text-[var(--navy)]">{contact.name}</td>
                    <td className="py-2.5 pr-3 text-[var(--slate)]">{contact.email}</td>
                    <td className="py-2.5 pr-3">
                      <span className="inline-flex rounded-full border border-[var(--line)] bg-[var(--bg-soft)] px-2.5 py-0.5 text-xs font-medium text-[var(--navy)]">
                        {AUDIENCE_TAG_LABELS[contact.tag]}
                      </span>
                    </td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        aria-label={`Remove ${contact.name}`}
                        disabled={deletingId === contact.id}
                        onClick={async () => {
                          setDeletingId(contact.id)
                          await onDelete(contact.id)
                          setDeletingId(null)
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] bg-white px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
