'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Camera, CheckCircle2, ImagePlus, RefreshCcw, X } from 'lucide-react'

const MAX_PHOTO_EDGE = 1920
const JPEG_QUALITY = 0.82

type CameraSnapshotProps = {
  onUsePhoto: (file: File) => void | Promise<void>
  onBusyChange?: (busy: boolean) => void
  disabled?: boolean
  className?: string
}

function canvasBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('The photo could not be prepared.'))),
      'image/jpeg',
      JPEG_QUALITY,
    )
  })
}

function scaledSize(width: number, height: number) {
  const scale = Math.min(1, MAX_PHOTO_EDGE / Math.max(width, height))
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  }
}

async function compressImage(file: File): Promise<File> {
  const sourceUrl = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.decoding = 'async'
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve()
      image.onerror = () => reject(new Error('That photo could not be opened. Try another one.'))
      image.src = sourceUrl
    })

    const size = scaledSize(image.naturalWidth, image.naturalHeight)
    const canvas = document.createElement('canvas')
    canvas.width = size.width
    canvas.height = size.height
    const context = canvas.getContext('2d')
    if (!context) throw new Error('The photo could not be prepared on this device.')
    context.drawImage(image, 0, 0, size.width, size.height)
    const blob = await canvasBlob(canvas)
    return new File([blob], `student-work-${Date.now()}.jpg`, {
      type: 'image/jpeg',
      lastModified: Date.now(),
    })
  } finally {
    URL.revokeObjectURL(sourceUrl)
  }
}

