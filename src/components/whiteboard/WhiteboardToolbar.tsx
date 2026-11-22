'use client'

import { ArrowUpRight, Circle, Eraser, Highlighter, Minus, Pen, Redo2, Square, StickyNote, Trash2, Type, Undo2, ZoomIn, ZoomOut, Maximize2 } from 'lucide-react'
import { BOARD_COLORS, STROKE_WIDTHS } from '@/lib/whiteboard'
import type { ToolId } from './WhiteboardCanvas'

const TOOLS: { id: ToolId; label: string; icon: typeof Pen }[] = [
  { id: 'pen', label: 'Pen', icon: Pen },
  { id: 'highlighter', label: 'Highlighter', icon: Highlighter },
  { id: 'rectangle', label: 'Rectangle', icon: Square },
  { id: 'circle', label: 'Circle', icon: Circle },
  { id: 'line', label: 'Line', icon: Minus },
  { id: 'arrow', label: 'Arrow', icon: ArrowUpRight },
  { id: 'text', label: 'Text', icon: Type },
  { id: 'sticky', label: 'Sticky note', icon: StickyNote },
  { id: 'eraser', label: 'Eraser', icon: Eraser },
]

const btn = 'inline-flex h-9 min-w-9 items-center justify-center gap-1.5 rounded-lg border px-2 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40'
const idle = 'border-[var(--line)] bg-white text-slate-600 hover:bg-[var(--bg-soft)]'
const active = 'border-[var(--emerald)] bg-[var(--emerald-tint)] text-[var(--emerald-dark)]'

export type ToolbarProps = {
  tool: ToolId
  setTool: (t: ToolId) => void
  color: string
  setColor: (c: string) => void
  width: number
  setWidth: (w: number) => void
  canUndo: boolean
  canRedo: boolean
  onUndo: () => void
  onRedo: () => void
  onClear: () => void
  zoom: number
  setZoom: (z: number) => void
  disabled?: boolean
}

export default function WhiteboardToolbar(p: ToolbarProps) {
  const zoomBy = (d: number) => p.setZoom(Math.min(3, Math.max(0.5, Math.round((p.zoom + d) * 100) / 100)))
  return (
    <div role="toolbar" aria-label="Drawing tools" className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-[var(--line)] bg-white p-2">
      <div className="flex flex-wrap gap-1" role="group" aria-label="Tools">
        {TOOLS.map((t) => (
          <button key={t.id} type="button" disabled={p.disabled} aria-pressed={p.tool === t.id} title={t.label} aria-label={t.label} onClick={() => p.setTool(t.id)} className={`${btn} ${p.tool === t.id ? active : idle}`}>
            <t.icon className="h-4 w-4" />
          </button>
        ))}
      </div>
      <div className="flex items-center gap-1" role="group" aria-label="Colors">
        {BOARD_COLORS.map((c) => (
          <button
            key={c.id}
            type="button"
            disabled={p.disabled}
            aria-label={c.label}
            aria-pressed={p.color === c.value}
            title={c.label}
            onClick={() => p.setColor(c.value)}
            className={`h-6 w-6 rounded-full border-2 transition-transform ${p.color === c.value ? 'scale-110 border-[var(--navy)] ring-2 ring-[var(--emerald)] ring-offset-1' : 'border-white shadow-[0_0_0_1px_var(--line)]'}`}
            style={{ background: c.value }}
          />
        ))}
      </div>
      <div className="flex items-center gap-1" role="group" aria-label="Stroke width">
        {STROKE_WIDTHS.map((w) => (
          <button key={w} type="button" disabled={p.disabled} aria-pressed={p.width === w} aria-label={`${w} pixel stroke`} title={`${w}px`} onClick={() => p.setWidth(w)} className={`${btn} w-9 ${p.width === w ? active : idle}`}>
            <span className="rounded-full bg-current" style={{ width: Math.min(w, 14) + 2, height: Math.min(w, 14) + 2 }} />
          </button>
        ))}
      </div>
      <div className="flex items-center gap-1" role="group" aria-label="History">
        <button type="button" onClick={p.onUndo} disabled={p.disabled || !p.canUndo} aria-label="Undo" title="Undo" className={`${btn} ${idle}`}>
          <Undo2 className="h-4 w-4" />
        </button>
        <button type="button" onClick={p.onRedo} disabled={p.disabled || !p.canRedo} aria-label="Redo" title="Redo" className={`${btn} ${idle}`}>
          <Redo2 className="h-4 w-4" />
        </button>
        <button type="button" onClick={p.onClear} disabled={p.disabled} aria-label="Clear canvas" title="Clear canvas" className={`${btn} ${idle}`}>
          <Trash2 className="h-4 w-4" />
          <span className="hidden sm:inline">Clear canvas</span>
        </button>
      </div>
      <div className="flex items-center gap-1" role="group" aria-label="Zoom">
        <button type="button" onClick={() => zoomBy(-0.25)} disabled={p.zoom <= 0.5} aria-label="Zoom out" title="Zoom out" className={`${btn} ${idle}`}>
          <ZoomOut className="h-4 w-4" />
        </button>
        <span className="w-10 text-center text-xs font-semibold text-slate-600" aria-live="polite">
          {Math.round(p.zoom * 100)}%
        </span>
        <button type="button" onClick={() => zoomBy(0.25)} disabled={p.zoom >= 3} aria-label="Zoom in" title="Zoom in" className={`${btn} ${idle}`}>
          <ZoomIn className="h-4 w-4" />
        </button>
        <button type="button" onClick={() => p.setZoom(1)} aria-label="Reset zoom" title="Reset zoom" className={`${btn} ${idle}`}>
          <Maximize2 className="h-4 w-4" />
        </button>
      </div>
    </div>
  )
}
