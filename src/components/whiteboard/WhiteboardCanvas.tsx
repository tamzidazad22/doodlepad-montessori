'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  BOARD_HEIGHT,
  BOARD_WIDTH,
  MAX_OBJECTS,
  eraseAt,
  type BoardObject,
  type BoardTemplate,
  type ShapeKind,
} from '@/lib/whiteboard'
import { isCursorFresh, sharedAuthorColor, type ClientCursor } from '@/lib/whiteboard-shared'

export type ToolId = 'pen' | 'highlighter' | ShapeKind | 'text' | 'sticky' | 'eraser'

export const uid = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `o${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`

// ---- Rendering (shared by the live board, mini tiles and PNG export) --------------------------

function drawTemplate(ctx: CanvasRenderingContext2D, template: BoardTemplate, templatePrompts?: string[]) {
  const W = BOARD_WIDTH
  const H = BOARD_HEIGHT
  ctx.save()
  ctx.strokeStyle = '#cbd5e1'
  ctx.fillStyle = '#64748b'
  ctx.lineWidth = 2
  if (template === 'graph_grid') {
    ctx.lineWidth = 1
    for (let x = 0; x <= W; x += 50) {
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x, H)
      ctx.stroke()
    }
    for (let y = 0; y <= H; y += 50) {
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(W, y)
      ctx.stroke()
    }
    ctx.strokeStyle = '#64748b'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.moveTo(W / 2, 0)
    ctx.lineTo(W / 2, H)
    ctx.moveTo(0, H / 2)
    ctx.lineTo(W, H / 2)
    ctx.stroke()
  } else if (template === 'number_line') {
    const y = H / 2
    const x0 = 100
    const x1 = W - 100
    ctx.strokeStyle = '#475569'
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.moveTo(x0 - 40, y)
    ctx.lineTo(x1 + 40, y)
    ctx.stroke()
    ctx.font = '600 28px sans-serif'
    ctx.textAlign = 'center'
    for (let i = 0; i <= 20; i++) {
      const x = x0 + ((x1 - x0) / 20) * i
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.moveTo(x, y - (i % 5 === 0 ? 24 : 14))
      ctx.lineTo(x, y + (i % 5 === 0 ? 24 : 14))
      ctx.stroke()
      ctx.fillText(String(i), x, y + 64)
    }
  } else if (template === 'ten_frame') {
    const cell = 150
    const left = (W - cell * 5) / 2
    const top = H / 2 - cell
    ctx.strokeStyle = '#475569'
    ctx.lineWidth = 4
    for (let r = 0; r < 2; r++) for (let c = 0; c < 5; c++) ctx.strokeRect(left + c * cell, top + r * cell, cell, cell)
  } else if (template === 'sentence_frame') {
    ctx.strokeStyle = '#94a3b8'
    ctx.lineWidth = 3
    ctx.font = '600 40px sans-serif'
    ctx.textAlign = 'left'
    const rows = (templatePrompts && templatePrompts.length > 0) ? templatePrompts : ['I notice', 'I wonder', 'Because']
    const count = rows.length
    const spacing = count > 4 ? Math.floor(620 / count) : (count === 2 ? 260 : 200)
    const startY = count > 4 ? 180 : (count === 2 ? 300 : 240)
    rows.forEach((label, i) => {
      const y = startY + i * spacing
      ctx.fillText(label, 120, y)
      ctx.beginPath()
      ctx.moveTo(120 + ctx.measureText(label).width + 24, y + 8)
      ctx.lineTo(W - 120, y + 8)
      ctx.stroke()
    })
  }
  ctx.restore()
}

function drawArrowHead(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, size: number) {
  const angle = Math.atan2(y2 - y1, x2 - x1)
  ctx.beginPath()
  ctx.moveTo(x2, y2)
  ctx.lineTo(x2 - size * Math.cos(angle - Math.PI / 6), y2 - size * Math.sin(angle - Math.PI / 6))
  ctx.moveTo(x2, y2)
  ctx.lineTo(x2 - size * Math.cos(angle + Math.PI / 6), y2 - size * Math.sin(angle + Math.PI / 6))
  ctx.stroke()
}

