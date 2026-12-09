'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { formatShortcut, useModifierKeyLabel } from '@/lib/use-modifier-key'
import {
  Terminal,
  X,
  Send,
  Loader2,
  Check,
  ArrowRight,
  Mic,
  Lightbulb,
  Maximize2,
  Minimize2,
  Download,
  Square,
} from 'lucide-react'
import type { ModuleVisibility } from '@/lib/modules'
import {
  firstPlaceholderRange,
  getSuggestedPrompts,
  hasPlaceholder,
  type SuggestedPrompt,
} from '@/lib/copilot/suggested-prompts'
import {
  applyStreamChunk,
  initialStreamState,
  readSseChunks,
  type StreamState,
} from '@/lib/copilot/stream-client'

// Minimal Web Speech API typings so dictation stays strictly typed without `any`.
type SpeechRecognitionResultLike = { 0: { transcript: string }; isFinal: boolean }
type SpeechRecognitionEventLike = {
  resultIndex: number
  results: { length: number; [index: number]: SpeechRecognitionResultLike }
}
type SpeechRecognitionLike = {
  lang: string
  continuous: boolean
  interimResults: boolean
  start: () => void
  stop: () => void
  onresult: ((event: SpeechRecognitionEventLike) => void) | null
  onend: (() => void) | null
  onerror: ((event: { error?: string }) => void) | null
  onstart: (() => void) | null
}
type SpeechRecognitionCtor = new () => SpeechRecognitionLike

// The Operator Copilot talks to a small assistant API. Any side-effecting step the
// assistant proposes comes back as an `actionCard` that the guide must confirm before
// anything runs, so the chat never mutates school data on its own.
type ActionCard = {
  // The backend may send an explicit action id; we fall back to `type` when it does not.
  id?: string
  type: string
  title?: string
  summary?: string
  // Human-readable breakdown of what "Confirm & Execute" will do.
  breakdown?: { label: string; value?: string }[]
  confirmLabel?: string
  payload?: Record<string, unknown>
  // Where to send the guide after a successful execution.
  successHref?: string
  successLabel?: string
}

type ChatMessage = {
  id: string
  role: 'user' | 'assistant'
  text?: string
  imageUrl?: string
  imageCaption?: string
  actionCard?: ActionCard
  // Execution lifecycle for a message that carries an action card.
  exec?: 'idle' | 'running' | 'done' | 'error'
  execHref?: string
  execLabel?: string
  execError?: string
  // Streaming lifecycle for the assistant reply.
  streaming?: boolean
  status?: string
  notice?: string
}

