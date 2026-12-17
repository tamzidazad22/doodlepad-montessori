'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { AlignCenter, AlignLeft, AlignRight, Bold, Lock, LockOpen, Trash2 } from 'lucide-react'
import {
  BOARD_COLORS,
  BOARD_HEIGHT,
  BOARD_WIDTH,
  MAX_OBJECTS,
  STICKY_NOTE_COLORS,
  eraseAt,
  getObjectBounds,
  getStickyNoteTheme,
  resizeBoardObject,
  type BoardObject,
  type BoardTemplate,
  type ImageObject,
  type ObjectBounds,
  type ResizeCorner,
  type ShapeKind,
  type TextObject,
} from '@/lib/whiteboard'
import { isCursorFresh, sharedAuthorColor, type ClientCursor } from '@/lib/whiteboard-shared'

export type ToolId = 'select' | 'pan' | 'pen' | 'highlighter' | ShapeKind | 'text' | 'sticky' | 'eraser'

/** Wrap text according to canvas font measurement and maximum width */
export function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const result: string[] = []
  const paragraphs = text.split('\n')
  for (const para of paragraphs) {
    if (para === '') {
      result.push('')
      continue
    }
    const words = para.split(' ')
    let currentLine = ''
    for (const word of words) {
      const testLine = currentLine ? `${currentLine} ${word}` : word
      if (ctx.measureText(testLine).width <= maxWidth) {
        currentLine = testLine
      } else {
        if (currentLine) {
          result.push(currentLine)
        }
        if (ctx.measureText(word).width > maxWidth) {
          let remainder = word
          while (remainder.length > 0) {
            let splitIndex = remainder.length
            while (splitIndex > 1 && ctx.measureText(remainder.slice(0, splitIndex)).width > maxWidth) {
              splitIndex--
            }
            result.push(remainder.slice(0, splitIndex))
            remainder = remainder.slice(splitIndex)
            if (remainder && ctx.measureText(remainder).width <= maxWidth) {
              currentLine = remainder
              remainder = ''
            }
          }
        } else {
          currentLine = word
        }
      }
    }
    if (currentLine) {
      result.push(currentLine)
    }
  }
  return result
}

export const uid = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `o${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`

// ---- Global Image Cache for Canvas Drawing --------------------------------------------------
const imageCache = new Map<string, HTMLImageElement>()
const imageListeners = new Set<() => void>()

export function registerImageRepaintListener(cb: () => void): () => void {
  imageListeners.add(cb)
  return () => imageListeners.delete(cb)
}

function notifyImageLoaded() {
  imageListeners.forEach((cb) => {
    try {
      cb()
    } catch {
      // ignore
    }
  })
}

function getImage(url: string): HTMLImageElement | null {
  if (typeof window === 'undefined') return null
  const cached = imageCache.get(url)
  if (cached) {
    return cached.complete && cached.naturalWidth > 0 ? cached : null
  }
  const img = new Image()
  img.crossOrigin = 'anonymous'
  img.onload = () => notifyImageLoaded()
  img.onerror = () => {
    // Keep placeholder or handle gracefully
  }
  img.src = url
  imageCache.set(url, img)
  return img.complete && img.naturalWidth > 0 ? img : null
}