export function drawObject(ctx: CanvasRenderingContext2D, o: BoardObject) {
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  if (o.type === 'stroke') {
    const hl = o.tool === 'highlighter'
    ctx.strokeStyle = o.color
    ctx.globalAlpha = hl ? 0.35 : 1
    ctx.lineWidth = hl ? o.width * 3 : o.width
    if (hl) ctx.lineCap = 'butt'
    const p = o.points
    ctx.beginPath()
    if (p.length === 2) {
      ctx.fillStyle = o.color
      ctx.arc(p[0], p[1], ctx.lineWidth / 2, 0, Math.PI * 2)
      ctx.fill()
    } else {
      ctx.moveTo(p[0], p[1])
      for (let i = 2; i + 1 < p.length; i += 2) {
        const mx = (p[i - 2] + p[i]) / 2
        const my = (p[i - 1] + p[i + 1]) / 2
        ctx.quadraticCurveTo(p[i - 2], p[i - 1], mx, my)
      }
      ctx.lineTo(p[p.length - 2], p[p.length - 1])
      ctx.stroke()
    }
  } else if (o.type === 'shape') {
    ctx.strokeStyle = o.color
    ctx.lineWidth = o.width
    ctx.beginPath()
    if (o.shape === 'rectangle') ctx.strokeRect(Math.min(o.x1, o.x2), Math.min(o.y1, o.y2), Math.abs(o.x2 - o.x1), Math.abs(o.y2 - o.y1))
    else if (o.shape === 'circle') {
      ctx.ellipse((o.x1 + o.x2) / 2, (o.y1 + o.y2) / 2, Math.abs(o.x2 - o.x1) / 2, Math.abs(o.y2 - o.y1) / 2, 0, 0, Math.PI * 2)
      ctx.stroke()
    } else {
      ctx.moveTo(o.x1, o.y1)
      ctx.lineTo(o.x2, o.y2)
      ctx.stroke()
      if (o.shape === 'arrow') drawArrowHead(ctx, o.x1, o.y1, o.x2, o.y2, 14 + o.width * 2)
    }
  } else {
    const lines = o.text.split('\n')
    ctx.font = `600 ${o.size}px "Plus Jakarta Sans", system-ui, sans-serif`
    ctx.textBaseline = 'top'
    if (o.variant === 'sticky') {
      const w = Math.max(...lines.map((l) => ctx.measureText(l).width), 60) + 32
      const h = lines.length * o.size * 1.3 + 28
      ctx.fillStyle = '#fef3c7'
      ctx.strokeStyle = '#d97706'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.roundRect(o.x, o.y, w, h, 10)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = o.color
      lines.forEach((l, i) => ctx.fillText(l, o.x + 16, o.y + 14 + i * o.size * 1.3))
    } else {
      ctx.fillStyle = o.color
      lines.forEach((l, i) => ctx.fillText(l, o.x, o.y + i * o.size * 1.3))
    }
  }
  ctx.restore()
}

/** Small name tag at the start of an object, in the author's color (shared board only). */
function drawAuthorTag(ctx: CanvasRenderingContext2D, o: BoardObject) {
  if (!o.byName) return
  const ax = o.type === 'stroke' ? o.points[0] : o.type === 'shape' ? o.x1 : o.x
  const ay = o.type === 'stroke' ? o.points[1] : o.type === 'shape' ? o.y1 : o.y
  const color = sharedAuthorColor(o.by)
  ctx.save()
  ctx.font = '600 20px "Plus Jakarta Sans", system-ui, sans-serif'
  ctx.textBaseline = 'middle'
  const w = ctx.measureText(o.byName).width + 14
  const x = Math.min(Math.max(ax, 0), BOARD_WIDTH - w)
  const y = Math.min(Math.max(ay - 30, 0), BOARD_HEIGHT - 24)
  ctx.globalAlpha = 0.9
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.roundRect(x, y, w, 24, 8)
  ctx.fill()
  ctx.globalAlpha = 1
  ctx.fillStyle = '#ffffff'
  ctx.fillText(o.byName, x + 7, y + 13)
  ctx.restore()
}