const uid = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`

function cleanCopilotText(text?: string): string {
  if (!text) return ''
  return text
    .replace(/^#+\s+/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/_([^_]+)_/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/[\u2728\u2B50\u{1F31F}\u{1F4AB}\u{1FA84}]/gu, '')
    .trim()
}

export default function SchoolCopilot({
  role,
  moduleVisibility,
}: {
  role?: string
  moduleVisibility?: ModuleVisibility
}) {
  const modifier = useModifierKeyLabel()
  const [open, setOpen] = useState(false)
  const [isExpanded, setIsExpanded] = useState(false)
  const [input, setInput] = useState('')
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [loading, setLoading] = useState(false)
  const [showIdeas, setShowIdeas] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const streamRef = useRef<HTMLDivElement>(null)
  const isExpandedRef = useRef(false)

  useEffect(() => {
    isExpandedRef.current = isExpanded
  }, [isExpanded])

  // Web Speech API voice dictation. Gracefully hidden when unsupported.
  const [listening, setListening] = useState(false)
  const [speechSupported, setSpeechSupported] = useState(false)
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null)
  const dictationBaseRef = useRef('')
  const finalTranscriptRef = useRef('')
  const userStoppedRef = useRef(true)
  const [micError, setMicError] = useState('')

  // The inline mic note clears itself after a few seconds.
  useEffect(() => {
    if (!micError) return
    const t = setTimeout(() => setMicError(''), 6000)
    return () => clearTimeout(t)
  }, [micError])

  useEffect(() => {
    if (typeof window === 'undefined') return
    const w = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor
      webkitSpeechRecognition?: SpeechRecognitionCtor
    }
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition
    if (!Ctor) return

    const recognition = new Ctor()
    recognition.lang = 'en-US'
    recognition.continuous = true
    recognition.interimResults = true
    recognition.onstart = () => setListening(true)
    recognition.onend = () => {
      // Browsers end a session after a pause; keep going unless the guide stopped it
      // or an error told us not to retry.
      if (userStoppedRef.current) {
        setListening(false)
        return
      }
      try {
        recognition.start()
      } catch {
        userStoppedRef.current = true
        setListening(false)
      }
    }
    recognition.onerror = (event) => {
      const code = event?.error
      if (code === 'no-speech' || code === 'aborted') return
      userStoppedRef.current = true
      setListening(false)
      setMicError(
        code === 'not-allowed' || code === 'service-not-allowed'
          ? 'Microphone access is blocked. Allow it in your browser to dictate.'
          : code === 'audio-capture'
          ? 'No microphone was found. Check that one is connected.'
          : 'Dictation stopped unexpectedly. Please try again.',
      )
    }
    recognition.onresult = (event) => {
      let interim = ''
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i]
        if (result.isFinal) finalTranscriptRef.current += result[0].transcript
        else interim += result[0].transcript
      }
      setInput(`${dictationBaseRef.current}${finalTranscriptRef.current}${interim}`.slice(0, 2000))
    }

    recognitionRef.current = recognition
    setSpeechSupported(true)
    return () => {
      userStoppedRef.current = true
      try {
        recognition.stop()
      } catch {
        /* no-op */
      }
      recognitionRef.current = null
    }
  }, [])

  const toggleDictation = useCallback(() => {
    const recognition = recognitionRef.current
    if (!recognition) return
    if (listening) {
      userStoppedRef.current = true
      recognition.stop()
      return
    }
    setMicError('')
    userStoppedRef.current = false
    finalTranscriptRef.current = ''
    const current = input.trim()
    dictationBaseRef.current = current ? `${current} ` : ''
    try {
      recognition.start()
    } catch {
      /* start() throws if already running; ignore */
    }
  }, [input, listening])

  // Cmd+J / Ctrl+J toggles the drawer; Escape closes or collapses it.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'j') {
        e.preventDefault()
        setOpen((v) => !v)
      } else if (e.key === 'Escape') {
        if (isExpandedRef.current) {
          setIsExpanded(false)
        } else {
          setOpen(false)
        }
      }
    }
    window.addEventListener('keydown', onKey)
    // Programmatic triggers to open or toggle Copilot.
    const onOpen = () => setOpen(true)
    const onToggle = () => setOpen((v) => !v)
    window.addEventListener('open-copilot', onOpen)
    window.addEventListener('doodlepad:open-copilot', onOpen)
    window.addEventListener('toggle-copilot', onToggle)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('open-copilot', onOpen)
      window.removeEventListener('doodlepad:open-copilot', onOpen)
      window.removeEventListener('toggle-copilot', onToggle)
    }
  }, [])

  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 50)
  }, [open])

  // Return focus to the composer once a reply finishes (the input is disabled while streaming).
  useEffect(() => {
    if (open && !loading) inputRef.current?.focus()
  }, [loading, open])

  // Keep the newest message in view as the conversation grows.
  useEffect(() => {
    // Follow the stream without smooth-scroll jitter while tokens arrive.
    streamRef.current?.scrollTo({ top: streamRef.current.scrollHeight, behavior: loading ? 'auto' : 'smooth' })
  }, [messages, loading])

  const abortRef = useRef<AbortController | null>(null)

  // Cancel any in-flight stream when the component unmounts.
  useEffect(() => () => abortRef.current?.abort(), [])

  const stop = useCallback(() => abortRef.current?.abort(), [])

  const send = useCallback(
    async (text: string) => {
      const trimmed = text.trim()
      if (!trimmed || loading) return
      userStoppedRef.current = true
      try {
        recognitionRef.current?.stop()
      } catch {
        /* no-op */
      }
      setInput('')
      const lastActionCard = [...messages].reverse().find((m) => m.actionCard)?.actionCard
      const history = messages
        .filter((m) => m.text)
        .map((m) => ({ role: m.role, content: m.text as string }))
      const userMsg: ChatMessage = { id: uid(), role: 'user', text: trimmed }
      const replyId = uid()
      const requestBody = JSON.stringify({
        message: trimmed,
        history,
        messages: history,
        lastActionCard,
      })
      const controller = new AbortController()
      abortRef.current = controller
      setMessages((prev) => [...prev, userMsg, { id: replyId, role: 'assistant', streaming: true }])
      setLoading(true)

      const patchReply = (patch: Partial<ChatMessage>) =>
        setMessages((prev) => prev.map((m) => (m.id === replyId ? { ...m, ...patch } : m)))

      // The raw stream can carry markdown or emoji; strip it for display. The server
      // sends the cleaned final reply, which replaces the streamed text when it lands.
      const showState = (s: StreamState<ActionCard>, done: boolean) =>
        patchReply({
          text: s.reply ?? cleanCopilotText(s.text),
          status: s.status,
          imageUrl: s.imageUrl,
          imageCaption: s.imageCaption,
          actionCard: s.actionCard,
          exec: s.actionCard ? 'idle' : undefined,
          streaming: !done,
        })

      const showJson = (data: Record<string, any>) => { // eslint-disable-line @typescript-eslint/no-explicit-any
        const reply: string | undefined = data.reply ?? data.message ?? data.text
        const actionCard: ActionCard | undefined = data.actionCard ?? data.action_card
        const imageUrl: string | undefined = data.imageUrl ?? data.image_url
        const imageCaption: string | undefined = data.imageCaption ?? data.image_caption
        patchReply({
          text:
            reply ||
            (actionCard
              ? 'Here is what I can do. Review and confirm below.'
              : imageUrl
              ? 'Here is the illustration you requested.'
              : ''),
          imageUrl,
          imageCaption,
          actionCard,
          exec: actionCard ? 'idle' : undefined,
          streaming: false,
          status: undefined,
        })
      }

      const failureText = 'The copilot could not respond right now. Please try again.'

      // One retry through the non-streaming route when the stream route is down.
      const viaJsonRoute = async () => {
        const res = await fetch('/api/ai/copilot', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: requestBody,
          signal: controller.signal,
        })
        const data = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(data?.error || failureText)
        showJson(data)
      }

      try {
        let res: Response | null = null
        try {
          res = await fetch('/api/ai/copilot/stream', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: requestBody,
            signal: controller.signal,
          })
        } catch (e) {
          if (controller.signal.aborted) throw e
        }

        if (!res || res.status >= 500) {
          await viaJsonRoute()
        } else if (!(res.headers.get('content-type') || '').includes('text/event-stream') || !res.body) {
          // Plain JSON: no active school, or a 4xx with an error message.
          const data = await res.json().catch(() => ({}))
          if (!res.ok) throw new Error(data?.error || failureText)
          showJson(data)
        } else {
          let state = initialStreamState<ActionCard>()
          let sawData = false
          let lastPaint = 0
          let streamBroke = false
          try {
            for await (const chunk of readSseChunks(res.body)) {
              sawData = true
              state = applyStreamChunk(state, chunk)
              // Paint text at most about 30 times a second; always paint structured parts and the end.
              const now = Date.now()
              if (chunk.type !== 'text-delta' || now - lastPaint > 32) {
                lastPaint = now
                showState(state, state.finished)
              }
            }
          } catch (e) {
            if (controller.signal.aborted) throw e
            if (!sawData) {
              await viaJsonRoute()
              return
            }
            streamBroke = true
          }
          const hasContent = Boolean(state.reply || state.text.trim() || state.actionCard || state.imageUrl)
          showState(state, true)
          if (!hasContent) {
            patchReply({ text: failureText })
          } else if (state.error || streamBroke || !state.finished) {
            patchReply({ notice: state.error ?? 'The reply was interrupted. You can ask again.' })
          }
        }
      } catch (e) {
        if (controller.signal.aborted) {
          // Stopped by the guide: keep what has arrived so far.
          setMessages((prev) =>
            prev
              .map((m) =>
                m.id === replyId
                  ? { ...m, streaming: false, status: undefined, notice: m.text || m.actionCard || m.imageUrl ? 'Stopped.' : undefined }
                  : m,
              )
              .filter((m) => m.id !== replyId || m.text || m.actionCard || m.imageUrl || m.notice),
          )
        } else {
          patchReply({
            text: e instanceof Error ? e.message : failureText,
            streaming: false,
            status: undefined,
          })
        }
      } finally {
        if (abortRef.current === controller) abortRef.current = null
        setLoading(false)
      }
    },
    [loading, messages],
  )

  const execute = useCallback(async (msgId: string, card: ActionCard) => {
    setMessages((prev) =>
      prev.map((m) => (m.id === msgId ? { ...m, exec: 'running', execError: undefined } : m)),
    )
    try {
      const res = await fetch('/api/ai/copilot/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ actionId: card.id ?? card.type, payload: card.payload ?? {} }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data?.error || 'This action could not be completed. Please try again.')
      }
      setMessages((prev) =>
        prev.map((m) =>
          m.id === msgId
            ? {
                ...m,
                exec: 'done',
                execHref: data.href ?? data.link ?? card.successHref,
                execLabel: data.label ?? card.successLabel,
              }
            : m,
        ),
      )
    } catch (e) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === msgId
            ? {
                ...m,
                exec: 'error',
                execError:
                  e instanceof Error
                    ? e.message
                    : 'This action could not be completed. Please try again.',
              }
            : m,
        ),
      )
    }
  }, [])

  // Only Lead Guides and operators get the admin copilot.
  if (role && role !== 'operator' && role !== 'teacher_guide') return null

  const isTeacherGuide = role === 'teacher_guide'
  const groups = getSuggestedPrompts(role)
    .map((g) => ({ ...g, prompts: g.prompts.filter((c) => !c.module || moduleVisibility?.[c.module] !== false) }))
    .filter((g) => g.prompts.length > 0)
  const streamingStatus = messages.find((m) => m.streaming)?.status
  // A template with an unfilled [placeholder] never sends as is.
  const canSend = Boolean(input.trim()) && !loading && !hasPlaceholder(input)

  const pickSuggestion = (s: SuggestedPrompt) => {
    if (loading) return
    setShowIdeas(false)
    if (!s.needsInput) {
      void send(s.prompt)
      return
    }
    // Pre-fill the template and select the placeholder so the user types over it.
    setInput(s.prompt)
    const range = firstPlaceholderRange(s.prompt)
    setTimeout(() => {
      const el = inputRef.current
      if (!el) return
      el.focus()
      if (range) el.setSelectionRange(range[0], range[1])
    }, 0)
  }

  const ideas = (
    <div className="space-y-3">
      {groups.map((g) => (
        <div key={g.id} className="space-y-1.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">{g.label}</p>
          <div className="flex flex-wrap gap-2">
            {g.prompts.map((s) => (
              <button
                key={s.id}
                type="button"
                disabled={loading}
                onClick={() => pickSuggestion(s)}
                className="rounded-full border border-[#E2E8F0] bg-white px-3.5 py-2 text-left text-xs font-medium text-[#0F172A] shadow-sm transition-colors hover:border-[#10B981] hover:bg-[#10B981]/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]/40 disabled:pointer-events-none disabled:opacity-50"
              >
                {s.prompt}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  )

  return (
    <>
      {/* Slide-over drawer / Full screen workspace */}
      {open && (
        <div
          className="fixed inset-0 z-50 pointer-events-none"
          role="dialog"
          aria-modal="true"
          aria-label="Copilot admin assistant"
        >
          <div
            className={`absolute inset-0 bg-slate-900/40 backdrop-blur-[1px] pointer-events-auto transition-opacity duration-200 ${
              isExpanded ? 'hidden' : 'block'
            }`}
            onClick={() => setOpen(false)}
          />
          <div
            className={`absolute inset-y-0 right-0 flex flex-col bg-white shadow-2xl transition-all duration-200 ease-out pointer-events-auto ${
              isExpanded
                ? 'left-0 md:left-60 w-auto max-w-none'
                : 'w-full max-w-md translate-x-0'
            }`}
          >
            {/* Header */}
            <div
              className={`flex items-center justify-between gap-3 bg-[#0F172A] py-3.5 text-white ${
                isExpanded ? 'px-6 md:px-8' : 'px-5'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#10B981]/15">
                  <Terminal className="h-4 w-4 text-[#10B981]" />
                </span>
                <div className="leading-tight">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-semibold">Copilot</p>
                    <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-medium text-white/70">
                      {formatShortcut(modifier, 'J')}
                    </span>
                  </div>
                  <p className="text-[11px] text-white/70">
                    {isTeacherGuide
                      ? 'Teacher Copilot · Your AI classroom co-guide'
                      : 'Operator Copilot · Your AI school co-director'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setIsExpanded((v) => !v)}
                  aria-label={isExpanded ? 'Collapse to drawer' : 'Expand to full screen'}
                  title={isExpanded ? 'Collapse to drawer' : 'Expand to full screen'}
                  className="rounded-md p-1.5 text-white/70 transition-colors hover:bg-white/10 hover:text-white"
                >
                  {isExpanded ? <Minimize2 className="h-5 w-5" /> : <Maximize2 className="h-5 w-5" />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false)
                    setIsExpanded(false)
                  }}
                  aria-label="Close Copilot"
                  className="rounded-md p-1.5 text-white/70 transition-colors hover:bg-white/10 hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Chat stream */}
            <div ref={streamRef} className="flex-1 overflow-y-auto px-5 py-4">
              <div className={`space-y-4 ${isExpanded ? 'mx-auto max-w-3xl md:max-w-4xl w-full' : ''}`}>
                {messages.length === 0 && (
                  <div className="space-y-4 py-2">
                    <div className="rounded-2xl border border-[#E2E8F0] bg-slate-50/70 p-4">
                      <p className="text-sm font-medium text-[#0F172A]">
                        {isTeacherGuide
                          ? 'Hi! I’m your Teacher Copilot.'
                          : 'Hi! I’m your Operator Copilot.'}
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-[#64748B]">
                        Pick an idea below to get started, or write your own. I can answer questions, set things up, and put together reports.
                      </p>
                    </div>
                    {ideas}
                  </div>
                )}

                {messages.map((m) =>
                  m.role === 'user' ? (
                    <div key={m.id} className="flex justify-end">
                      <div className="max-w-[85%] sm:max-w-[75%] whitespace-pre-line rounded-2xl rounded-br-sm bg-[#0F172A] px-4 py-2.5 text-[13.5px] leading-relaxed text-white shadow-sm">
                        {m.text}
                      </div>
                    </div>
                  ) : (
                    <div key={m.id} className="space-y-2.5">
                      {m.text && (
                        <div
                          aria-live="polite"
                          aria-busy={m.streaming ? true : undefined}
                          className="max-w-[92%] sm:max-w-[85%] whitespace-pre-line rounded-2xl rounded-bl-sm border border-[#E2E8F0]/60 bg-[#F8FAFC] p-4 text-[13.5px] leading-relaxed text-[#0F172A] shadow-sm"
                        >
                          {cleanCopilotText(m.text)}
                        </div>
                      )}
                      {m.notice && <p className="text-xs text-[#64748B]">{m.notice}</p>}
                      {m.imageUrl && (
                        <div className="max-w-[92%] sm:max-w-[85%]">
                          <img
                            src={m.imageUrl}
                            alt={m.imageCaption || 'Generated educational illustration'}
                            className="mt-2 w-full max-w-sm rounded-xl border border-[#E2E8F0] object-contain shadow-sm bg-white"
                          />
                          {m.imageCaption && (
                            <p className="mt-1 text-xs text-[#64748B]">
                              {m.imageCaption}
                            </p>
                          )}
                          <a
                            href={m.imageUrl}
                            download="copilot-illustration.png"
                            className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-slate-50 transition-colors shadow-xs"
                          >
                            <Download className="h-3.5 w-3.5 text-[#10B981]" />
                            Download image
                          </a>
                        </div>
                      )}
                      {m.actionCard && (
                        <ActionCardView
                          card={m.actionCard}
                          exec={m.exec ?? 'idle'}
                          href={m.execHref}
                          doneLabel={m.execLabel}
                          error={m.execError}
                          onExecute={() => void execute(m.id, m.actionCard as ActionCard)}
                        />
                      )}
                    </div>
                  ),
                )}

                {messages.length > 0 && showIdeas && <div className="pt-1">{ideas}</div>}

                {loading && (
                  <div role="status" className="flex items-center gap-2 text-sm text-[#64748B]">
                    <Loader2 className="h-4 w-4 animate-spin text-[#10B981]" />
                    {streamingStatus || 'Thinking…'}
                  </div>
                )}
              </div>
            </div>

            {/* Composer */}
            <div className="border-t border-[#E2E8F0] bg-white px-4 py-3">
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  if (canSend) void send(input)
                }}
                className={`flex items-center gap-2 ${isExpanded ? 'mx-auto max-w-3xl md:max-w-4xl w-full' : ''}`}
              >
                <input
                  ref={inputRef}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  disabled={loading}
                  placeholder={listening ? 'Listening…' : 'Ask the copilot…'}
                  className="h-10 flex-1 rounded-lg border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A] outline-none placeholder:text-[#94A3B8] focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/20 disabled:cursor-not-allowed disabled:bg-slate-50"
                />
                {messages.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowIdeas((v) => !v)}
                    aria-pressed={showIdeas}
                    aria-label="Show ideas"
                    title="Ideas"
                    className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]/40 ${
                      showIdeas
                        ? 'border-[#10B981] bg-[#10B981]/10 text-[#0E9E72]'
                        : 'border-[#E2E8F0] bg-white text-[#64748B] hover:border-[#10B981] hover:text-[#0E9E72]'
                    }`}
                  >
                    <Lightbulb className="h-4 w-4" />
                  </button>
                )}
                {speechSupported && (
                  <button
                    type="button"
                    onClick={toggleDictation}
                    aria-pressed={listening}
                    aria-label={listening ? 'Stop voice dictation' : 'Start voice dictation'}
                    title={listening ? 'Stop dictation' : 'Dictate with your voice'}
                    className={`relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]/40 ${
                      listening
                        ? 'border-[#10B981] bg-[#10B981]/10 text-[#0E9E72]'
                        : 'border-[#E2E8F0] bg-white text-[#64748B] hover:border-[#10B981] hover:text-[#0E9E72]'
                    }`}
                  >
                    <Mic className="h-4 w-4" />
                    {listening && (
                      <span className="absolute -right-0.5 -top-0.5 flex h-2.5 w-2.5">
                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#10B981] opacity-75" />
                        <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[#10B981]" />
                      </span>
                    )}
                  </button>
                )}
                {loading ? (
                  <button
                    type="button"
                    onClick={stop}
                    aria-label="Stop response"
                    title="Stop response"
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#0F172A] transition-all hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]/40"
                  >
                    <Square className="h-4 w-4" />
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={!canSend}
                    aria-label="Send message"
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#0F172A] text-white transition-all hover:bg-[#1B2A4A] disabled:pointer-events-none disabled:opacity-40"
                  >
                    <Send className="h-4 w-4" />
                  </button>
                )}
              </form>
              {micError && (
                <p role="status" className="mt-2 text-xs text-[#64748B]">
                  {micError}
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  )
}

function ActionCardView({
  card,
  exec,
  href,
  doneLabel,
  error,
  onExecute,
}: {
  card: ActionCard
  exec: 'idle' | 'running' | 'done' | 'error'
  href?: string
  doneLabel?: string
  error?: string
  onExecute: () => void
}) {
  // A payroll summary is read-only: it links straight to the export instead of a confirm step.
  const linkOnly = ['summarize_payroll_hours', 'child_report', 'schedule_summary'].includes(card.type)
  return (
    <div className="max-w-[92%] rounded-xl border border-[#E2E8F0] bg-white p-3.5 shadow-sm">
      <div className="flex items-start gap-2">
        <span className="mt-0.5 flex h-6 w-6 items-center justify-center rounded-md bg-[#10B981]/15">
          <Terminal className="h-3.5 w-3.5 text-[#10B981]" />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-[#0F172A]">
            {card.title || 'Proposed action'}
          </p>
          {card.summary && <p className="mt-0.5 text-xs text-[#64748B]">{card.summary}</p>}
        </div>
      </div>

      {card.breakdown && card.breakdown.length > 0 && (
        <dl className="mt-3 space-y-1.5 rounded-lg bg-[#F8FAFC] p-3 text-xs">
          {card.breakdown.map((row, i) => (
            <div key={i} className="flex items-baseline justify-between gap-3">
              <dt className="text-[#64748B]">{row.label}</dt>
              {row.value != null && (
                <dd className="text-right font-medium text-[#0F172A]">{row.value}</dd>
              )}
            </div>
          ))}
        </dl>
      )}

      <div className="mt-3">
        {linkOnly ? (
          card.successHref && (
            <a
              href={card.successHref}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-3.5 py-2 text-sm font-semibold text-white shadow-sm transition-all hover:bg-[#1B2A4A]"
            >
              {card.successLabel || 'Open'}
              <ArrowRight className="h-3.5 w-3.5" />
            </a>
          )
        ) : exec === 'done' ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--emerald-tint,rgba(16,185,129,0.13))] px-2.5 py-1 text-xs font-semibold text-[#0E9E72]">
              <Check className="h-3.5 w-3.5" />
              Executed live
            </span>
            {href && (
              <a
                href={href}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#0E9E72] underline-offset-2 hover:underline"
              >
                {doneLabel || 'View result'}
                <ArrowRight className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
        ) : (
          <>
            <button
              type="button"
              onClick={onExecute}
              disabled={exec === 'running'}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#10B981] px-3.5 py-2 text-sm font-semibold text-white shadow-sm transition-all hover:bg-[#0E9E72] disabled:pointer-events-none disabled:opacity-60"
            >
              {exec === 'running' ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Executing…
                </>
              ) : (
                <>
                  <Check className="h-4 w-4" />
                  {card.confirmLabel || 'Confirm & Execute'}
                </>
              )}
            </button>
            {exec === 'error' && error && (
              <p role="alert" className="mt-2 text-xs text-red-700">
                {error}
              </p>
            )}
          </>
        )}
      </div>
    </div>
  )
}