/** Resize and encode an image File to a compact data URL and return an ImageObject */
export async function processImageFile(file: File, targetX = 200, targetY = 150): Promise<ImageObject> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Failed to read image file'))
    reader.onload = () => {
      const dataUrl = reader.result as string
      const img = new Image()
      img.onerror = () => reject(new Error('Failed to load image'))
      img.onload = () => {
        // Downscale large images to keep board payload under size limit
        const maxW = 500
        const maxH = 400
        let w = img.naturalWidth || 400
        let h = img.naturalHeight || 300
        if (w > maxW || h > maxH) {
          const ratio = Math.min(maxW / w, maxH / h)
          w = Math.round(w * ratio)
          h = Math.round(h * ratio)
        }
        const canvas = document.createElement('canvas')
        canvas.width = w
        canvas.height = h
        const ctx = canvas.getContext('2d')
        if (ctx) {
          ctx.drawImage(img, 0, 0, w, h)
          const optimizedUrl = canvas.toDataURL('image/jpeg', 0.85)
          // Pre-seed image cache
          imageCache.set(optimizedUrl, img)
          resolve({
            id: uid(),
            type: 'image',
            url: optimizedUrl,
            x: Math.min(Math.max(targetX, 0), BOARD_WIDTH - w),
            y: Math.min(Math.max(targetY, 0), BOARD_HEIGHT - h),
            width: w,
            height: h,
          })
        } else {
          resolve({
            id: uid(),
            type: 'image',
            url: dataUrl,
            x: Math.min(Math.max(targetX, 0), BOARD_WIDTH - w),
            y: Math.min(Math.max(targetY, 0), BOARD_HEIGHT - h),
            width: w,
            height: h,
          })
        }
      }
      img.src = dataUrl
    }
    reader.readAsDataURL(file)
  })
}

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
  } else if (o.type === 'text') {
    ctx.font = `${o.bold ? '700' : '600'} ${o.size}px "Plus Jakarta Sans", system-ui, sans-serif`
    ctx.textBaseline = 'top'
    if (o.variant === 'sticky') {
      const w = o.width ?? 220
      const h = o.height ?? 200
      const paddingX = 18
      const paddingY = 16
      const maxWidth = Math.max(20, w - paddingX * 2)
      const lines = wrapText(ctx, o.text, maxWidth)

      const theme = getStickyNoteTheme(o.color)

      ctx.save()
      ctx.shadowColor = 'rgba(15, 23, 42, 0.12)'
      ctx.shadowBlur = 10
      ctx.shadowOffsetX = 2
      ctx.shadowOffsetY = 4

      ctx.fillStyle = theme.bg
      ctx.strokeStyle = theme.border
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.roundRect(o.x, o.y, w, h, 8)
      ctx.fill()
      ctx.stroke()
      ctx.restore()

      ctx.save()
      ctx.beginPath()
      ctx.roundRect(o.x, o.y, w, h, 8)
      ctx.clip()
      ctx.fillStyle = theme.text
      ctx.textAlign = o.align ?? 'left'
      let stickyTextX = o.x + paddingX
      if (o.align === 'center') stickyTextX = o.x + w / 2
      else if (o.align === 'right') stickyTextX = o.x + w - paddingX
      lines.forEach((l: string, i: number) => ctx.fillText(l, stickyTextX, o.y + paddingY + i * o.size * 1.35))
      ctx.restore()
    } else {
      const lines = o.width ? wrapText(ctx, o.text, Math.max(20, o.width)) : o.text.split('\n')
      ctx.fillStyle = o.color
      ctx.textAlign = o.align ?? 'left'
      const bounds = getObjectBounds(o)
      let textX = o.x
      if (o.align === 'center') textX = o.x + (o.width ? o.width / 2 : (bounds?.w ?? 0) / 2)
      else if (o.align === 'right') textX = o.x + (o.width ? o.width : (bounds?.w ?? 0))
      lines.forEach((l: string, i: number) => ctx.fillText(l, textX, o.y + i * o.size * 1.3))
    }
  } else if (o.type === 'image') {
    const img = getImage(o.url)
    if (img) {
      ctx.save()
      // Subtle shadow for placed images
      ctx.shadowColor = 'rgba(15, 23, 42, 0.1)'
      ctx.shadowBlur = 8
      ctx.shadowOffsetX = 1
      ctx.shadowOffsetY = 3
      ctx.drawImage(img, o.x, o.y, o.width, o.height)
      ctx.restore()
    } else {
      // Placeholder while loading
      ctx.save()
      ctx.fillStyle = '#f1f5f9'
      ctx.strokeStyle = '#cbd5e1'
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.roundRect(o.x, o.y, o.width, o.height, 6)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = '#64748b'
      ctx.font = '500 18px "Plus Jakarta Sans", system-ui, sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText('Loading image...', o.x + o.width / 2, o.y + o.height / 2)
      ctx.restore()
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

export type DrawOptions = {
  white?: boolean
  template: BoardTemplate
  templatePrompts?: string[]
  backgroundUrl?: string
  layers: BoardObject[][]
  authors?: boolean
}

/**
 * Compute fitted dimensions and centering offsets to fit an image within
 * target bounds while strictly preserving its natural aspect ratio.
 */
export function computeFitDimensions(
  imgW: number,
  imgH: number,
  targetW = BOARD_WIDTH,
  targetH = BOARD_HEIGHT,
): { drawW: number; drawH: number; offsetX: number; offsetY: number } {
  if (imgW <= 0 || imgH <= 0) {
    return { drawW: targetW, drawH: targetH, offsetX: 0, offsetY: 0 }
  }
  const scale = Math.min(targetW / imgW, targetH / imgH)
  const drawW = Math.round(imgW * scale)
  const drawH = Math.round(imgH * scale)
  const offsetX = Math.round((targetW - drawW) / 2)
  const offsetY = Math.round((targetH - drawH) / 2)
  return { drawW, drawH, offsetX, offsetY }
}

/** Paint a whole board onto a context already sized in board units (caller sets the transform). */
export function paintBoard(
  ctx: CanvasRenderingContext2D,
  { white = true, template, templatePrompts, backgroundUrl, layers, authors = false }: DrawOptions,
) {
  let fit: { drawW: number; drawH: number; offsetX: number; offsetY: number } | null = null
  let bg: HTMLImageElement | null = null

  if (backgroundUrl) {
    bg = getImage(backgroundUrl)
    if (bg) {
      const imgW = bg.naturalWidth || bg.width
      const imgH = bg.naturalHeight || bg.height
      if (imgW > 0 && imgH > 0) {
        fit = computeFitDimensions(imgW, imgH, BOARD_WIDTH, BOARD_HEIGHT)
      }
    }
  }

  const isLetterboxed = fit ? fit.offsetX > 2 || fit.offsetY > 2 : false

  if (white) {
    ctx.fillStyle = isLetterboxed ? '#f8fafc' : '#ffffff'
    ctx.fillRect(0, 0, BOARD_WIDTH, BOARD_HEIGHT)
  }

  if (bg) {
    if (fit) {
      if (isLetterboxed) {
        ctx.save()
        ctx.shadowColor = 'rgba(15, 23, 42, 0.12)'
        ctx.shadowBlur = 16
        ctx.shadowOffsetX = 0
        ctx.shadowOffsetY = 4
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(fit.offsetX, fit.offsetY, fit.drawW, fit.drawH)
        ctx.restore()
      }
      ctx.drawImage(bg, fit.offsetX, fit.offsetY, fit.drawW, fit.drawH)
    } else {
      ctx.drawImage(bg, 0, 0, BOARD_WIDTH, BOARD_HEIGHT)
    }
  }
  drawTemplate(ctx, template, templatePrompts)
  for (const layer of layers) for (const o of layer) drawObject(ctx, o)
  if (authors) for (const layer of layers) for (const o of layer) drawAuthorTag(ctx, o)
}

/** Full-resolution PNG data URL of a board (1600x900). Layers draw bottom to top. */
export function exportBoardPng(
  template: BoardTemplate,
  layers: BoardObject[][],
  templatePrompts?: string[],
  backgroundUrl?: string,
): string {
  const canvas = document.createElement('canvas')
  canvas.width = BOARD_WIDTH
  canvas.height = BOARD_HEIGHT
  const ctx = canvas.getContext('2d')
  if (!ctx) return ''
  paintBoard(ctx, { template, templatePrompts, backgroundUrl, layers })
  try {
    return canvas.toDataURL('image/png')
  } catch {
    return ''
  }
}

// ---- Mini preview ----------------------------------------------------------------------------

export function MiniBoard({
  template,
  templatePrompts,
  backgroundUrl,
  layers,
  label,
}: {
  template: BoardTemplate
  templatePrompts?: string[]
  backgroundUrl?: string
  layers: BoardObject[][]
  label: string
}) {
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
    paintBoard(ctx, { template, templatePrompts, backgroundUrl, layers })
  }, [template, templatePrompts, backgroundUrl, layers, width])
  return (
    <div ref={wrap} className="w-full overflow-hidden rounded-lg border border-[var(--line)] bg-white">
      <canvas ref={ref} role="img" aria-label={label} style={{ width, height: Math.round((width * BOARD_HEIGHT) / BOARD_WIDTH), display: 'block' }} />
    </div>
  )
}

// ---- Interactive canvas ----------------------------------------------------------------------

type Draft = { kind: 'stroke'; tool: 'pen' | 'highlighter'; points: number[] } | { kind: 'shape'; shape: ShapeKind; x1: number; y1: number; x2: number; y2: number } | null

type TextEditState = {
  x: number
  y: number
  value: string
  editId?: string
  variant?: 'text' | 'sticky'
  color?: string
  size?: number
  width?: number
  height?: number
  bold?: boolean
  align?: 'left' | 'center' | 'right'
}

export type BoardCanvasProps = {
  objects: BoardObject[]
  /** Read-only layers painted beneath the editable layer (e.g. a student's work while the teacher annotates). */
  underlay?: BoardObject[][]
  /** Read-only layers painted above the editable layer (e.g. teacher feedback over a student's board). */
  overlay?: BoardObject[][]
  template: BoardTemplate
  templatePrompts?: string[]
  backgroundUrl?: string
  onBackgroundChange?: (url: string | null) => void
  tool: ToolId
  onSelectTool?: (tool: ToolId) => void
  color: string
  width: number
  zoom: number
  onZoomChange?: (zoom: number) => void
  readOnly?: boolean
  /** Shared board: label each drawing with its author's first name in their color. */
  showAuthors?: boolean
  cursors?: ClientCursor[]
  onCursorMove?: (x: number, y: number) => void
  onChange: (next: BoardObject[]) => void
  onActivity?: () => void
  className?: string
  selectedId?: string | null
  onSelectId?: (id: string | null) => void
  initialSelectedId?: string | null
}

const EMPTY_LAYERS: BoardObject[][] = []

let _hitCtx: CanvasRenderingContext2D | null = null
function getHitCtx(): CanvasRenderingContext2D | null {
  if (_hitCtx) return _hitCtx
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas')
  c.width = 1
  c.height = 1
  _hitCtx = c.getContext('2d')
  return _hitCtx
}