export default function CameraSnapshot({
  onUsePhoto,
  onBusyChange,
  disabled = false,
  className = '',
}: CameraSnapshotProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const previewUrlRef = useRef('')
  const mountedRef = useRef(false)
  const cameraRequestRef = useRef(0)
  const [cameraOpen, setCameraOpen] = useState(false)
  const [photo, setPhoto] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState('')
  const [preparing, setPreparing] = useState(false)
  const [starting, setStarting] = useState(false)
  const [attaching, setAttaching] = useState(false)
  const [attached, setAttached] = useState(false)
  const [error, setError] = useState('')

  const stopActiveStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    if (videoRef.current) videoRef.current.srcObject = null
  }, [])

  const releaseCamera = useCallback(() => {
    cameraRequestRef.current += 1
    stopActiveStream()
  }, [stopActiveStream])

  const clearPreview = useCallback(() => {
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current)
    previewUrlRef.current = ''
    setPreviewUrl('')
    setPhoto(null)
    setAttached(false)
  }, [])

  useEffect(() => {
    const video = videoRef.current
    if (!cameraOpen || !video || !streamRef.current) return
    video.srcObject = streamRef.current
    void video.play().catch(() => {
      if (mountedRef.current) {
        setError('The camera preview could not start. Choose a photo instead.')
      }
    })
  }, [cameraOpen])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      releaseCamera()
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current)
    }
  }, [releaseCamera])

  const setCompressedPreview = useCallback(
    (file: File) => {
      clearPreview()
      const nextUrl = URL.createObjectURL(file)
      previewUrlRef.current = nextUrl
      setPhoto(file)
      setPreviewUrl(nextUrl)
    },
    [clearPreview],
  )

  const chooseFallback = () => {
    if (!disabled && !preparing && !starting && !attaching) inputRef.current?.click()
  }

  const startCamera = async () => {
    if (disabled || preparing || starting || attaching) return
    setError('')
    setAttached(false)

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      chooseFallback()
      return
    }

    releaseCamera()
    const requestId = cameraRequestRef.current + 1
    cameraRequestRef.current = requestId
    setStarting(true)
    onBusyChange?.(true)
    let openFallback = false
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1920 },
          height: { ideal: 1920 },
        },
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
        setError('Camera access was not available. Use your device camera or photo library instead.')
        openFallback = true
      }
    } finally {
      if (mountedRef.current && cameraRequestRef.current === requestId) {
        setStarting(false)
        onBusyChange?.(false)
        if (openFallback) {
          window.setTimeout(() => {
            if (mountedRef.current && cameraRequestRef.current === requestId) {
              inputRef.current?.click()
            }
          }, 0)
        }
      }
    }
  }

  const handleFile = async (file?: File) => {
    if (!file) return
    if (!file.type.startsWith('image/')) {
      setError('Choose an image from your camera or photo library.')
      return
    }
    setPreparing(true)
    onBusyChange?.(true)
    setError('')
    setAttached(false)
    releaseCamera()
    setCameraOpen(false)
    try {
      const compressed = await compressImage(file)
      if (mountedRef.current) setCompressedPreview(compressed)
    } catch (caught) {
      if (mountedRef.current) {
        setError(caught instanceof Error ? caught.message : 'The photo could not be prepared.')
      }
    } finally {
      if (mountedRef.current) {
        setPreparing(false)
        onBusyChange?.(false)
      }
    }
  }

  const snap = async () => {
    const video = videoRef.current
    if (!video || video.videoWidth < 1 || video.videoHeight < 1) {
      setError('The camera is still starting. Try again in a moment.')
      return
    }
    setPreparing(true)
    onBusyChange?.(true)
    setError('')
    try {
      const size = scaledSize(video.videoWidth, video.videoHeight)
      const canvas = document.createElement('canvas')
      canvas.width = size.width
      canvas.height = size.height
      const context = canvas.getContext('2d')
      if (!context) throw new Error('The photo could not be prepared on this device.')
      context.drawImage(video, 0, 0, size.width, size.height)
      const blob = await canvasBlob(canvas)
      const file = new File([blob], `student-work-${Date.now()}.jpg`, {
        type: 'image/jpeg',
        lastModified: Date.now(),
      })
      if (!mountedRef.current) return
      releaseCamera()
      setCameraOpen(false)
      setCompressedPreview(file)
    } catch (caught) {
      if (mountedRef.current) {
        setError(caught instanceof Error ? caught.message : 'The photo could not be captured.')
      }
    } finally {
      if (mountedRef.current) {
        setPreparing(false)
        onBusyChange?.(false)
      }
    }
  }

  const retake = () => {
    clearPreview()
    setError('')
    void startCamera()
  }

  const attachSelectedPhoto = async () => {
    if (!photo || attaching || disabled) return
    setAttaching(true)
    onBusyChange?.(true)
    setError('')
    try {
      await onUsePhoto(photo)
      if (mountedRef.current) setAttached(true)
    } catch (caught) {
      if (mountedRef.current) {
        setError(caught instanceof Error ? caught.message : 'The photo could not be attached.')
      }
    } finally {
      if (mountedRef.current) {
        setAttaching(false)
        onBusyChange?.(false)
      }
    }
  }

  return (
    <section
      aria-label="Take a photo of your work"
      className={`space-y-3 rounded-[13px] border border-[var(--line)] bg-[var(--bg-soft)] p-3.5 sm:p-4 ${className}`}
    >
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        disabled={disabled || preparing || starting || attaching}
        onChange={(event) => {
          void handleFile(event.target.files?.[0])
          event.target.value = ''
        }}
      />

      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-[var(--navy)] shadow-xs">
          <Camera className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-bold text-[var(--navy)]">Photo of physical work</h3>
          <p className="mt-0.5 text-xs leading-relaxed text-[var(--slate)]">
            Take a clear photo of your whiteboard or paper. It is made smaller before upload to save data.
          </p>
        </div>
      </div>

      {!cameraOpen && !previewUrl && (
        <div className="grid gap-2 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => void startCamera()}
            disabled={disabled || preparing || starting || attaching}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[var(--navy)] px-4 py-2.5 text-sm font-bold text-white shadow-xs hover:bg-[var(--navy-hover)] disabled:opacity-50"
          >
            <Camera className="h-5 w-5" aria-hidden="true" />
            {starting ? 'Starting camera…' : preparing ? 'Preparing photo…' : 'Take photo'}
          </button>
          <button
            type="button"
            onClick={chooseFallback}
            disabled={disabled || preparing || starting || attaching}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[var(--line)] bg-white px-4 py-2.5 text-sm font-semibold text-[var(--navy)] hover:bg-slate-50 disabled:opacity-50"
          >
            <ImagePlus className="h-5 w-5" aria-hidden="true" />
            Choose photo
          </button>
        </div>
      )}

      {cameraOpen && (
        <div className="space-y-3">
          <div className="relative overflow-hidden rounded-xl bg-slate-950">
            <video
              ref={videoRef}
              autoPlay
              muted
              playsInline
              className="max-h-[60vh] min-h-56 w-full object-cover"
            />
            <button
              type="button"
              aria-label="Close camera"
              onClick={() => {
                releaseCamera()
                setCameraOpen(false)
              }}
              className="absolute right-2 top-2 flex h-11 w-11 items-center justify-center rounded-full bg-slate-950/75 text-white"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => void snap()}
              disabled={preparing}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[var(--navy)] px-4 py-2.5 text-sm font-bold text-white hover:bg-[var(--navy-hover)] disabled:opacity-50"
            >
              <Camera className="h-5 w-5" aria-hidden="true" />
              {preparing ? 'Preparing…' : 'Snap photo'}
            </button>
            <button
              type="button"
              onClick={chooseFallback}
              className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[var(--line)] bg-white px-4 py-2.5 text-sm font-semibold text-[var(--navy)]"
            >
              Use device camera instead
            </button>
          </div>
        </div>
      )}

      {previewUrl && (
        <div className="space-y-3">
          <div className="overflow-hidden rounded-xl border border-[var(--line)] bg-white p-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewUrl}
              alt="Preview of the work photo"
              className="max-h-80 w-full rounded-lg object-contain"
            />
          </div>
          {attached ? (
            <div role="status" className="flex min-h-11 items-center gap-2 rounded-xl border border-emerald-200 bg-[var(--emerald-tint)] px-3.5 py-2 text-sm font-semibold text-[var(--emerald-dark)]">
              <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
              Photo attached. Review it, then tap Submit work.
            </div>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => void attachSelectedPhoto()}
                disabled={disabled || attaching}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[var(--navy)] px-4 py-2.5 text-sm font-bold text-white hover:bg-[var(--navy-hover)] disabled:opacity-50"
              >
                <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                {attaching ? 'Attaching photo…' : 'Use this photo'}
              </button>
              <button
                type="button"
                onClick={retake}
                disabled={disabled || attaching}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[var(--line)] bg-white px-4 py-2.5 text-sm font-semibold text-[var(--navy)] hover:bg-slate-50 disabled:opacity-50"
              >
                <RefreshCcw className="h-4 w-4" aria-hidden="true" />
                Retake
              </button>
            </div>
          )}
        </div>
      )}

      {error && (
        <p role="alert" className="text-sm font-medium text-red-700">
          {error}
        </p>
      )}
    </section>
  )
}

export { compressImage, MAX_PHOTO_EDGE, JPEG_QUALITY }
