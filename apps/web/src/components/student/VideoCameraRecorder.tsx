'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Camera,
  CheckCircle2,
  Play,
  RefreshCcw,
  Square,
  Video,
  X,
} from 'lucide-react'

type VideoCameraRecorderProps = {
  onUseVideo: (file: File) => void | Promise<void>
  onBusyChange?: (busy: boolean) => void
  disabled?: boolean
  className?: string
  maxDurationSeconds?: number
}

function formatTime(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60)
  const s = totalSeconds % 60
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`
}

function getBestVideoMimeType(): { mimeType: string; extension: string } {
  if (typeof window === 'undefined' || typeof MediaRecorder === 'undefined') {
    return { mimeType: 'video/mp4', extension: 'mp4' }
  }
  const candidates = [
    { mimeType: 'video/webm;codecs=vp8,opus', extension: 'webm' },
    { mimeType: 'video/webm;codecs=vp9,opus', extension: 'webm' },
    { mimeType: 'video/webm', extension: 'webm' },
    { mimeType: 'video/mp4', extension: 'mp4' },
  ]
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported(c.mimeType)) {
      return c
    }
  }
  return { mimeType: '', extension: 'webm' }
}

export default function VideoCameraRecorder({
  onUseVideo,
  onBusyChange,
  disabled = false,
  className = '',
  maxDurationSeconds = 180, // 3 minutes default to keep files within 10MB
}: VideoCameraRecorderProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const recordedChunksRef = useRef<Blob[]>([])
  const timerRef = useRef<NodeJS.Timeout | null>(null)
  const previewUrlRef = useRef('')
  const mountedRef = useRef(false)
  const cameraRequestRef = useRef(0)

  const [cameraOpen, setCameraOpen] = useState(false)
  const [isRecording, setIsRecording] = useState(false)
  const [recordingSeconds, setRecordingSeconds] = useState(0)
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null)
  const [previewUrl, setPreviewUrl] = useState('')
  const [attaching, setAttaching] = useState(false)
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState('')

  const stopActiveStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    if (videoRef.current) videoRef.current.srcObject = null
  }, [])

  const releaseCamera = useCallback(() => {
    cameraRequestRef.current += 1
    if (timerRef.current) {
      clearInterval(timerRef.current)
      timerRef.current = null
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop()
      } catch {
        // ignore
      }
    }
    mediaRecorderRef.current = null
    stopActiveStream()
  }, [stopActiveStream])

  const clearRecorded = useCallback(() => {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current)
    previewUrlRef.current = ''
    setPreviewUrl('')
    setRecordedBlob(null)
    setRecordingSeconds(0)
  }, [])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      releaseCamera()
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current)
    }
  }, [releaseCamera])

  // Attach stream to video tag whenever camera opens
  useEffect(() => {
    const video = videoRef.current
    if (!cameraOpen || !video || !streamRef.current || recordedBlob) return
    video.srcObject = streamRef.current
    void video.play().catch(() => {
      if (mountedRef.current) {
        setError('Camera preview could not start.')
      }
    })
  }, [cameraOpen, recordedBlob])

  const startCamera = async () => {
    if (disabled || starting || attaching) return
    setError('')
    clearRecorded()

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      inputRef.current?.click()
      return
    }

    releaseCamera()
    const requestId = cameraRequestRef.current + 1
    cameraRequestRef.current = requestId
    setStarting(true)
    onBusyChange?.(true)

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: true,
      })

      if (!mountedRef.current || cameraRequestRef.current !== requestId) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }

      streamRef.current = stream
      setCameraOpen(true)
    } catch {
      if (mountedRef.current && cameraRequestRef.current === requestId) {
        stopActiveStream()
        setCameraOpen(false)
        setError('Camera or microphone access denied. You can record using your device camera or upload a video file instead.')
        inputRef.current?.click()
      }
    } finally {
      if (mountedRef.current && cameraRequestRef.current === requestId) {
        setStarting(false)
        onBusyChange?.(false)
      }
    }
  }

  const closeCamera = () => {
    releaseCamera()
    setCameraOpen(false)
    setIsRecording(false)
    clearRecorded()
    setError('')
  }

  const startRecording = () => {
    if (!streamRef.current || isRecording) return
    setError('')
    recordedChunksRef.current = []

    const { mimeType } = getBestVideoMimeType()
    let recorder: MediaRecorder
    try {
      recorder = mimeType
        ? new MediaRecorder(streamRef.current, { mimeType })
        : new MediaRecorder(streamRef.current)
    } catch {
      recorder = new MediaRecorder(streamRef.current)
    }

    mediaRecorderRef.current = recorder

    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        recordedChunksRef.current.push(event.data)
      }
    }

    recorder.onstop = () => {
      if (!mountedRef.current) return
      const finalMime = recorder.mimeType || 'video/webm'
      const blob = new Blob(recordedChunksRef.current, { type: finalMime })
      recordedChunksRef.current = []

      // Stop camera feed after recording is done
      stopActiveStream()

      if (blob.size > 0) {
        const url = URL.createObjectURL(blob)
        previewUrlRef.current = url
        setRecordedBlob(blob)
        setPreviewUrl(url)
      } else {
        setError('No video recorded. Please try again.')
      }
      setIsRecording(false)
    }

    recorder.start(500)
    setIsRecording(true)
    setRecordingSeconds(0)

    timerRef.current = setInterval(() => {
      setRecordingSeconds((prev) => {
        const next = prev + 1
        if (next >= maxDurationSeconds) {
          stopRecording()
        }
        return next
      })
    }, 1000)
  }

  const stopRecording = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current)
      timerRef.current = null
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop()
      } catch {
        // ignore
      }
    }
    setIsRecording(false)
  }

  const handleUseVideo = async () => {
    if (!recordedBlob || attaching || disabled) return
    setAttaching(true)
    onBusyChange?.(true)
    setError('')

    const { extension } = getBestVideoMimeType()
    const mime = recordedBlob.type || 'video/webm'
    const ext = mime.includes('mp4') ? 'mp4' : extension
    const videoFile = new File([recordedBlob], `recorded-video-${Date.now()}.${ext}`, {
      type: mime,
      lastModified: Date.now(),
    })

    try {
      await onUseVideo(videoFile)
      closeCamera()
    } catch (caught) {
      if (mountedRef.current) {
        setError(caught instanceof Error ? caught.message : 'The video could not be attached.')
      }
    } finally {
      if (mountedRef.current) {
        setAttaching(false)
        onBusyChange?.(false)
      }
    }
  }

  const handleNativeFileInput = async (file?: File) => {
    if (!file) return
    if (!file.type.startsWith('video/')) {
      setError('Please choose a valid video file.')
      return
    }
    setAttaching(true)
    onBusyChange?.(true)
    setError('')
    try {
      await onUseVideo(file)
      closeCamera()
    } catch (caught) {
      if (mountedRef.current) {
        setError(caught instanceof Error ? caught.message : 'The video could not be attached.')
      }
    } finally {
      if (mountedRef.current) {
        setAttaching(false)
        onBusyChange?.(false)
      }
    }
  }

  return (
    <div className={`space-y-3 ${className}`}>
      {/* Hidden file input for native camera fallback */}
      <input
        ref={inputRef}
        type="file"
        accept="video/*"
        capture="user"
        className="sr-only"
        disabled={disabled || starting || attaching}
        onChange={(e) => {
          void handleNativeFileInput(e.target.files?.[0])
          e.target.value = ''
        }}
      />

      {!cameraOpen ? (
        <button
          type="button"
          onClick={startCamera}
          disabled={disabled || starting || attaching}
          className="inline-flex min-h-11 items-center gap-2 rounded-[11px] bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white shadow-xs hover:bg-indigo-700 disabled:opacity-50"
        >
          <Camera className="h-4 w-4" />
          <span>{starting ? 'Opening Camera…' : 'Record with Camera'}</span>
        </button>
      ) : (
        <div className="overflow-hidden rounded-[13px] border border-slate-200 bg-slate-900 shadow-xs">
          {/* Viewfinder Header */}
          <div className="flex items-center justify-between border-b border-slate-800 bg-slate-950/80 px-3.5 py-2 text-white">
            <div className="flex items-center gap-2 text-xs font-medium">
              <Video className="h-3.5 w-3.5 text-indigo-400" />
              <span>{recordedBlob ? 'Video Preview' : isRecording ? 'Recording in progress' : 'Camera Ready'}</span>
            </div>
            <button
              type="button"
              onClick={closeCamera}
              className="rounded-full p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              title="Close camera"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Viewfinder / Preview Display */}
          <div className="relative aspect-video w-full bg-black">
            {recordedBlob && previewUrl ? (
              <video
                controls
                playsInline
                src={previewUrl}
                className="h-full w-full object-contain"
              />
            ) : (
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="h-full w-full object-cover"
              />
            )}

            {/* Live recording indicator */}
            {isRecording && (
              <div className="absolute top-3 left-3 flex items-center gap-2 rounded-full bg-black/70 px-3 py-1 text-xs font-mono font-medium text-white backdrop-blur-xs">
                <span className="h-2.5 w-2.5 animate-ping rounded-full bg-rose-500" />
                <span>{formatTime(recordingSeconds)}</span>
                <span className="text-slate-400">/ {formatTime(maxDurationSeconds)}</span>
              </div>
            )}
          </div>

          {/* Camera Controls Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-950 p-3">
            {recordedBlob ? (
              <>
                <button
                  type="button"
                  onClick={startCamera}
                  disabled={attaching}
                  className="inline-flex items-center gap-1.5 rounded-[9px] border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
                >
                  <RefreshCcw className="h-3.5 w-3.5" />
                  <span>Record Again</span>
                </button>
                <button
                  type="button"
                  onClick={handleUseVideo}
                  disabled={attaching}
                  className="inline-flex items-center gap-1.5 rounded-[9px] bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>{attaching ? 'Attaching video…' : 'Use This Video'}</span>
                </button>
              </>
            ) : isRecording ? (
              <button
                type="button"
                onClick={stopRecording}
                className="mx-auto inline-flex items-center gap-2 rounded-[9px] bg-rose-600 px-5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-rose-700"
              >
                <Square className="h-4 w-4" />
                <span>Stop Recording ({formatTime(recordingSeconds)})</span>
              </button>
            ) : (
              <div className="flex w-full items-center justify-between">
                <p className="text-[11px] text-slate-400">
                  Ready. Click Start Recording when you are set.
                </p>
                <button
                  type="button"
                  onClick={startRecording}
                  className="inline-flex items-center gap-2 rounded-[9px] bg-rose-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-rose-700"
                >
                  <Play className="h-4 w-4 fill-white" />
                  <span>Start Recording</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {error && (
        <p className="text-xs font-medium text-rose-600">
          {error}
        </p>
      )}
    </div>
  )
}