function findObjectAt(objs: BoardObject[], bx: number, by: number): BoardObject | null {
  for (let i = objs.length - 1; i >= 0; i--) {
    const o = objs[i]
    if (o.type === 'text') {
      if (o.variant === 'sticky') {
        const bounds = getObjectBounds(o)
        const w = bounds?.w ?? o.width ?? 220
        const h = bounds?.h ?? o.height ?? 200
        if (bx >= o.x && bx <= o.x + w && by >= o.y && by <= o.y + h) return o
      } else {
        let lines: string[]
        let w: number
        if (o.width) {
          const hCtx = getHitCtx()
          if (hCtx) {
            hCtx.font = `${o.bold ? '700' : '600'} ${o.size}px "Plus Jakarta Sans", system-ui, sans-serif`
            lines = wrapText(hCtx, o.text, Math.max(20, o.width))
          } else {
            lines = o.text.split('\n')
          }
          w = o.width + 16
        } else {
          lines = o.text.split('\n')
          w = Math.max(...lines.map((l) => l.length * o.size * 0.6), 40) + 16
        }
        const h = o.height ?? (Math.max(1, lines.length) * o.size * 1.3 + 6)
        if (bx >= o.x && bx <= o.x + w && by >= o.y && by <= o.y + h) return o
      }
    } else if (o.type === 'image') {
      if (bx >= o.x && bx <= o.x + o.width && by >= o.y && by <= o.y + o.height) return o
    } else if (o.type === 'shape') {
      const minX = Math.min(o.x1, o.x2)
      const maxX = Math.max(o.x1, o.x2)
      const minY = Math.min(o.y1, o.y2)
      const maxY = Math.max(o.y1, o.y2)
      if (bx >= minX - 8 && bx <= maxX + 8 && by >= minY - 8 && by <= maxY + 8) return o
    }
  }
  return null
}