export type DrawOptions = { white?: boolean; template: BoardTemplate; templatePrompts?: string[]; layers: BoardObject[][]; authors?: boolean }

/** Paint a whole board onto a context already sized in board units (caller sets the transform). */
export function paintBoard(ctx: CanvasRenderingContext2D, { white = true, template, templatePrompts, layers, authors = false }: DrawOptions) {
  if (white) {
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, BOARD_WIDTH, BOARD_HEIGHT)
  }
  drawTemplate(ctx, template, templatePrompts)
  for (const layer of layers) for (const o of layer) drawObject(ctx, o)
  if (authors) for (const layer of layers) for (const o of layer) drawAuthorTag(ctx, o)
}

/** Full-resolution PNG data URL of a board (1600x900). Layers draw bottom to top. */
export function exportBoardPng(template: BoardTemplate, layers: BoardObject[][], templatePrompts?: string[]): string {
  const canvas = document.createElement('canvas')
  canvas.width = BOARD_WIDTH
  canvas.height = BOARD_HEIGHT
  const ctx = canvas.getContext('2d')
  if (!ctx) return ''
  paintBoard(ctx, { template, templatePrompts, layers })
  return canvas.toDataURL('image/png')
}

// ---- Mini preview ----------------------------------------------------------------------------

export function MiniBoard({ template, templatePrompts, layers, label }: { template: BoardTemplate; templatePrompts?: string[]; layers: BoardObject[][]; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [width, setWidth] = useState(240)
  const wrap = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = wrap.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => setWidth(Math.max(80, Math.floor(el.clientWidth))))
    ro.observe(el)
    setWidth(Math.max(80, Math.floor(el.clientWidth)))
    return () => ro.disconnect()
  }, [])
  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const dpr = window.devicePixelRatio || 1
    const height = Math.round((width * BOARD_HEIGHT) / BOARD_WIDTH)
    canvas.width = Math.round(width * dpr)
    canvas.height = Math.round(height * dpr)
    const s = (width * dpr) / BOARD_WIDTH
    ctx.setTransform(s, 0, 0, s, 0, 0)
    paintBoard(ctx, { template, templatePrompts, layers })
  }, [template, templatePrompts, layers, width])
  return (
    <div ref={wrap} className="w-full overflow-hidden rounded-lg border border-[var(--line)] bg-white">
      <canvas ref={ref} role="img" aria-label={label} style={{ width, height: Math.round((width * BOARD_HEIGHT) / BOARD_WIDTH), display: 'block' }} />
    </div>
  )
}

// ---- Interactive canvas ----------------------------------------------------------------------

type Draft = { kind: 'stroke'; tool: 'pen' | 'highlighter'; points: number[] } | { kind: 'shape'; shape: ShapeKind; x1: number; y1: number; x2: number; y2: number } | null

export type BoardCanvasProps = {
  objects: BoardObject[]
  /** Read-only layers painted beneath the editable layer (e.g. a student's work while the teacher annotates). */
  underlay?: BoardObject[][]
  /** Read-only layers painted above the editable layer (e.g. teacher feedback over a student's board). */
  overlay?: BoardObject[][]
  template: BoardTemplate
  templatePrompts?: string[]
  tool: ToolId
  color: string
  width: number
  zoom: number
  readOnly?: boolean
  /** Shared board: label each drawing with its author's first name in their color. */
  showAuthors?: boolean
  cursors?: ClientCursor[]
  onCursorMove?: (x: number, y: number) => void
  onChange: (next: BoardObject[]) => void
  onActivity?: () => void
  className?: string
}

