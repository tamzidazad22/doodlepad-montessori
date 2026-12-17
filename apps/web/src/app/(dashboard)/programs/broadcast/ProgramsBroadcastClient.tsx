'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import {
  Bell,
  Check,
  ChevronLeft,
  Mail,
  MapPin,
  MessageSquare,
  Plus,
  Send,
  Upload,
  Users,
  X,
} from 'lucide-react'
import type { Program } from '@/lib/classes'
import {
  AUDIENCE_TAG_LABELS,
  parseExternalAudienceCsv,
  type ExternalAudienceTag,
  type ExternalContact,
} from '@/lib/external-audience'

const DELIVERY_CHANNELS = ['SMS', 'Email', 'Portal Notice'] as const
type DeliveryChannel = (typeof DELIVERY_CHANNELS)[number]

interface DispatchRecord {
  id: string
  programId: string
  title: string
  message: string
  channels: DeliveryChannel[]
  sentAt: string
  externalAudienceCount?: number
}

interface Props {
  schoolName: string
  programs: Program[]
}

const channelIcon = {
  SMS: MessageSquare,
  Email: Mail,
  'Portal Notice': Bell,
} satisfies Record<DeliveryChannel, typeof Bell>

export default function ProgramsBroadcastClient({ schoolName, programs }: Props) {
  const [isComposerOpen, setIsComposerOpen] = useState(false)
  const [isImportOpen, setIsImportOpen] = useState(false)
  const [programId, setProgramId] = useState(programs[0]?.id ?? '')
  const [title, setTitle] = useState('')
  const [message, setMessage] = useState('')
  const [channels, setChannels] = useState<DeliveryChannel[]>(['Portal Notice'])
  const [dispatches, setDispatches] = useState<DispatchRecord[]>([])
  const [error, setError] = useState('')

  // External audience state (Mailchimp replacement)
  const [externalContacts, setExternalContacts] = useState<ExternalContact[]>([])
  const [csvText, setCsvText] = useState('')
  const [importErrors, setImportErrors] = useState<string[]>([])
  const [importSuccessMessage, setImportSuccessMessage] = useState('')
  const [targetExternal, setTargetExternal] = useState(false)

  const programsById = useMemo(
    () => new Map(programs.map((program) => [program.id, program])),
    [programs],
  )

  const selectedProgram = programsById.get(programId)

  const closeComposer = () => {
    setIsComposerOpen(false)
    setError('')
  }

  const toggleChannel = (channel: DeliveryChannel) => {
    setChannels((current) =>
      current.includes(channel)
        ? current.filter((item) => item !== channel)
        : [...current, channel],
    )
  }

  const sendBroadcast = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')

    if (!programId || !selectedProgram) {
      setError('Choose one program before sending.')
      return
    }
    if (!title.trim() || !message.trim()) {
      setError('Add a title and message before sending.')
      return
    }
    if (channels.length === 0) {
      setError('Choose at least one delivery channel.')
      return
    }

    setDispatches((current) => [
      {
        id: `${programId}-${Date.now()}`,
        programId,
        title: title.trim(),
        message: message.trim(),
        channels,
        sentAt: new Date().toISOString(),
        externalAudienceCount: targetExternal ? externalContacts.length : 0,
      },
      ...current,
    ])
    setTitle('')
    setMessage('')
    setChannels(['Portal Notice'])
    setTargetExternal(false)
    closeComposer()
  }

  const handleParseAndImport = (textToParse: string) => {
    setImportErrors([])
    setImportSuccessMessage('')
    const { contacts, errors } = parseExternalAudienceCsv(textToParse)
    if (errors.length > 0) {
      setImportErrors(errors)
    }
    if (contacts.length > 0) {
      setExternalContacts(contacts)
      setImportSuccessMessage(`Imported ${contacts.length} external donor & community contacts.`)
    }
  }

  const loadSampleCsv = () => {
    const sample = [
      'name,email,tag',
      'DEKKO Foundation Liaison,grants@dekkofoundation.org,grant_donor',
      'Community Foundation of Noble County,info@cfnoble.org,grant_donor',
      'Sarah Jenkins,sjenkins@kendallville-garden.org,community',
      'Mark Henderson,mark.henderson@volunteer-network.org,volunteer',
      'Amanda Rivera,amanda.rivera@alumni-gardens.org,alumni',
    ].join('\n')
    setCsvText(sample)
    handleParseAndImport(sample)
  }

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = (event) => {
      const text = event.target?.result as string
      if (text) {
        setCsvText(text)
        handleParseAndImport(text)
      }
    }
    reader.readAsText(file)
  }

  return (
    <div className="mx-auto max-w-5xl space-y-7 pb-12">
      <header className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <Link
            href="/programs"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 transition-colors hover:text-[var(--navy)]"
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to programs
          </Link>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--navy)]">
            Program broadcasts
          </h1>
          <p className="max-w-2xl text-sm text-[var(--slate)]">
            Send focused updates to families enrolled in one {schoolName} program.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setIsImportOpen(true)}
            className="inline-flex items-center justify-center gap-2 rounded-[7px] border border-[var(--line)] bg-white px-3.5 py-2.5 text-sm font-semibold text-[var(--navy)] shadow-xs transition-colors hover:bg-slate-50"
          >
            <Upload className="h-4 w-4" aria-hidden="true" />
            Import External Audience (CSV)
          </button>
          <button
            type="button"
            onClick={() => setIsComposerOpen(true)}
            disabled={programs.length === 0}
            className="inline-flex items-center justify-center gap-2 rounded-[7px] bg-[var(--navy)] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[var(--navy-hover)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Compose broadcast
          </button>
        </div>
      </header>

      {externalContacts.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 px-5 py-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-900">
            <Users className="h-4 w-4 text-emerald-700" />
            <span>External Audience: {externalContacts.length} contacts loaded</span>
            <span className="font-normal text-emerald-700">
              ({externalContacts.filter((c) => c.tag === 'grant_donor').length} grant donors,{' '}
              {externalContacts.filter((c) => c.tag === 'community').length} community,{' '}
              {externalContacts.filter((c) => c.tag === 'volunteer').length} volunteers,{' '}
              {externalContacts.filter((c) => c.tag === 'alumni').length} alumni)
            </span>
          </div>
          <button
            type="button"
            onClick={() => setIsImportOpen(true)}
            className="text-xs font-semibold text-emerald-800 underline hover:text-emerald-950"
          >
            Manage external contacts
          </button>
        </div>
      )}

      <section className="rounded-[13px] border border-[var(--line)] bg-white shadow-sm">
        <div className="border-b border-[var(--line)] px-5 py-4 sm:px-6">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-[var(--navy)]">Dispatch log</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Each notice is limited to the selected program audience.
              </p>
            </div>
            <span className="rounded-full bg-[var(--bg-soft)] px-2.5 py-1 text-xs font-semibold text-slate-600">
              {dispatches.length} sent
            </span>
          </div>
        </div>

        {dispatches.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-[var(--bg-soft)]">
              <Send className="h-4 w-4 text-slate-500" aria-hidden="true" />
            </div>
            <h3 className="mt-4 text-sm font-semibold text-[var(--navy)]">No broadcasts sent</h3>
            <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">
              Compose an update and choose the single program whose families should receive it.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {dispatches.map((dispatch) => {
              const program = programsById.get(dispatch.programId)
              return (
                <article key={dispatch.id} className="space-y-3 px-5 py-5 sm:px-6">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-[var(--navy)]">
                        {dispatch.title}
                      </h3>
                      <p className="mt-1 text-sm leading-6 text-slate-600">{dispatch.message}</p>
                    </div>
                    <time className="shrink-0 text-xs text-slate-400" dateTime={dispatch.sentAt}>
                      {new Date(dispatch.sentAt).toLocaleString()}
                    </time>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                      <MapPin className="h-3 w-3" aria-hidden="true" />
                      {program?.name ?? 'Program'} families
                    </span>
                    {dispatch.externalAudienceCount ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-800">
                        <Users className="h-3 w-3" aria-hidden="true" />
                        +{dispatch.externalAudienceCount} external contacts
                      </span>
                    ) : null}
                    {dispatch.channels.map((channel) => {
                      const Icon = channelIcon[channel]
                      return (
                        <span
                          key={channel}
                          className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-soft)] px-2.5 py-1 text-xs font-medium text-slate-600"
                        >
                          <Icon className="h-3 w-3" aria-hidden="true" />
                          {channel}
                        </span>
                      )
                    })}
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </section>

      {isComposerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeComposer()
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="broadcast-composer-title"
            className="max-h-[calc(100vh-2rem)] w-full max-w-xl overflow-y-auto rounded-[13px] border border-[var(--line)] bg-white shadow-xl"
          >
            <form onSubmit={sendBroadcast}>
              <div className="flex items-start justify-between border-b border-[var(--line)] px-5 py-4 sm:px-6">
                <div>
                  <h2 id="broadcast-composer-title" className="text-lg font-bold text-[var(--navy)]">
                    Compose broadcast
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    This notice will reach families in one program only.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closeComposer}
                  aria-label="Close composer"
                  className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div className="space-y-5 px-5 py-5 sm:px-6">
                {error && (
                  <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-700">
                    {error}
                  </div>
                )}

                <div className="space-y-1.5">
                  <label htmlFor="broadcast-program" className="text-sm font-semibold text-[var(--navy)]">
                    Program audience
                  </label>
                  <select
                    id="broadcast-program"
                    value={programId}
                    onChange={(event) => setProgramId(event.target.value)}
                    required
                    className="w-full rounded-[7px] border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--navy)] outline-none transition focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                  >
                    <option value="" disabled>Choose a program</option>
                    {programs.map((program) => (
                      <option key={program.id} value={program.id}>
                        {program.name} · {program.meeting_location || 'Campus'}
                      </option>
                    ))}
                  </select>
                  {selectedProgram && (
                    <p className="text-xs text-slate-500">
                      Only families enrolled in {selectedProgram.name} will be included.
                    </p>
                  )}
                </div>

                {externalContacts.length > 0 && (
                  <div className="space-y-1.5 rounded-[7px] border border-emerald-200 bg-emerald-50/60 p-3">
                    <label className="flex cursor-pointer items-start gap-2 text-xs font-semibold text-emerald-950">
                      <input
                        type="checkbox"
                        checked={targetExternal}
                        onChange={(e) => setTargetExternal(e.target.checked)}
                        className="mt-0.5 h-4 w-4 rounded border-emerald-300 text-emerald-600 focus:ring-emerald-500"
                      />
                      <span>Also deliver to External Audience ({externalContacts.length} contacts)</span>
                    </label>
                    <p className="pl-6 text-[11px] text-emerald-700">
                      Replaces Mailchimp: Broadcast this update to imported grantors, donors, and community supporters.
                    </p>
                  </div>
                )}

                <fieldset className="space-y-2">
                  <legend className="text-sm font-semibold text-[var(--navy)]">Delivery channels</legend>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {DELIVERY_CHANNELS.map((channel) => {
                      const Icon = channelIcon[channel]
                      const selected = channels.includes(channel)
                      return (
                        <label
                          key={channel}
                          className={`flex cursor-pointer items-center gap-2 rounded-[7px] border px-3 py-2.5 text-sm font-medium transition-colors ${
                            selected
                              ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                              : 'border-[var(--line)] bg-white text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={selected}
                            onChange={() => toggleChannel(channel)}
                            className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                          />
                          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                          {channel}
                        </label>
                      )
                    })}
                  </div>
                </fieldset>

                <div className="space-y-1.5">
                  <label htmlFor="broadcast-title" className="text-sm font-semibold text-[var(--navy)]">
                    Title
                  </label>
                  <input
                    id="broadcast-title"
                    type="text"
                    value={title}
                    onChange={(event) => setTitle(event.target.value)}
                    maxLength={100}
                    required
                    placeholder="Weather update"
                    className="w-full rounded-[7px] border border-[var(--line)] bg-white px-3 py-2 text-sm text-[var(--navy)] placeholder:text-slate-400 outline-none transition focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-3">
                    <label htmlFor="broadcast-message" className="text-sm font-semibold text-[var(--navy)]">
                      Message
                    </label>
                    <span className="text-xs text-slate-400">{message.length}/500</span>
                  </div>
                  <textarea
                    id="broadcast-message"
                    value={message}
                    onChange={(event) => setMessage(event.target.value)}
                    rows={5}
                    maxLength={500}
                    required
                    placeholder="Share the essential details families need."
                    className="w-full resize-none rounded-[7px] border border-[var(--line)] bg-white px-3 py-2 text-sm leading-6 text-[var(--navy)] placeholder:text-slate-400 outline-none transition focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-[var(--line)] bg-slate-50 px-5 py-4 sm:px-6">
                <button
                  type="button"
                  onClick={closeComposer}
                  className="rounded-[7px] border border-[var(--line)] bg-white px-4 py-2 text-sm font-semibold text-slate-600 transition-colors hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 rounded-[7px] bg-[var(--navy)] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[var(--navy-hover)]"
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                  Send broadcast
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isImportOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setIsImportOpen(false)
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="import-audience-title"
            className="max-h-[calc(100vh-2rem)] w-full max-w-2xl overflow-y-auto rounded-[13px] border border-[var(--line)] bg-white shadow-xl"
          >
            <div className="flex items-start justify-between border-b border-[var(--line)] px-5 py-4 sm:px-6">
              <div>
                <h2 id="import-audience-title" className="text-lg font-bold text-[var(--navy)]">
                  Import External Audience (CSV)
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Import donor, volunteer, alumni, and community contact lists to replace Mailchimp.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsImportOpen(false)}
                aria-label="Close dialog"
                className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-5 px-5 py-5 sm:px-6">
              {importErrors.length > 0 && (
                <div className="space-y-1 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                  {importErrors.map((err, i) => (
                    <p key={i}>{err}</p>
                  ))}
                </div>
              )}

              {importSuccessMessage && (
                <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
                  <Check className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span>{importSuccessMessage}</span>
                </div>
              )}

              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-xs font-semibold text-[var(--navy)]">
                    CSV Format Instructions
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Columns: <code className="rounded bg-slate-100 px-1 py-0.5 font-mono">name,email,tag</code> (tags: <code className="rounded bg-slate-100 px-1 py-0.5 font-mono">grant_donor</code>, <code className="rounded bg-slate-100 px-1 py-0.5 font-mono">community</code>, <code className="rounded bg-slate-100 px-1 py-0.5 font-mono">volunteer</code>, <code className="rounded bg-slate-100 px-1 py-0.5 font-mono">alumni</code>).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={loadSampleCsv}
                  className="shrink-0 rounded-[7px] border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  Load sample contacts
                </button>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="csv-input" className="font-semibold text-[var(--navy)]">
                    Paste CSV Data or Upload File
                  </label>
                  <label className="cursor-pointer font-semibold text-emerald-700 hover:text-emerald-800">
                    <span>Upload .csv file</span>
                    <input
                      type="file"
                      accept=".csv,text/csv"
                      onChange={handleFileUpload}
                      className="sr-only"
                    />
                  </label>
                </div>
                <textarea
                  id="csv-input"
                  value={csvText}
                  onChange={(e) => setCsvText(e.target.value)}
                  rows={6}
                  placeholder={`name,email,tag\nJane Donor,jane@dekko.org,grant_donor\nBob Community,bob@local.org,community`}
                  className="w-full rounded-[7px] border border-[var(--line)] bg-slate-50/50 p-3 font-mono text-xs leading-relaxed text-[var(--navy)] outline-none transition focus:border-emerald-500 focus:bg-white"
                />
              </div>

              <button
                type="button"
                onClick={() => handleParseAndImport(csvText)}
                className="rounded-[7px] bg-[var(--navy)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--navy-hover)]"
              >
                Parse and load contacts
              </button>

              {externalContacts.length > 0 && (
                <div className="space-y-2 border-t border-slate-100 pt-2">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Loaded Contacts Preview ({externalContacts.length})
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        setExternalContacts([])
                        setCsvText('')
                        setImportSuccessMessage('')
                      }}
                      className="text-xs text-red-600 hover:underline"
                    >
                      Clear all
                    </button>
                  </div>
                  <div className="max-h-56 overflow-y-auto rounded-[7px] border border-[var(--line)]">
                    <table className="w-full text-left text-xs">
                      <thead className="sticky top-0 border-b border-slate-100 bg-slate-50 font-semibold text-slate-600">
                        <tr>
                          <th className="px-3 py-2">Name</th>
                          <th className="px-3 py-2">Email</th>
                          <th className="px-3 py-2">Tag</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {externalContacts.map((contact) => (
                          <tr key={contact.id} className="hover:bg-slate-50/50">
                            <td className="px-3 py-2 font-medium text-[var(--navy)]">{contact.name}</td>
                            <td className="px-3 py-2 text-slate-600">{contact.email}</td>
                            <td className="px-3 py-2">
                              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                                {AUDIENCE_TAG_LABELS[contact.tag] || contact.tag}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-[var(--line)] bg-slate-50 px-5 py-3 sm:px-6">
              <button
                type="button"
                onClick={() => setIsImportOpen(false)}
                className="rounded-[7px] bg-[var(--navy)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--navy-hover)]"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