export default function BoardCanvas({
  objects,
  underlay = EMPTY_LAYERS,
  overlay = EMPTY_LAYERS,
  template,
  templatePrompts,
  backgroundUrl,
  onBackgroundChange,
  tool,
  onSelectTool,
  color,
  width,
  zoom,
  onZoomChange,
  readOnly,
  showAuthors,
  cursors,
  onCursorMove,
  onChange,
  onActivity,
  className,
  selectedId: controlledSelectedId,
  onSelectId,
  initialSelectedId,
}: BoardCanvasProps) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const draft = useRef<Draft>(null)
  const erasing = useRef<BoardObject[] | null>(null)
  const dragRef = useRef<{ id: string; startBx: number; startBy: number; initialPos: Record<string, number> } | null>(null)
  const dragOffsetRef = useRef<{ dx: number; dy: number }>({ dx: 0, dy: 0 })
  const resizeRef = useRef<{
    id: string
    corner: ResizeCorner
    startBx: number
    startBy: number
    initialObj: BoardObject
    initialBounds: ObjectBounds
  } | null>(null)
  const resizeLiveRef = useRef<BoardObject | null>(null)
  const [isSpacePressed, setIsSpacePressed] = useState(false)
  const isSpacePressedRef = useRef(false)
  const [isPanning, setIsPanning] = useState(false)
  const isPanningRef = useRef(false)
  const panStartRef = useRef<{ startX: number; startY: number; scrollLeft: number; scrollTop: number } | null>(null)
  const [isHoveringObject, setIsHoveringObject] = useState(false)
  const initialCenteredRef = useRef(false)
  const [cssWidth, setCssWidth] = useState(900)
  const [textEdit, setTextEdit] = useState<TextEditState | null>(null)
  const textEditRef = useRef<TextEditState | null>(null)
  textEditRef.current = textEdit
  const [internalSelectedId, setInternalSelectedId] = useState<string | null>(initialSelectedId ?? null)
  const selectedId = controlledSelectedId !== undefined ? controlledSelectedId : internalSelectedId

  const setSelectedId = useCallback(
    (id: string | null) => {
      setInternalSelectedId(id)
      onSelectId?.(id)
    },
    [onSelectId]
  )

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
    let live: BoardObject[] = erasing.current ?? objects
    if (textEdit?.editId) {
      live = live.filter((o) => o.id !== textEdit.editId)
    }
    if (dragRef.current) {
      const { id } = dragRef.current
      const { dx, dy } = dragOffsetRef.current
      live = live.map((o) => {
        if (o.id !== id) return o
        if (o.type === 'shape') return { ...o, x1: o.x1 + dx, y1: o.y1 + dy, x2: o.x2 + dx, y2: o.y2 + dy }
        if (o.type === 'text' || o.type === 'image') return { ...o, x: o.x + dx, y: o.y + dy }
        return o
      })
    } else if (resizeRef.current && resizeLiveRef.current) {
      const { id } = resizeRef.current
      const resized = resizeLiveRef.current
      live = live.map((o) => (o.id === id ? resized : o))
    }
    const extra: BoardObject[] = []
    const d = draft.current
    if (d?.kind === 'stroke') extra.push({ id: 'draft', type: 'stroke', tool: d.tool, color, width, points: d.points })
    if (d?.kind === 'shape') extra.push({ id: 'draft', type: 'shape', shape: d.shape, color, width, x1: d.x1, y1: d.y1, x2: d.x2, y2: d.y2 })
    paintBoard(ctx, { template, templatePrompts, backgroundUrl, layers: [...underlay, live, ...overlay, extra], authors: showAuthors })
  }, [objects, underlay, overlay, template, templatePrompts, backgroundUrl, color, width, showAuthors, scaledWidth, scaledHeight, textEdit?.editId])

  useEffect(() => {
    paint()
  }, [paint])

  useEffect(() => {
    return registerImageRepaintListener(() => paint())
  }, [paint])

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const active = document.activeElement
      if (active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement) return
      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault()
        setIsSpacePressed(true)
        isSpacePressedRef.current = true
      }
      if (readOnly) return
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId) {
        if (objects.some((o) => o.id === selectedId && o.locked === true)) return
        onChange(objects.filter((o) => o.id !== selectedId))
        setSelectedId(null)
        onActivity?.()
      }
      if (e.key === 'Escape') {
        setSelectedId(null)
        setTextEdit(null)
      }
    }

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setIsSpacePressed(false)
        isSpacePressedRef.current = false
      }
    }

    const handleBlur = () => {
      setIsSpacePressed(false)
      isSpacePressedRef.current = false
    }

    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('keyup', handleKeyUp)
    window.addEventListener('blur', handleBlur)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('keyup', handleKeyUp)
      window.removeEventListener('blur', handleBlur)
    }
  }, [readOnly, selectedId, objects, onChange, onActivity])

  // Pinch-to-zoom / Ctrl+Wheel zoom listener
  useEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const handleWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault()
        if (!onZoomChange) return
        const zoomDelta = -e.deltaY * 0.005
        const nextZoom = Math.min(2.5, Math.max(1.0, Math.round((zoom + zoomDelta) * 100) / 100))
        onZoomChange(nextZoom)
      }
    }
    el.addEventListener('wheel', handleWheel, { passive: false })
    return () => el.removeEventListener('wheel', handleWheel)
  }, [zoom, onZoomChange])

  // Initial / default centering: When mounted or when zoom > 1.0, center the scroll position of wrapRef
  useEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const clientWidth = el.clientWidth
    const clientHeight = el.clientHeight
    if (!initialCenteredRef.current || zoom > 1.0) {
      initialCenteredRef.current = true
      el.scrollLeft = (scaledWidth - clientWidth) / 2
      el.scrollTop = (scaledHeight - clientHeight) / 2
    }
  }, [zoom, scaledWidth, scaledHeight])

  const toBoard = (e: React.PointerEvent) => {
    const rect = canvasRef.current!.getBoundingClientRect()
    return {
      x: Math.round(((e.clientX - rect.left) / rect.width) * BOARD_WIDTH * 10) / 10,
      y: Math.round(((e.clientY - rect.top) / rect.height) * BOARD_HEIGHT * 10) / 10,
    }
  }

  const handleInsertImageAt = useCallback(
    async (file: File, bx: number, by: number) => {
      if (readOnly || objects.length >= MAX_OBJECTS) return
      try {
        const imageObj = await processImageFile(file, bx, by)
        onChange([...objects, imageObj])
        setSelectedId(imageObj.id)
        onActivity?.()
      } catch (err) {
        console.error('Failed to insert image:', err)
      }
    },
    [readOnly, objects, onChange, onActivity, setSelectedId]
  )

  useEffect(() => {
    if (readOnly) return
    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items
      if (!items) return
      for (let i = 0; i < items.length; i++) {
        const item = items[i]
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile()
          if (file) {
            e.preventDefault()
            handleInsertImageAt(file, 400, 250)
            break
          }
        }
      }
    }
    window.addEventListener('paste', handlePaste)
    return () => window.removeEventListener('paste', handlePaste)
  }, [readOnly, handleInsertImageAt])

  const onDragOver = (e: React.DragEvent) => {
    if (readOnly) return
    if (e.dataTransfer.types.includes('Files')) {
      e.preventDefault()
      e.dataTransfer.dropEffect = 'copy'
    }
  }

  const onDrop = (e: React.DragEvent) => {
    if (readOnly) return
    e.preventDefault()
    const files = e.dataTransfer.files
    if (!files || files.length === 0) return
    const file = files[0]
    if (!file.type.startsWith('image/')) return
    const rect = canvasRef.current?.getBoundingClientRect()
    let bx = 300
    let by = 200
    if (rect) {
      bx = Math.round(((e.clientX - rect.left) / rect.width) * BOARD_WIDTH)
      by = Math.round(((e.clientY - rect.top) / rect.height) * BOARD_HEIGHT)
    }
    handleInsertImageAt(file, bx, by)
  }

  const commitText = useCallback(() => {
    const te = textEditRef.current
    if (!te) return
    // Prevent double-commit when both onPointerDown and onBlur fire for the same event
    textEditRef.current = null
    const value = te.value.trim()
    if (value) {
      if (te.editId) {
        onChange(
          objects.map((o) =>
            o.id === te.editId
              ? ({
                  ...o,
                  text: value.slice(0, 600),
                  ...(te.width !== undefined ? { width: te.width } : {}),
                  ...(te.height !== undefined ? { height: te.height } : {}),
                  ...(te.size !== undefined ? { size: te.size } : {}),
                  ...(te.bold !== undefined ? { bold: te.bold || undefined } : {}),
                  ...(te.align ? { align: te.align } : {}),
                  ...(te.color ? { color: te.color } : {}),
                } as BoardObject)
              : o
          )
        )
      } else if (objects.length < MAX_OBJECTS) {
        const newId = uid()
        const isSticky = (te.variant ?? (tool === 'sticky' ? 'sticky' : 'text')) === 'sticky'
        const stickyWidth = isSticky ? (te.width ?? 220) : te.width
        const stickyHeight = isSticky ? (te.height ?? 200) : undefined
        onChange([
          ...objects,
          {
            id: newId,
            type: 'text',
            variant: isSticky ? 'sticky' : 'text',
            color: te.color ?? color,
            x: te.x,
            y: te.y,
            text: value.slice(0, 600),
            size: te.size ?? 32,
            ...(stickyWidth !== undefined ? { width: stickyWidth } : {}),
            ...(stickyHeight !== undefined ? { height: stickyHeight } : {}),
            ...(te.bold ? { bold: true } : {}),
            ...(te.align ? { align: te.align } : {}),
          },
        ])
        setSelectedId(newId)
        onSelectId?.(newId)
        onSelectTool?.('select')
      }
      onActivity?.()
    }
    setTextEdit(null)
  }, [objects, onChange, onActivity, tool, color, setSelectedId, onSelectId, onSelectTool])

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const isPanTrigger = tool === 'pan' || isSpacePressedRef.current || e.button === 1
    if (readOnly && !isPanTrigger) return
    if (e.pointerType === 'mouse' && e.button !== 0 && !isPanTrigger) return
    e.preventDefault()
    canvasRef.current?.setPointerCapture(e.pointerId)

    if (isPanTrigger) {
      isPanningRef.current = true
      panStartRef.current = {
        startX: e.clientX,
        startY: e.clientY,
        scrollLeft: wrapRef.current?.scrollLeft ?? 0,
        scrollTop: wrapRef.current?.scrollTop ?? 0,
      }
      setIsPanning(true)
      return
    }

    const { x: bx, y: by } = toBoard(e)

    // Commit any in-progress text edit and absorb this click
    if (textEditRef.current) {
      commitText()
      return
    }

    if (tool === 'select') {
      const currentSelected = selectedId
        ? (resizeLiveRef.current?.id === selectedId
            ? resizeLiveRef.current
            : objects.find((o) => o.id === selectedId) ?? null)
        : null
      const currentBounds = currentSelected ? getObjectBounds(currentSelected) : null

      // Check if clicking near any resize corner handle of the selected object (locked objects never resize)
      if (currentSelected && currentBounds && currentSelected.locked !== true) {
        const hitRadius = Math.min(18, 14 / (scaledWidth / BOARD_WIDTH))
        const corners: { corner: ResizeCorner; cx: number; cy: number }[] = [
          { corner: 'tl', cx: currentBounds.x, cy: currentBounds.y },
          { corner: 'tr', cx: currentBounds.x + currentBounds.w, cy: currentBounds.y },
          { corner: 'bl', cx: currentBounds.x, cy: currentBounds.y + currentBounds.h },
          { corner: 'br', cx: currentBounds.x + currentBounds.w, cy: currentBounds.y + currentBounds.h },
        ]
        if (currentSelected.type === 'text') {
          corners.push(
            { corner: 'ml', cx: currentBounds.x, cy: currentBounds.y + currentBounds.h / 2 },
            { corner: 'mr', cx: currentBounds.x + currentBounds.w, cy: currentBounds.y + currentBounds.h / 2 },
            { corner: 'mt', cx: currentBounds.x + currentBounds.w / 2, cy: currentBounds.y },
            { corner: 'mb', cx: currentBounds.x + currentBounds.w / 2, cy: currentBounds.y + currentBounds.h },
          )
        }
        const hit = corners.find((c) => Math.hypot(bx - c.cx, by - c.cy) <= hitRadius)
        if (hit) {
          resizeRef.current = {
            id: currentSelected.id,
            corner: hit.corner,
            startBx: bx,
            startBy: by,
            initialObj: { ...currentSelected },
            initialBounds: { ...currentBounds },
          }
          resizeLiveRef.current = null
          return
        }
      }

      const target = findObjectAt(objects, bx, by)
      if (target) {
        setSelectedId(target.id)
        onSelectId?.(target.id)
        if (target.locked === true) return
        const ip: Record<string, number> = {}
        if (target.type === 'shape') { ip.x1 = target.x1; ip.y1 = target.y1; ip.x2 = target.x2; ip.y2 = target.y2 }
        else if (target.type === 'image') { ip.x = target.x; ip.y = target.y }
        else if (target.type === 'text') { ip.x = target.x; ip.y = target.y }
        dragRef.current = { id: target.id, startBx: bx, startBy: by, initialPos: ip }
        dragOffsetRef.current = { dx: 0, dy: 0 }
      } else {
        setSelectedId(null)
      }
      return
    }

    if (tool === 'text' || tool === 'sticky') {
      if (tool === 'text') {
        setSelectedId(null)
        setTextEdit({ x: bx, y: by, value: '', variant: 'text', color, size: 32 })
        return
      }
      const target = findObjectAt(objects, bx, by)
      if (target && target.type !== 'image') {
        onSelectTool?.('select')
        setSelectedId(target.id)
        onSelectId?.(target.id)
        if (target.locked === true) return
        const ip: Record<string, number> = {}
        if (target.type === 'shape') { ip.x1 = target.x1; ip.y1 = target.y1; ip.x2 = target.x2; ip.y2 = target.y2 }
        else if (target.type === 'text') { ip.x = target.x; ip.y = target.y }
        dragRef.current = { id: target.id, startBx: bx, startBy: by, initialPos: ip }
        dragOffsetRef.current = { dx: 0, dy: 0 }
        return
      }
      setTextEdit({ x: bx, y: by, value: '', variant: 'sticky', color, size: 32 })
      return
    }

    if (tool === 'eraser') {
      erasing.current = eraseAt(objects, bx, by, 14)
    } else if (tool === 'pen' || tool === 'highlighter') {
      draft.current = { kind: 'stroke', tool, points: [bx, by] }
    } else {
      draft.current = { kind: 'shape', shape: tool, x1: bx, y1: by, x2: bx, y2: by }
    }
    paint()
  }

  const onDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (readOnly) return
    const rect = canvasRef.current!.getBoundingClientRect()
    const bx = Math.round(((e.clientX - rect.left) / rect.width) * BOARD_WIDTH * 10) / 10
    const by = Math.round(((e.clientY - rect.top) / rect.height) * BOARD_HEIGHT * 10) / 10
    const target = findObjectAt(objects, bx, by)
    if (target && target.type === 'text') {
      setSelectedId(null)
      setTextEdit({ x: target.x, y: target.y, value: target.text, editId: target.id, variant: target.variant, color: target.color, size: target.size, bold: target.bold, align: target.align, ...(target.variant === 'sticky' ? { width: target.width ?? 220, height: target.height ?? 200 } : { ...(target.width ? { width: target.width } : {}), ...(target.height ? { height: target.height } : {}) }) })
    } else if (!target || target.type === 'image' || target.type === 'shape') {
      setSelectedId(null)
      setTextEdit({ x: bx, y: by, value: '', variant: 'text', color, size: 32 })
    }
  }

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (isPanningRef.current && panStartRef.current && wrapRef.current) {
      const dx = e.clientX - panStartRef.current.startX
      const dy = e.clientY - panStartRef.current.startY
      wrapRef.current.scrollLeft = panStartRef.current.scrollLeft - dx
      wrapRef.current.scrollTop = panStartRef.current.scrollTop - dy
      return
    }

    const { x: bx, y: by } = toBoard(e)
    onCursorMove?.(bx, by)
    if (readOnly) return

    if (tool === 'select') {
      const target = findObjectAt(objects, bx, by)
      setIsHoveringObject(!!target && target.locked !== true)
    }

    if (resizeRef.current) {
      const resized = resizeBoardObject(
        resizeRef.current.initialObj,
        resizeRef.current.corner,
        bx - resizeRef.current.startBx,
        by - resizeRef.current.startBy,
        resizeRef.current.initialBounds,
      )
      resizeLiveRef.current = resized
      paint()
      return
    }

    if (dragRef.current) {
      dragOffsetRef.current = { dx: bx - dragRef.current.startBx, dy: by - dragRef.current.startBy }
      paint()
      return
    }

    const d = draft.current
    if (!d && !erasing.current) return
    if (erasing.current) erasing.current = eraseAt(erasing.current, bx, by, 14)
    else if (d?.kind === 'stroke') {
      const last = d.points.length
      if (Math.hypot(bx - d.points[last - 2], by - d.points[last - 1]) >= 1.5) d.points.push(bx, by)
    } else if (d?.kind === 'shape') {
      d.x2 = bx
      d.y2 = by
    }
    paint()
  }

  const finish = () => {
    if (isPanningRef.current) {
      isPanningRef.current = false
      panStartRef.current = null
      setIsPanning(false)
      return
    }

    if (resizeRef.current) {
      const finalObj = resizeLiveRef.current
      const id = resizeRef.current.id
      resizeRef.current = null
      resizeLiveRef.current = null
      if (finalObj) {
        onChange(objects.map((o) => (o.id === id && o.locked !== true ? finalObj : o)))
        onActivity?.()
      } else {
        paint()
      }
      return
    }

    if (dragRef.current) {
      const { id, initialPos } = dragRef.current
      const { dx, dy } = dragOffsetRef.current
      if (dx !== 0 || dy !== 0) {
        const newObjects = objects.map((o) => {
          if (o.id !== id || o.locked === true) return o
          if (o.type === 'shape') return { ...o, x1: initialPos.x1! + dx, y1: initialPos.y1! + dy, x2: initialPos.x2! + dx, y2: initialPos.y2! + dy }
          if (o.type === 'text' || o.type === 'image') return { ...o, x: initialPos.x! + dx, y: initialPos.y! + dy }
          return o
        })
        onChange(newObjects)
        onActivity?.()
      }
      dragRef.current = null
      dragOffsetRef.current = { dx: 0, dy: 0 }
      return
    }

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

  // Handle window-level pointer move and up while resizing or dragging for seamless interaction even outside the canvas element
  useEffect(() => {
    const handleWindowPointerMove = (e: PointerEvent) => {
      if (isPanningRef.current && panStartRef.current && wrapRef.current) {
        const dx = e.clientX - panStartRef.current.startX
        const dy = e.clientY - panStartRef.current.startY
        wrapRef.current.scrollLeft = panStartRef.current.scrollLeft - dx
        wrapRef.current.scrollTop = panStartRef.current.scrollTop - dy
        return
      }

      if (!canvasRef.current) return
      if (resizeRef.current) {
        const rect = canvasRef.current.getBoundingClientRect()
        const bx = Math.round(((e.clientX - rect.left) / rect.width) * BOARD_WIDTH * 10) / 10
        const by = Math.round(((e.clientY - rect.top) / rect.height) * BOARD_HEIGHT * 10) / 10
        const resized = resizeBoardObject(
          resizeRef.current.initialObj,
          resizeRef.current.corner,
          bx - resizeRef.current.startBx,
          by - resizeRef.current.startBy,
          resizeRef.current.initialBounds,
        )
        resizeLiveRef.current = resized
        paint()
        return
      }

      if (dragRef.current) {
        const rect = canvasRef.current.getBoundingClientRect()
        const bx = Math.round(((e.clientX - rect.left) / rect.width) * BOARD_WIDTH * 10) / 10
        const by = Math.round(((e.clientY - rect.top) / rect.height) * BOARD_HEIGHT * 10) / 10
        dragOffsetRef.current = { dx: bx - dragRef.current.startBx, dy: by - dragRef.current.startBy }
        paint()
        return
      }
    }

    const handleWindowPointerUp = () => {
      if (isPanningRef.current) {
        isPanningRef.current = false
        panStartRef.current = null
        setIsPanning(false)
      }

      if (resizeRef.current) {
        const finalObj = resizeLiveRef.current
        const id = resizeRef.current.id
        resizeRef.current = null
        resizeLiveRef.current = null
        if (finalObj) {
          onChange(objects.map((o) => (o.id === id && o.locked !== true ? finalObj : o)))
          onActivity?.()
        } else {
          paint()
        }
        return
      }

      if (dragRef.current) {
        const { id, initialPos } = dragRef.current
        const { dx, dy } = dragOffsetRef.current
        dragRef.current = null
        dragOffsetRef.current = { dx: 0, dy: 0 }
        if (dx !== 0 || dy !== 0) {
          const newObjects = objects.map((o) => {
            if (o.id !== id || o.locked === true) return o
            if (o.type === 'shape') return { ...o, x1: initialPos.x1! + dx, y1: initialPos.y1! + dy, x2: initialPos.x2! + dx, y2: initialPos.y2! + dy }
            if (o.type === 'text' || o.type === 'image') return { ...o, x: initialPos.x! + dx, y: initialPos.y! + dy }
            return o
          })
          onChange(newObjects)
          onActivity?.()
        } else {
          paint()
        }
      }
    }

    window.addEventListener('pointermove', handleWindowPointerMove)
    window.addEventListener('pointerup', handleWindowPointerUp)
    return () => {
      window.removeEventListener('pointermove', handleWindowPointerMove)
      window.removeEventListener('pointerup', handleWindowPointerUp)
    }
  }, [objects, onChange, onActivity, paint])

  const selectedObj = selectedId
    ? (resizeLiveRef.current?.id === selectedId
        ? resizeLiveRef.current
        : objects.find((o) => o.id === selectedId) ?? null)
    : null
  const selBounds = selectedObj ? getObjectBounds(selectedObj) : null
  if (selBounds && dragRef.current && dragRef.current.id === selectedId) {
    selBounds.x += dragOffsetRef.current.dx
    selBounds.y += dragOffsetRef.current.dy
  }

  const startResize = (corner: ResizeCorner, e: React.PointerEvent) => {
    if (readOnly || !selectedObj || !selBounds || selectedObj.locked === true) return
    e.preventDefault()
    e.stopPropagation()
    const { x: bx, y: by } = toBoard(e)
    resizeRef.current = {
      id: selectedObj.id,
      corner,
      startBx: bx,
      startBy: by,
      initialObj: { ...selectedObj },
      initialBounds: { ...selBounds },
    }
    resizeLiveRef.current = null
    try {
      e.currentTarget?.setPointerCapture?.(e.pointerId)
    } catch {
      // ignore
    }
  }

  const scale = scaledWidth / BOARD_WIDTH
  return (
    <div
      ref={wrapRef}
      className={`w-full overflow-auto rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] p-1 ${className ?? 'max-h-[70vh]'} ${
        isPanning ? 'cursor-grabbing' : isSpacePressed || tool === 'pan' ? 'cursor-grab' : ''
      }`}
    >
      <div className="relative" style={{ width: scaledWidth, height: scaledHeight }}>
        <canvas
          ref={canvasRef}
          aria-label="Whiteboard drawing area"
          className={
            isPanning
              ? 'cursor-grabbing'
              : isSpacePressed || tool === 'pan'
              ? 'cursor-grab'
              : readOnly
              ? 'cursor-default'
              : tool === 'select'
              ? isHoveringObject || dragRef.current
                ? 'cursor-move'
                : 'cursor-default'
              : tool === 'text' || tool === 'sticky'
              ? 'cursor-text'
              : 'cursor-crosshair'
          }
          style={{ width: scaledWidth, height: scaledHeight, touchAction: 'none', display: 'block', background: '#fff' }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={finish}
          onPointerCancel={finish}
          onPointerLeave={() => setIsHoveringObject(false)}
          onDoubleClick={onDoubleClick}
          onDragOver={onDragOver}
          onDrop={onDrop}
        />
        {tool === 'select' && selBounds && !textEdit && (
          <svg
            className="pointer-events-none absolute inset-0"
            style={{ width: scaledWidth, height: scaledHeight }}
            viewBox={`0 0 ${scaledWidth} ${scaledHeight}`}
          >
            <rect
              x={selBounds.x * scale - 2}
              y={selBounds.y * scale - 2}
              width={selBounds.w * scale + 4}
              height={selBounds.h * scale + 4}
              fill="none"
              stroke="#3b82f6"
              strokeWidth="1.5"
              rx="4"
            />
            {selectedObj?.locked !== true && ([
              { corner: 'tl' as const, cx: selBounds.x * scale - 2, cy: selBounds.y * scale - 2, cursor: 'nwse-resize' },
              { corner: 'tr' as const, cx: (selBounds.x + selBounds.w) * scale + 2, cy: selBounds.y * scale - 2, cursor: 'nesw-resize' },
              { corner: 'bl' as const, cx: selBounds.x * scale - 2, cy: (selBounds.y + selBounds.h) * scale + 2, cursor: 'nesw-resize' },
              { corner: 'br' as const, cx: (selBounds.x + selBounds.w) * scale + 2, cy: (selBounds.y + selBounds.h) * scale + 2, cursor: 'nwse-resize' },
            ]).map(({ corner, cx, cy, cursor }) => (
              <g
                key={corner}
                className="pointer-events-auto"
                style={{ cursor }}
                onPointerDown={(e) => startResize(corner, e)}
                data-testid={`resize-handle-${corner}`}
              >
                <circle cx={cx} cy={cy} r="8" fill="transparent" />
                <circle cx={cx} cy={cy} r="4.5" fill="white" stroke="#3b82f6" strokeWidth="1.5" />
              </g>
            ))}
            {selectedObj?.type === 'text' && ([
              { corner: 'ml' as const, cx: selBounds.x * scale - 2, cy: (selBounds.y + selBounds.h / 2) * scale, cursor: 'ew-resize' },
              { corner: 'mr' as const, cx: (selBounds.x + selBounds.w) * scale + 2, cy: (selBounds.y + selBounds.h / 2) * scale, cursor: 'ew-resize' },
              { corner: 'mt' as const, cx: (selBounds.x + selBounds.w / 2) * scale, cy: selBounds.y * scale - 2, cursor: 'ns-resize' },
              { corner: 'mb' as const, cx: (selBounds.x + selBounds.w / 2) * scale, cy: (selBounds.y + selBounds.h) * scale + 2, cursor: 'ns-resize' },
            ]).map(({ corner, cx, cy, cursor }) => (
              <g
                key={corner}
                className="pointer-events-auto"
                style={{ cursor }}
                onPointerDown={(e) => startResize(corner, e)}
                data-testid={`resize-handle-${corner}`}
              >
                <circle cx={cx} cy={cy} r="6" fill="transparent" />
                <rect
                  x={cursor === 'ew-resize' ? cx - 2.5 : cx - 8}
                  y={cursor === 'ew-resize' ? cy - 8 : cy - 2.5}
                  width={cursor === 'ew-resize' ? 5 : 16}
                  height={cursor === 'ew-resize' ? 16 : 5}
                  rx="2.5"
                  fill="white"
                  stroke="#3b82f6"
                  strokeWidth="1.5"
                />
              </g>
            ))}
          </svg>
        )}
        {tool === 'select' && selBounds && selectedObj && !textEdit && !readOnly && selectedObj.type === 'text' && (() => {
          const tObj = selectedObj as TextObject
          const isSticky = tObj.variant === 'sticky'
          const colorSwatches = isSticky ? STICKY_NOTE_COLORS : BOARD_COLORS
          return (
            <div
              className="absolute z-30 flex items-center gap-1 rounded-lg border border-slate-200 bg-white/95 px-1.5 py-1 shadow-md backdrop-blur-xs select-none"
              style={{
                left: `${Math.max(8, Math.min(scaledWidth - 60, (selBounds.x + selBounds.w / 2) * scale))}px`,
                top: `${Math.max(8, selBounds.y * scale - 44)}px`,
                transform: 'translateX(-50%)',
              }}
              onPointerDown={(e) => e.stopPropagation()}
            >
              <select
                value={tObj.size}
                onChange={(e) => {
                  const newSize = Number(e.target.value)
                  onChange(objects.map((o) => o.id === tObj.id ? { ...o, size: newSize } as BoardObject : o))
                  onActivity?.()
                }}
                className="h-7 rounded border border-slate-200 bg-white px-1 text-xs font-semibold text-slate-700 outline-none"
                aria-label="Font size"
              >
                {[14, 18, 24, 32, 40, 48, 64].map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => {
                  onChange(objects.map((o) => o.id === tObj.id ? { ...o, bold: !tObj.bold || undefined } as BoardObject : o))
                  onActivity?.()
                }}
                title="Bold"
                aria-label="Bold"
                className={`inline-flex items-center justify-center rounded-md h-7 w-7 text-xs font-bold transition-colors ${
                  tObj.bold ? 'bg-slate-200 text-slate-900' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Bold className="h-3.5 w-3.5" />
              </button>

              <div className="h-4 w-px bg-slate-200" />

              {([
                { align: 'left' as const, Icon: AlignLeft },
                { align: 'center' as const, Icon: AlignCenter },
                { align: 'right' as const, Icon: AlignRight },
              ]).map(({ align, Icon }) => (
                <button
                  key={align}
                  type="button"
                  onClick={() => {
                    onChange(objects.map((o) => o.id === tObj.id ? { ...o, align } as BoardObject : o))
                    onActivity?.()
                  }}
                  title={`Align ${align}`}
                  aria-label={`Align ${align}`}
                  className={`inline-flex items-center justify-center rounded-md h-7 w-7 transition-colors ${
                    (tObj.align ?? 'left') === align ? 'bg-slate-200 text-slate-900' : 'text-slate-500 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                </button>
              ))}

              <div className="h-4 w-px bg-slate-200" />

              <div className="flex items-center gap-0.5">
                {colorSwatches.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      onChange(objects.map((o) => o.id === tObj.id ? { ...o, color: c.value } as BoardObject : o))
                      onActivity?.()
                    }}
                    title={c.label}
                    aria-label={c.label}
                    className="h-5 w-5 rounded-full border border-slate-200 transition-transform hover:scale-110"
                    style={{
                      backgroundColor: c.value,
                      outline: tObj.color === c.value ? '2px solid #3b82f6' : 'none',
                      outlineOffset: '1px',
                    }}
                  />
                ))}
              </div>

              <div className="h-4 w-px bg-slate-200" />

              <button
                type="button"
                onClick={() => {
                  const nextLocked = tObj.locked !== true
                  onChange(
                    objects.map((o) =>
                      o.id === tObj.id
                        ? (nextLocked ? { ...o, locked: true } : (() => { const { locked, ...rest } = o as any; return rest })())
                        : o
                    )
                  )
                  onActivity?.()
                }}
                title={tObj.locked === true ? 'Unlock' : 'Lock'}
                aria-label={tObj.locked === true ? 'Unlock element' : 'Lock element'}
                className={`inline-flex items-center justify-center rounded-md h-7 w-7 transition-colors ${
                  tObj.locked === true
                    ? 'bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100'
                    : 'text-slate-500 hover:bg-slate-100'
                }`}
              >
                {tObj.locked === true ? <Lock className="h-3.5 w-3.5" /> : <LockOpen className="h-3.5 w-3.5" />}
              </button>

              <button
                type="button"
                onClick={() => {
                  onChange(objects.filter((o) => o.id !== tObj.id))
                  setSelectedId(null)
                  onActivity?.()
                }}
                disabled={tObj.locked === true}
                title={tObj.locked === true ? 'Unlock before deleting' : 'Delete'}
                aria-label="Delete element"
                className="inline-flex items-center justify-center rounded-md h-7 w-7 text-slate-400 hover:bg-red-50 hover:text-red-600 transition-colors disabled:opacity-30"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          )
        })()}
        {tool === 'select' && selBounds && selectedObj && !textEdit && !readOnly && selectedObj.type !== 'text' && (
          <div
            className="absolute z-30 flex items-center gap-1 rounded-lg border border-slate-200 bg-white/95 px-1.5 py-1 shadow-md backdrop-blur-xs select-none transition-all"
            style={{
              left: `${Math.max(48, Math.min(scaledWidth - 60, (selBounds.x + selBounds.w / 2) * scale))}px`,
              top: `${Math.max(8, selBounds.y * scale - 42)}px`,
              transform: 'translateX(-50%)',
            }}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => {
                const nextLocked = selectedObj.locked !== true
                onChange(
                  objects.map((o) =>
                    o.id === selectedObj.id
                      ? (nextLocked ? { ...o, locked: true } : (() => { const { locked, ...rest } = o as any; return rest })())
                      : o
                  )
                )
                onActivity?.()
              }}
              title={selectedObj.locked === true ? 'Unlock element (allow moving and editing)' : 'Lock element in place'}
              aria-label={selectedObj.locked === true ? 'Unlock element' : 'Lock element'}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold transition-colors ${
                selectedObj.locked === true
                  ? 'bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {selectedObj.locked === true ? (
                <>
                  <Lock className="h-3.5 w-3.5 text-amber-600" />
                  <span>Unlock</span>
                </>
              ) : (
                <>
                  <LockOpen className="h-3.5 w-3.5 text-slate-500" />
                  <span>Lock</span>
                </>
              )}
            </button>

            <div className="h-4 w-px bg-slate-200" />

            <button
              type="button"
              onClick={() => {
                onChange(objects.filter((o) => o.id !== selectedObj.id))
                setSelectedId(null)
                onActivity?.()
              }}
              disabled={selectedObj.locked === true}
              title={selectedObj.locked === true ? 'Unlock element before deleting' : 'Delete element'}
              aria-label="Delete element"
              className="inline-flex items-center justify-center rounded-md p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 transition-colors disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-slate-400"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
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
                const cx = (cursor.x / BOARD_WIDTH) * scaledWidth
                const cy = (cursor.y / BOARD_HEIGHT) * scaledHeight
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
        {textEdit && (() => {
          const isSticky = textEdit.variant === 'sticky'
          const editSize = textEdit.size ?? 32
          const theme = isSticky ? getStickyNoteTheme(textEdit.color || color) : null
          const lines = (textEdit.value || '').split('\n')
          const editColorSwatches = isSticky ? STICKY_NOTE_COLORS : BOARD_COLORS

          const editToolbar = !readOnly && (
            <div
              className="absolute z-30 flex items-center gap-1 rounded-lg border border-slate-200 bg-white/95 px-1.5 py-1 shadow-md backdrop-blur-xs select-none"
              style={{
                left: `${Math.max(8, textEdit.x * scale + ((isSticky ? (textEdit.width ?? 220) : (textEdit.width ?? 120)) * scale) / 2)}px`,
                top: `${Math.max(8, textEdit.y * scale - 44)}px`,
                transform: 'translateX(-50%)',
              }}
              onPointerDown={(e) => e.stopPropagation()}
              onMouseDown={(e) => e.preventDefault()}
            >
              <select
                value={editSize}
                onChange={(e) => setTextEdit({ ...textEdit, size: Number(e.target.value) })}
                onMouseDown={(e) => e.stopPropagation()}
                className="h-7 rounded border border-slate-200 bg-white px-1 text-xs font-semibold text-slate-700 outline-none"
                aria-label="Font size"
              >
                {[14, 18, 24, 32, 40, 48, 64].map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>

              <button
                type="button"
                onMouseDown={(e) => { e.preventDefault(); setTextEdit({ ...textEdit, bold: !textEdit.bold }) }}
                title="Bold"
                aria-label="Bold"
                className={`inline-flex items-center justify-center rounded-md h-7 w-7 text-xs font-bold transition-colors ${
                  textEdit.bold ? 'bg-slate-200 text-slate-900' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Bold className="h-3.5 w-3.5" />
              </button>

              <div className="h-4 w-px bg-slate-200" />

              {([
                { align: 'left' as const, Icon: AlignLeft },
                { align: 'center' as const, Icon: AlignCenter },
                { align: 'right' as const, Icon: AlignRight },
              ]).map(({ align, Icon }) => (
                <button
                  key={align}
                  type="button"
                  onMouseDown={(e) => { e.preventDefault(); setTextEdit({ ...textEdit, align }) }}
                  title={`Align ${align}`}
                  aria-label={`Align ${align}`}
                  className={`inline-flex items-center justify-center rounded-md h-7 w-7 transition-colors ${
                    (textEdit.align ?? 'left') === align ? 'bg-slate-200 text-slate-900' : 'text-slate-500 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                </button>
              ))}

              <div className="h-4 w-px bg-slate-200" />

              <div className="flex items-center gap-0.5">
                {editColorSwatches.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onMouseDown={(e) => { e.preventDefault(); setTextEdit({ ...textEdit, color: c.value }) }}
                    title={c.label}
                    aria-label={c.label}
                    className="h-5 w-5 rounded-full border border-slate-200 transition-transform hover:scale-110"
                    style={{
                      backgroundColor: c.value,
                      outline: (textEdit.color || color) === c.value ? '2px solid #3b82f6' : 'none',
                      outlineOffset: '1px',
                    }}
                  />
                ))}
              </div>
            </div>
          )

          if (isSticky && theme) {
            const w = textEdit.width ?? 220
            const h = textEdit.height ?? 200

            return (
              <>
                {editToolbar}
                <textarea
                  autoFocus
                  aria-label="Sticky note text"
                  value={textEdit.value}
                  onChange={(e) => setTextEdit({ ...textEdit, value: e.target.value })}
                  onBlur={commitText}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') setTextEdit(null)
                    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) commitText()
                  }}
                  placeholder="Write sticky note..."
                  rows={Math.max(3, lines.length)}
                  className="absolute z-20 outline-none resize-none transition-none"
                  style={{
                    zIndex: 20,
                    left: textEdit.x * scale,
                    top: textEdit.y * scale,
                    width: w * scale,
                    height: h * scale,
                    backgroundColor: theme.bg,
                    borderColor: theme.border,
                    borderWidth: '1.5px',
                    borderStyle: 'solid',
                    borderRadius: `${8 * scale}px`,
                    color: theme.text,
                    fontFamily: '"Plus Jakarta Sans", system-ui, -apple-system, sans-serif',
                    fontWeight: textEdit.bold ? 700 : 600,
                    fontSize: `${editSize * scale}px`,
                    lineHeight: 1.35,
                    padding: `${16 * scale}px ${18 * scale}px`,
                    boxShadow: '2px 4px 10px rgba(15, 23, 42, 0.12)',
                    boxSizing: 'border-box',
                    overflow: 'hidden',
                    textAlign: textEdit.align ?? 'left',
                  }}
                />
              </>
            )
          }

          const placeholder = 'Type text...'
          const rawMaxLen = lines.length === 1 && lines[0].length === 0 ? placeholder.length * 0.55 : Math.max(...lines.map((l) => l.length * 0.6))
          const boardW = textEdit.width ?? (Math.max(rawMaxLen * editSize, 40) + 16)
          const boardH = textEdit.height ?? (Math.max(1, lines.length) * editSize * 1.3 + 6)
          const w = Math.round(boardW * scale)
          const h = Math.round(boardH * scale)

          const cornerR = 4.5
          const handleStroke = '#3b82f6'
          const corners = [
            { key: 'tl', cx: textEdit.x * scale - 2, cy: textEdit.y * scale - 2 },
            { key: 'tr', cx: textEdit.x * scale + w + 2, cy: textEdit.y * scale - 2 },
            { key: 'bl', cx: textEdit.x * scale - 2, cy: textEdit.y * scale + h + 2 },
            { key: 'br', cx: textEdit.x * scale + w + 2, cy: textEdit.y * scale + h + 2 },
          ]

          return (
            <>
              {editToolbar}
              <svg
                className="pointer-events-none absolute inset-0"
                style={{ width: scaledWidth, height: scaledHeight }}
                viewBox={`0 0 ${scaledWidth} ${scaledHeight}`}
              >
                {corners.map(({ key, cx, cy }) => (
                  <circle key={key} cx={cx} cy={cy} r={cornerR} fill="white" stroke={handleStroke} strokeWidth="1.5" />
                ))}
              </svg>
              <textarea
                autoFocus
                aria-label="Text"
                value={textEdit.value}
                onChange={(e) => setTextEdit({ ...textEdit, value: e.target.value })}
                onBlur={(e) => {
                  const el = e.currentTarget
                  const newBoardW = Math.round(el.offsetWidth / scale)
                  if (newBoardW !== textEdit.width) {
                    textEditRef.current = { ...textEditRef.current!, width: newBoardW }
                  }
                  commitText()
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setTextEdit(null)
                  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) commitText()
                }}
                onMouseUp={(e) => {
                  const el = e.currentTarget
                  const newBoardW = Math.round(el.offsetWidth / scale)
                  if (newBoardW !== (textEdit.width ? textEdit.width * scale : undefined)) {
                    setTextEdit({ ...textEdit, width: newBoardW })
                  }
                }}
                placeholder="Type text..."
                rows={Math.max(1, lines.length)}
                className="absolute z-20 outline-none resize-none overflow-hidden transition-none"
                style={{
                  zIndex: 20,
                  left: textEdit.x * scale,
                  top: textEdit.y * scale,
                  width: w,
                  height: h,
                  maxWidth: (BOARD_WIDTH - textEdit.x) * scale,
                  fontSize: `${editSize * scale}px`,
                  lineHeight: 1.3,
                  fontFamily: '"Plus Jakarta Sans", system-ui, -apple-system, sans-serif',
                  fontWeight: textEdit.bold ? 700 : 600,
                  color: textEdit.color || color,
                  backgroundColor: 'transparent',
                  border: '1.5px solid #3b82f6',
                  borderRadius: '4px',
                  padding: '0px',
                  boxSizing: 'border-box',
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-word',
                  textAlign: textEdit.align ?? 'left',
                }}
              />
            </>
          )
        })()}

      </div>
    </div>
  )
}