const EMPTY_LAYERS: BoardObject[][] = []

export default function BoardCanvas({ objects, underlay = EMPTY_LAYERS, overlay = EMPTY_LAYERS, template, templatePrompts, tool, color, width, zoom, readOnly, showAuthors, cursors, onCursorMove, onChange, onActivity, className }: BoardCanvasProps) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const draft = useRef<Draft>(null)
  const erasing = useRef<BoardObject[] | null>(null)
  const [cssWidth, setCssWidth] = useState(900)
  const [textEdit, setTextEdit] = useState<{ x: number; y: number; value: string } | null>(null)

  useLayoutEffect(() => {
    const el = wrapRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const measure = () => setCssWidth(Math.max(280, Math.floor(el.clientWidth)))
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    measure()
    return () => ro.disconnect()
  }, [])

  const scaledWidth = Math.round(cssWidth * zoom)
  const scaledHeight = Math.round((scaledWidth * BOARD_HEIGHT) / BOARD_WIDTH)

  const paint = useCallback(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const dpr = window.devicePixelRatio || 1
    const w = Math.round(scaledWidth * dpr)
    const h = Math.round(scaledHeight * dpr)
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
    }
    const s = w / BOARD_WIDTH
    ctx.setTransform(s, 0, 0, s, 0, 0)
    const live: BoardObject[] = erasing.current ?? objects
    const extra: BoardObject[] = []
    const d = draft.current
    if (d?.kind === 'stroke') extra.push({ id: 'draft', type: 'stroke', tool: d.tool, color, width, points: d.points })
    if (d?.kind === 'shape') extra.push({ id: 'draft', type: 'shape', shape: d.shape, color, width, x1: d.x1, y1: d.y1, x2: d.x2, y2: d.y2 })
    paintBoard(ctx, { template, templatePrompts, layers: [...underlay, live, ...overlay, extra], authors: showAuthors })
  }, [objects, underlay, overlay, template, templatePrompts, color, width, showAuthors, scaledWidth, scaledHeight])

  useEffect(() => {
    paint()
  }, [paint])

  const toBoard = (e: React.PointerEvent) => {
    const rect = canvasRef.current!.getBoundingClientRect()
    return {
      x: Math.round(((e.clientX - rect.left) / rect.width) * BOARD_WIDTH * 10) / 10,
      y: Math.round(((e.clientY - rect.top) / rect.height) * BOARD_HEIGHT * 10) / 10,
    }
  }

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (readOnly || (e.pointerType === 'mouse' && e.button !== 0)) return
    e.preventDefault()
    canvasRef.current?.setPointerCapture(e.pointerId)
    const { x, y } = toBoard(e)
    if (tool === 'text' || tool === 'sticky') {
      setTextEdit({ x, y, value: '' })
      return
    }
    if (tool === 'eraser') {
      erasing.current = eraseAt(objects, x, y, 14)
    } else if (tool === 'pen' || tool === 'highlighter') {
      draft.current = { kind: 'stroke', tool, points: [x, y] }
    } else {
      draft.current = { kind: 'shape', shape: tool, x1: x, y1: y, x2: x, y2: y }
    }
    paint()
  }

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { x, y } = toBoard(e)
    onCursorMove?.(x, y)
    if (readOnly) return
    const d = draft.current
    if (!d && !erasing.current) return
    if (erasing.current) erasing.current = eraseAt(erasing.current, x, y, 14)
    else if (d?.kind === 'stroke') {
      const last = d.points.length
      if (Math.hypot(x - d.points[last - 2], y - d.points[last - 1]) >= 1.5) d.points.push(x, y)
    } else if (d?.kind === 'shape') {
      d.x2 = x
      d.y2 = y
    }
    paint()
  }

  const finish = () => {
    const d = draft.current
    draft.current = null
    if (erasing.current) {
      const next = erasing.current
      erasing.current = null
      if (next !== objects) {
        onChange(next)
        onActivity?.()
      } else paint()
      return
    }
    if (!d) return
    if (objects.length >= MAX_OBJECTS) return
    let created: BoardObject | null = null
    if (d.kind === 'stroke') created = { id: uid(), type: 'stroke', tool: d.tool, color, width, points: d.points }
    else if (Math.hypot(d.x2 - d.x1, d.y2 - d.y1) > 4) created = { id: uid(), type: 'shape', shape: d.shape, color, width, x1: d.x1, y1: d.y1, x2: d.x2, y2: d.y2 }
    if (created) {
      onChange([...objects, created])
      onActivity?.()
    } else paint()
  }

  const commitText = () => {
    if (!textEdit) return
    const value = textEdit.value.trim()
    if (value && objects.length < MAX_OBJECTS) {
      onChange([...objects, { id: uid(), type: 'text', variant: tool === 'sticky' ? 'sticky' : 'text', color, x: textEdit.x, y: textEdit.y, text: value.slice(0, 600), size: 32 }])
      onActivity?.()
    }
    setTextEdit(null)
  }

  const scale = scaledWidth / BOARD_WIDTH
  return (
    <div ref={wrapRef} className={`w-full overflow-auto rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] p-1 ${className ?? 'max-h-[70vh]'}`}>
      <div className="relative" style={{ width: scaledWidth, height: scaledHeight }}>
        <canvas
          ref={canvasRef}
          aria-label="Whiteboard drawing area"
          className={readOnly ? 'cursor-default' : tool === 'text' || tool === 'sticky' ? 'cursor-text' : 'cursor-crosshair'}
          style={{ width: scaledWidth, height: scaledHeight, touchAction: 'none', display: 'block', background: '#fff' }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={finish}
          onPointerCancel={finish}
        />
        {cursors && cursors.length > 0 && (() => {
          const now = Date.now()
          const fresh = cursors.filter((c) => isCursorFresh(c, now))
          if (!fresh.length) return null
          return (
            <svg
              className="pointer-events-none absolute inset-0"
              style={{ width: scaledWidth, height: scaledHeight }}
              viewBox={`0 0 ${scaledWidth} ${scaledHeight}`}
            >
              {fresh.map((cursor) => {
                const cx = (cursor.x / 1200) * scaledWidth
                const cy = (cursor.y / 800) * scaledHeight
                return (
                  <g key={cursor.by} style={{ transform: `translate(${cx}px, ${cy}px)`, transition: 'transform 120ms ease-out, opacity 200ms ease-in-out' }}>
                    <path d="M0 0 L0 16 L4 12 L8 20 L10 19 L6 11 L12 11 Z" fill={cursor.color} stroke="white" strokeWidth="1" />
                    <foreignObject x={4} y={16} width={80} height={22}>
                      <div
                        style={{
                          background: cursor.color,
                          color: '#fff',
                          fontSize: 11,
                          fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif',
                          fontWeight: 600,
                          padding: '2px 6px',
                          borderRadius: 6,
                          whiteSpace: 'nowrap',
                          boxShadow: '0 1px 3px rgba(0,0,0,0.2)',
                          display: 'inline-block',
                          maxWidth: 80,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {cursor.byName}
                      </div>
                    </foreignObject>
                  </g>
                )
              })}
            </svg>
          )
        })()}
        {textEdit && (
          <textarea
            autoFocus
            aria-label={tool === 'sticky' ? 'Sticky note text' : 'Text'}
            value={textEdit.value}
            onChange={(e) => setTextEdit({ ...textEdit, value: e.target.value })}
            onBlur={commitText}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setTextEdit(null)
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) commitText()
            }}
            placeholder="Type, then click away"
            rows={2}
            className="absolute rounded-md border border-[var(--emerald-dark)] bg-white/90 p-1 text-slate-900 shadow outline-none"
            style={{ left: textEdit.x * scale, top: textEdit.y * scale, width: 220, fontSize: Math.max(12, 32 * scale) }}
          />
        )}
      </div>
    </div>
  )
}
