'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Mic, Pause, Play, Square, Trash2, Volume2 } from 'lucide-react'

// A spoken-reflection recorder for students who find typing hard. Records with the browser's
// MediaRecorder, lets them play it back, then hands the audio to onAttach as a File to upload
// alongside their written work.
type Phase = 'idle' | 'recording' | 'paused' | 'recorded'

function pickMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return ''
  const candidates = ['audio/webm', 'audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg']
  return candidates.find((t) => MediaRecorder.isTypeSupported?.(t)) || ''
}

function extFor(mime: string): string {
  if (mime.includes('webm')) return 'webm'
  if (mime.includes('mp4')) return 'm4a'
  if (mime.includes('ogg')) return 'ogg'
  return 'webm'
}

function clock(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = Math.floor(seconds % 60)
  return `${m}:${s.toString().padStart(2, '0')}`
}

export default function VoiceRecorder({
  onAttach,
  disabled = false,
}: {
  onAttach: (file: File) => void | Promise<void>
  disabled?: boolean
}) {
  const recorderRef = useRef<MediaRecorder | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const blobRef = useRef<Blob | null>(null)
  const mimeRef = useRef<string>('')

  const [phase, setPhase] = useState<Phase>('idle')
  const [elapsed, setElapsed] = useState(0)
  const [audioUrl, setAudioUrl] = useState<string>('')
  const [error, setError] = useState('')
  const [attaching, setAttaching] = useState(false)

  const stopTick = () => {
    if (tickRef.current) {
      clearInterval(tickRef.current)
      tickRef.current = null
    }
  }
  const startTick = () => {
    stopTick()
    tickRef.current = setInterval(() => setElapsed((e) => e + 1), 1000)
  }

  const releaseStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
  }, [])

  // Clean up timers, the mic stream and the playback URL when unmounted.
  useEffect(() => {
    return () => {
      stopTick()
      releaseStream()
      if (audioUrl) URL.revokeObjectURL(audioUrl)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const begin = async () => {
    if (disabled) return
    setError('')
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setError('This browser cannot record audio. Try a recent Chrome, Safari or Edge.')
      return
    }
    try {
      if (audioUrl) URL.revokeObjectURL(audioUrl)
      setAudioUrl('')
      blobRef.current = null
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      streamRef.current = stream
      const mime = pickMimeType()
      mimeRef.current = mime
      const recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined)
      chunksRef.current = []
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data)
      }
      recorder.onstop = () => {
        const type = recorder.mimeType || mime || 'audio/webm'
        const blob = new Blob(chunksRef.current, { type })
        blobRef.current = blob
        setAudioUrl(URL.createObjectURL(blob))
        setPhase('recorded')
        releaseStream()
      }
      recorderRef.current = recorder
      recorder.start()
      setElapsed(0)
      setPhase('recording')
      startTick()
    } catch {
      setError('We could not use the microphone. Check that you allowed microphone access.')
      releaseStream()
    }
  }

  const pause = () => {
    const r = recorderRef.current
    if (r && r.state === 'recording') {
      r.pause()
      stopTick()
      setPhase('paused')
    }
  }
  const resume = () => {
    const r = recorderRef.current
    if (r && r.state === 'paused') {
      r.resume()
      startTick()
      setPhase('recording')
    }
  }
  const stop = () => {
    const r = recorderRef.current
    stopTick()
    if (r && r.state !== 'inactive') r.stop()
  }
  const discard = () => {
    if (audioUrl) URL.revokeObjectURL(audioUrl)
    setAudioUrl('')
    blobRef.current = null
    setElapsed(0)
    setPhase('idle')
  }

  const attach = async () => {
    const blob = blobRef.current
    if (!blob || attaching) return
    setAttaching(true)
    try {
      const mime = blob.type || mimeRef.current || 'audio/webm'
      const file = new File([blob], `voice-reflection-${Date.now()}.${extFor(mime)}`, { type: mime })
      await onAttach(file)
      discard()
    } finally {
      setAttaching(false)
    }
  }

  return (
    <div className="min-w-0 space-y-3 overflow-hidden rounded-xl border border-[var(--line)] bg-white p-3 sm:p-4">
      <div className="flex flex-wrap items-center gap-3">
        <span
          className={`flex h-11 w-11 items-center justify-center rounded-full ${
            phase === 'recording'
              ? 'animate-pulse bg-red-100 text-red-600'
              : 'bg-[var(--emerald-tint)] text-[var(--emerald-dark)]'
          }`}
          aria-hidden="true"
        >
          <Mic className="h-5 w-5" />
        </span>

        <div className="min-w-0">
          <p className="text-sm font-semibold text-[var(--navy)]">Voice reflection</p>
          <p className="text-xs text-[var(--slate)]" aria-live="polite">
            {phase === 'recording'
              ? `Recording… ${clock(elapsed)}`
              : phase === 'paused'
                ? `Paused · ${clock(elapsed)}`
                : phase === 'recorded'
                  ? `Recorded · ${clock(elapsed)}`
                  : 'Tap record and say your answer out loud.'}
          </p>
        </div>

        <div className="flex w-full items-center gap-2 sm:ml-auto sm:w-auto">
          {phase === 'idle' && (
            <button
              type="button"
              onClick={() => void begin()}
              disabled={disabled}
              className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[var(--navy)] px-3.5 py-2 text-sm font-semibold text-white hover:bg-[var(--navy-hover)] disabled:opacity-50 sm:flex-none"
            >
              <Mic className="h-4 w-4" /> Record
            </button>
          )}
          {phase === 'recording' && (
            <>
              <button
                type="button"
                onClick={pause}
                className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm font-semibold text-[var(--navy)] hover:bg-[var(--bg-soft)] sm:flex-none"
              >
                <Pause className="h-4 w-4" /> Pause
              </button>
              <button
                type="button"
                onClick={stop}
                className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-lg bg-red-500 px-3.5 py-2 text-sm font-semibold text-white hover:bg-red-600 sm:flex-none"
              >
                <Square className="h-4 w-4" /> Stop
              </button>
            </>
          )}
          {phase === 'paused' && (
            <>
              <button
                type="button"
                onClick={resume}
                className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm font-semibold text-[var(--navy)] hover:bg-[var(--bg-soft)] sm:flex-none"
              >
                <Play className="h-4 w-4" /> Resume
              </button>
              <button
                type="button"
                onClick={stop}
                className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-lg bg-red-500 px-3.5 py-2 text-sm font-semibold text-white hover:bg-red-600 sm:flex-none"
              >
                <Square className="h-4 w-4" /> Stop
              </button>
            </>
          )}
        </div>
      </div>

      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}

      {phase === 'recorded' && audioUrl && (
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-sm text-[var(--slate)]">
            <Volume2 className="h-4 w-4 text-[var(--emerald-dark)]" />
            Listen back before attaching:
          </div>
          <audio src={audioUrl} controls className="w-full" />
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            <button
              type="button"
              onClick={() => void attach()}
              disabled={disabled || attaching}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-[var(--emerald)] px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[var(--emerald-dark)] disabled:opacity-50 sm:w-auto"
            >
              <Mic className="h-4 w-4" />
              {attaching ? 'Attaching…' : 'Attach voice reflection'}
            </button>
            <button
              type="button"
              onClick={discard}
              disabled={attaching}
              className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm font-semibold text-[var(--navy)] hover:bg-[var(--bg-soft)] sm:w-auto"
            >
              <Trash2 className="h-4 w-4" /> Record again
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
