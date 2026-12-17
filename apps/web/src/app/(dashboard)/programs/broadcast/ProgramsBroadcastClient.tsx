'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import {
  Bell,
  ChevronLeft,
  Mail,
  MapPin,
  MessageSquare,
  Plus,
  Send,
  X,
} from 'lucide-react'
import type { Program } from '@/lib/classes'

const DELIVERY_CHANNELS = ['SMS', 'Email', 'Portal Notice'] as const
type DeliveryChannel = (typeof DELIVERY_CHANNELS)[number]

interface DispatchRecord {
  id: string
  programId: string
  title: string
  message: string
  channels: DeliveryChannel[]
  sentAt: string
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
  const [programId, setProgramId] = useState(programs[0]?.id ?? '')
  const [title, setTitle] = useState('')
  const [message, setMessage] = useState('')
  const [channels, setChannels] = useState<DeliveryChannel[]>(['Portal Notice'])
  const [dispatches, setDispatches] = useState<DispatchRecord[]>([])
  const [error, setError] = useState('')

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
      },
      ...current,
    ])
    setTitle('')
    setMessage('')
    setChannels(['Portal Notice'])
    closeComposer()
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
        <button
          type="button"
          onClick={() => setIsComposerOpen(true)}
          disabled={programs.length === 0}
          className="inline-flex items-center justify-center gap-2 rounded-[7px] bg-[var(--navy)] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[var(--navy-hover)] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Compose broadcast
        </button>
      </header>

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
    </div>
  )
}
