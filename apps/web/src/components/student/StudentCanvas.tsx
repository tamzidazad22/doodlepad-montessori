'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Pencil, Highlighter, Eraser, Undo2, Trash2, ImagePlus } from 'lucide-react'

// A drawing pad for students who think better by sketching than typing — math models,
// annotated diagrams, quick illustrations. The finished drawing is exported as a PNG File and
// handed to the parent via onAttach, which uploads it into the work's attachments.
type Tool = 'pen' | 'highlighter' | 'eraser'

// Kid-friendly but on-brand: navy and emerald lead, then clear primaries.
const COLORS = ['#0F172A', '#10B981', '#2563EB', '#EF4444', '#F59E0B', '#8B5CF6']
const WIDTHS: { label: string; value: number }[] = [
  { label: 'Thin', value: 3 },
  { label: 'Medium', value: 6 },
  { label: 'Thick', value: 12 },
]

export default function StudentCanvas({
  onAttach,
  disabled = false,
}: {
  onAttach: (file: File) => void | Promise<void>
  disabled?: boolean
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const drawing = useRef(false)
  const last = useRef<{ x: number; y: number } | null>(null)
  // Undo snapshots as data URLs; capped so memory stays bounded.
  const history = useRef<string[]>([])

  const [tool, setTool] = useState<Tool>('pen')
  const [color, setColor] = useState(COLORS[0])
  const [width, setWidth] = useState(WIDTHS[1].value)
  const [canUndo, setCanUndo] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [attaching, setAttaching] = useState(false)

  const ctx = () => canvasRef.current?.getContext('2d') ?? null

  // Paint the background white so the exported PNG is not transparent for the teacher.
  const fillWhite = useCallback((c: CanvasRenderingContext2D, w: number, h: number) => {
    c.save()
    c.fillStyle = '#FFFFFF'
    c.fillRect(0, 0, w, h)
    c.restore()
  }, [])

  // Size the canvas to its container once, at device resolution for crisp lines.
  useEffect(() => {
    const canvas = canvasRef.current
    const wrap = wrapRef.current
    if (!canvas || !wrap) return
    const cssW = wrap.clientWidth
    const cssH = Math.round(cssW * 0.6)
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    canvas.width = cssW * dpr
    canvas.height = cssH * dpr
    canvas.style.height = `${cssH}px`
    const c = canvas.getContext('2d')
    if (c) {
      c.scale(dpr, dpr)
      c.lineCap = 'round'
      c.lineJoin = 'round'
      fillWhite(c, cssW, cssH)
    }
  }, [fillWhite])

  const pos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = canvasRef.current!.getBoundingClientRect()
    return { x: e.clientX - rect.left, y: e.clientY - rect.top }
  }

  const snapshot = () => {
    const canvas = canvasRef.current
    if (!canvas) return
    history.current.push(canvas.toDataURL('image/png'))
    if (history.current.length > 25) history.current.shift()
    setCanUndo(history.current.length > 0)
  }

  const start = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (disabled) return
    const c = ctx()
    if (!c) return
    snapshot()
    drawing.current = true
    last.current = pos(e)
    canvasRef.current?.setPointerCapture(e.pointerId)
  }

  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return
    const c = ctx()
    if (!c || !last.current) return
    const p = pos(e)
    c.save()
    if (tool === 'eraser') {
      c.strokeStyle = '#FFFFFF'
      c.lineWidth = Math.max(width * 2.5, 16)
    } else if (tool === 'highlighter') {
      c.strokeStyle = color
      c.globalAlpha = 0.3
      c.lineWidth = Math.max(width * 2.5, 14)
    } else {
      c.strokeStyle = color
      c.lineWidth = width
    }
    c.beginPath()
    c.moveTo(last.current.x, last.current.y)
    c.lineTo(p.x, p.y)
    c.stroke()
    c.restore()
    last.current = p
    if (!dirty) setDirty(true)
  }

  const end = () => {
    drawing.current = false
    last.current = null
  }

  const undo = () => {
    const prev = history.current.pop()
    const canvas = canvasRef.current
    const c = ctx()
    if (!canvas || !c) return
    setCanUndo(history.current.length > 0)
    if (!prev) {
      clear()
      return
    }
    const cssW = canvas.clientWidth
    const cssH = Number.parseInt(canvas.style.height || '0', 10)
    const img = new Image()
    img.onload = () => {
      c.clearRect(0, 0, canvas.width, canvas.height)
      // The context is already DPR-scaled, so draw into CSS-pixel dimensions.
      c.drawImage(img, 0, 0, cssW, cssH)
    }
    img.src = prev
  }

  const clear = () => {
    const canvas = canvasRef.current
    const c = ctx()
    if (!canvas || !c) return
    c.clearRect(0, 0, canvas.width, canvas.height)
    fillWhite(c, canvas.clientWidth, Number.parseInt(canvas.style.height || '0', 10))
    history.current = []
    setCanUndo(false)
    setDirty(false)
  }

  const attach = async () => {
    const canvas = canvasRef.current
    if (!canvas || attaching) return
    setAttaching(true)
    try {
      const blob: Blob | null = await new Promise((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/png'),
      )
      if (!blob) return
      const file = new File([blob], `drawing-${Date.now()}.png`, { type: 'image/png' })
      await onAttach(file)
      clear()
    } finally {
      setAttaching(false)
    }
  }

  const toolBtn = (active: boolean) =>
    `inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-semibold transition-colors ${
      active
        ? 'border-[var(--emerald)] bg-[var(--emerald-tint)] text-[var(--emerald-dark)]'
        : 'border-[var(--line)] bg-white text-[var(--navy)] hover:bg-[var(--bg-soft)]'
    }`

  return (
    <div className="min-w-0 space-y-3 overflow-x-hidden">
      <div className="flex min-w-0 flex-wrap items-center gap-2" role="toolbar" aria-label="Drawing tools">
        <button type="button" className={toolBtn(tool === 'pen')} onClick={() => setTool('pen')} aria-pressed={tool === 'pen'}>
          <Pencil className="h-4 w-4" /> Pen
        </button>
        <button type="button" className={toolBtn(tool === 'highlighter')} onClick={() => setTool('highlighter')} aria-pressed={tool === 'highlighter'}>
          <Highlighter className="h-4 w-4" /> Highlighter
        </button>
        <button type="button" className={toolBtn(tool === 'eraser')} onClick={() => setTool('eraser')} aria-pressed={tool === 'eraser'}>
          <Eraser className="h-4 w-4" /> Eraser
        </button>

        <div className="flex flex-wrap items-center gap-1" role="radiogroup" aria-label="Pen color">
          {COLORS.map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={color === c}
              aria-label={`Color ${c}`}
              onClick={() => {
                setColor(c)
                if (tool === 'eraser') setTool('pen')
              }}
              className={`flex h-11 w-11 items-center justify-center rounded-full transition-transform hover:scale-105 ${
                color === c ? 'ring-2 ring-[var(--emerald)] ring-offset-1' : ''
              }`}
            >
              <span
                aria-hidden="true"
                className={`h-7 w-7 rounded-full border-2 ${color === c ? 'border-[var(--navy)]' : 'border-white shadow-sm'}`}
                style={{ backgroundColor: c }}
              />
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-sm text-[var(--slate)]" role="group" aria-label="Stroke width">
          <span className="sr-only">Stroke width</span>
          {WIDTHS.map((w) => (
            <button
              key={w.value}
              type="button"
              onClick={() => setWidth(w.value)}
              aria-pressed={width === w.value}
              className={toolBtn(width === w.value)}
            >
              {w.label}
            </button>
          ))}
        </div>

        <div className="flex w-full items-center gap-2 sm:ml-auto sm:w-auto">
          <button
            type="button"
            onClick={undo}
            disabled={!canUndo}
            className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm font-semibold text-[var(--navy)] hover:bg-[var(--bg-soft)] disabled:opacity-40 sm:flex-none"
          >
            <Undo2 className="h-4 w-4" /> Undo
          </button>
          <button
            type="button"
            onClick={clear}
            className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm font-semibold text-[var(--navy)] hover:bg-[var(--bg-soft)] sm:flex-none"
          >
            <Trash2 className="h-4 w-4" /> Clear
          </button>
        </div>
      </div>

      <div ref={wrapRef} className="overflow-hidden rounded-xl border border-[var(--line)] bg-white">
        <canvas
          ref={canvasRef}
          className="block w-full touch-none"
          style={{ touchAction: 'none', cursor: 'crosshair' }}
          onPointerDown={start}
          onPointerMove={move}
          onPointerUp={end}
          onPointerLeave={end}
          onPointerCancel={end}
          aria-label="Drawing canvas"
        />
      </div>

      <button
        type="button"
        onClick={() => void attach()}
        disabled={disabled || attaching || !dirty}
        className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-[var(--emerald)] px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[var(--emerald-dark)] disabled:pointer-events-none disabled:opacity-50 sm:w-auto"
      >
        <ImagePlus className="h-4 w-4" />
        {attaching ? 'Attaching…' : 'Attach drawing to work'}
      </button>
    </div>
  )
}
