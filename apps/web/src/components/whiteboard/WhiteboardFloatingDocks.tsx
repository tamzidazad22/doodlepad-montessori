'use client'

import { useEffect, useRef, useState } from 'react'
import {
  ArrowUpRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Circle,
  Eraser,
  Hand,
  Highlighter,
  Image as ImageIcon,
  LayoutGrid,
  Layers,
  Maximize2,
  Minimize2,
  Minus,
  MousePointer,
  Pen,
  Plus,
  Redo2,
  ScrollText,
  Square,
  StickyNote,
  Trash2,
  Type,
  Undo2,
} from 'lucide-react'
import { BOARD_COLORS, STICKY_NOTE_COLORS, getStickyNoteTheme, STROKE_WIDTHS } from '@/lib/whiteboard'
import type { ToolId } from './WhiteboardCanvas'
import { navigatePage, type DeckViewMode, type WhiteboardPage } from './WhiteboardPagesDeck'

// ── Shared button classes ──────────────────────────────────────────────────────

const btn =
  'inline-flex h-8 min-w-8 items-center justify-center gap-1 rounded-lg border p-1.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40'
const idle = 'border-[var(--line)] bg-white text-slate-600 hover:bg-[var(--bg-soft)]'
const active = 'border-[var(--emerald)] bg-[var(--emerald-tint)] text-[var(--emerald-dark)]'

const PRIMARY_TOOLS: { id: ToolId; label: string; icon: typeof Pen }[] = [
  { id: 'select', label: 'Select', icon: MousePointer },
  { id: 'pan', label: 'Pan', icon: Hand },
  { id: 'pen', label: 'Pen', icon: Pen },
  { id: 'highlighter', label: 'Highlighter', icon: Highlighter },
]

const SHAPES: { id: ToolId; label: string; icon: typeof Square }[] = [
  { id: 'rectangle', label: 'Rectangle', icon: Square },
  { id: 'circle', label: 'Circle', icon: Circle },
  { id: 'line', label: 'Line', icon: Minus },
  { id: 'arrow', label: 'Arrow', icon: ArrowUpRight },
]

const SECONDARY_TOOLS: { id: ToolId; label: string; icon: typeof Pen }[] = [
  { id: 'text', label: 'Text', icon: Type },
  { id: 'sticky', label: 'Sticky note', icon: StickyNote },
  { id: 'eraser', label: 'Eraser', icon: Eraser },
]

// ── FloatingToolDock ───────────────────────────────────────────────────────────

export type FloatingToolDockProps = {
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
  onInsertImage?: (file: File) => void
  isStickySelected?: boolean
}

export function FloatingToolDock(p: FloatingToolDockProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [openMenu, setOpenMenu] = useState<'shapes' | 'color' | 'width' | null>(null)

  useEffect(() => {
    function handleClickOutside(e: MouseEvent | TouchEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpenMenu(null)
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpenMenu(null)
    }
    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('touchstart', handleClickOutside)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('touchstart', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [])

  const currentShape = SHAPES.find((s) => s.id === p.tool)
  const isShapeActive = Boolean(currentShape)
  const ShapeIcon = currentShape ? currentShape.icon : Square

  const isStickyMode = p.tool === 'sticky' || Boolean(p.isStickySelected)
  const currentStickyTheme = getStickyNoteTheme(p.color)
  const currentColor = isStickyMode
    ? STICKY_NOTE_COLORS.find((c) => c.value.toLowerCase() === p.color.toLowerCase()) || {
        id: 'yellow',
        label: 'Yellow',
        value: currentStickyTheme.bg,
      }
    : BOARD_COLORS.find((c) => c.value === p.color) || BOARD_COLORS[0]

  return (
    <div
      ref={containerRef}
      role="toolbar"
      aria-label="Drawing tools"
      className="absolute bottom-4 left-1/2 w-max max-w-[calc(100%-1rem)] -translate-x-1/2 z-30 shadow-lg rounded-xl bg-white border border-slate-200/80 px-2 py-1.5 flex flex-wrap items-center justify-center gap-1 @max-[70rem]:bottom-16 @max-[26rem]:bottom-28"
    >
      {/* ── Primary tools ── */}
      <div className="flex flex-wrap justify-center items-center gap-0.5" role="group" aria-label="Tools">
        {PRIMARY_TOOLS.map((t) => (
          <button
            key={t.id}
            type="button"
            disabled={p.disabled}
            aria-pressed={p.tool === t.id}
            title={t.label}
            aria-label={t.label}
            onClick={() => { p.setTool(t.id); setOpenMenu(null) }}
            className={`${btn} ${p.tool === t.id ? active : idle}`}
          >
            <t.icon className="h-4 w-4" />
          </button>
        ))}

        {/* Shapes dropdown */}
        <div className="@min-[34rem]:relative">
          <button
            type="button"
            disabled={p.disabled}
            aria-pressed={isShapeActive || openMenu === 'shapes'}
            title={currentShape ? `Shape: ${currentShape.label}` : 'Shapes'}
            aria-label={currentShape ? `Shape: ${currentShape.label}` : 'Shapes'}
            onClick={() => setOpenMenu(openMenu === 'shapes' ? null : 'shapes')}
            className={`${btn} ${isShapeActive ? active : idle} pr-1`}
          >
            <ShapeIcon className="h-4 w-4" />
            <ChevronDown className="h-3 w-3 opacity-60" />
          </button>

          {openMenu === 'shapes' && (
            <div
              className="absolute left-1/2 -translate-x-1/2 @min-[34rem]:left-0 @min-[34rem]:translate-x-0 bottom-full mb-1.5 z-50 flex items-center gap-1 rounded-xl border border-[var(--line)] bg-white p-1.5 shadow-lg animate-in fade-in zoom-in-95 duration-100"
              role="group"
              aria-label="Shapes palette"
            >
              {SHAPES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  aria-pressed={p.tool === s.id}
                  title={s.label}
                  aria-label={s.label}
                  onClick={() => { p.setTool(s.id); setOpenMenu(null) }}
                  className={`${btn} ${p.tool === s.id ? active : idle}`}
                >
                  <s.icon className="h-4 w-4" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Secondary tools */}
        {SECONDARY_TOOLS.map((t) => (
          <button
            key={t.id}
            type="button"
            disabled={p.disabled}
            aria-pressed={p.tool === t.id}
            title={t.label}
            aria-label={t.label}
            onClick={() => { p.setTool(t.id); setOpenMenu(null) }}
            className={`${btn} ${p.tool === t.id ? active : idle}`}
          >
            <t.icon className="h-4 w-4" />
          </button>
        ))}

        {/* Image upload */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          aria-hidden="true"
          tabIndex={-1}
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) { p.onInsertImage?.(file); e.target.value = '' }
          }}
        />
        <button
          type="button"
          disabled={p.disabled || !p.onInsertImage}
          aria-label="Upload image"
          title="Upload image"
          onClick={() => { fileInputRef.current?.click(); setOpenMenu(null) }}
          className={`${btn} ${idle}`}
        >
          <ImageIcon className="h-4 w-4" />
        </button>
      </div>

      <div className="h-5 w-px bg-[var(--line)] mx-0.5 shrink-0" aria-hidden="true" />

      {/* ── Color picker ── */}
      <div className="shrink-0 @min-[34rem]:relative" role="group" aria-label="Color selection">
        <button
          type="button"
          disabled={p.disabled}
          aria-label={`Color: ${currentColor.label}`}
          title={`Color: ${currentColor.label}`}
          onClick={() => setOpenMenu(openMenu === 'color' ? null : 'color')}
          className={`${btn} ${idle} px-2 gap-1.5`}
        >
          <span
            className="h-4 w-4 rounded-full border border-black/20 shadow-xs"
            style={{ backgroundColor: isStickyMode ? currentStickyTheme.bg : p.color }}
          />
          <ChevronDown className="h-3 w-3 opacity-60" />
        </button>

        {openMenu === 'color' && (
          <div
            className="absolute left-1/2 -translate-x-1/2 @min-[34rem]:left-auto @min-[34rem]:right-0 @min-[34rem]:translate-x-0 bottom-full mb-1.5 z-50 flex flex-col gap-2 rounded-xl border border-[var(--line)] bg-white p-2 shadow-lg animate-in fade-in zoom-in-95 duration-100"
            role="group"
            aria-label="Color palette"
          >
            {isStickyMode ? (
              <div className="flex flex-col gap-1.5">
                <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider px-1">
                  Sticky Colors
                </span>
                <div className="flex items-center gap-1.5">
                  {STICKY_NOTE_COLORS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      aria-label={`Sticky note: ${c.label}`}
                      aria-pressed={p.color.toLowerCase() === c.value.toLowerCase()}
                      title={c.label}
                      onClick={() => { p.setColor(c.value); setOpenMenu(null) }}
                      className={`h-6 w-6 rounded-md border transition-transform shrink-0 hover:scale-110 ${
                        p.color.toLowerCase() === c.value.toLowerCase()
                          ? 'scale-110 border-slate-700 shadow-xs ring-2 ring-[var(--emerald)] ring-offset-1'
                          : 'border-black/20 hover:shadow-xs'
                      }`}
                      style={{ backgroundColor: c.value, borderColor: c.border }}
                    />
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                {BOARD_COLORS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    aria-label={c.label}
                    aria-pressed={p.color === c.value}
                    title={c.label}
                    onClick={() => { p.setColor(c.value); setOpenMenu(null) }}
                    className={`h-6 w-6 rounded-full border-2 transition-transform shrink-0 hover:scale-110 ${
                      p.color === c.value
                        ? 'scale-110 border-[var(--navy)] ring-2 ring-[var(--emerald)] ring-offset-1'
                        : 'border-white shadow-[0_0_0_1px_var(--line)]'
                    }`}
                    style={{ background: c.value }}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* ── Inline sticky palette ── */}
      {isStickyMode && (
        <div
          className="flex items-center gap-0.5 px-1 py-0.5 rounded-lg bg-slate-50 border border-slate-200/80 shrink-0"
          role="group"
          aria-label="Sticky note colors"
        >
          {STICKY_NOTE_COLORS.map((c) => {
            const isSel =
              p.color.toLowerCase() === c.value.toLowerCase() ||
              (!STICKY_NOTE_COLORS.some((sc) => sc.value.toLowerCase() === p.color.toLowerCase()) && c.id === 'yellow')
            return (
              <button
                key={c.id}
                type="button"
                title={`Sticky note color: ${c.label}`}
                aria-label={`Sticky note color: ${c.label}`}
                aria-pressed={isSel}
                onClick={() => p.setColor(c.value)}
                className={`h-5 w-5 rounded-md border transition-transform shrink-0 ${
                  isSel
                    ? 'scale-110 border-slate-800 shadow-xs ring-1 ring-[var(--emerald)]'
                    : 'border-black/15 hover:scale-105'
                }`}
                style={{ backgroundColor: c.value, borderColor: c.border }}
              />
            )
          })}
        </div>
      )}

      {/* ── Stroke width ── */}
      <div className="shrink-0 @min-[34rem]:relative" role="group" aria-label="Stroke width selection">
        <button
          type="button"
          disabled={p.disabled}
          aria-label={`Stroke width: ${p.width}px`}
          title={`Stroke width: ${p.width}px`}
          onClick={() => setOpenMenu(openMenu === 'width' ? null : 'width')}
          className={`${btn} ${idle} px-2 gap-1.5`}
        >
          <span
            className="rounded-full bg-current"
            style={{ width: Math.min(p.width, 12) + 2, height: Math.min(p.width, 12) + 2 }}
          />
          <ChevronDown className="h-3 w-3 opacity-60" />
        </button>

        {openMenu === 'width' && (
          <div
            className="absolute left-1/2 -translate-x-1/2 @min-[34rem]:left-auto @min-[34rem]:right-0 @min-[34rem]:translate-x-0 bottom-full mb-1.5 z-50 flex items-center gap-1.5 rounded-xl border border-[var(--line)] bg-white p-1.5 shadow-lg animate-in fade-in zoom-in-95 duration-100"
            role="group"
            aria-label="Stroke width palette"
          >
            {STROKE_WIDTHS.map((w) => (
              <button
                key={w}
                type="button"
                aria-pressed={p.width === w}
                aria-label={`${w} pixel stroke`}
                title={`${w}px`}
                onClick={() => { p.setWidth(w); setOpenMenu(null) }}
                className={`${btn} h-8 w-8 min-w-8 ${p.width === w ? active : idle}`}
              >
                <span
                  className="rounded-full bg-current"
                  style={{ width: Math.min(w, 14) + 2, height: Math.min(w, 14) + 2 }}
                />
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="h-5 w-px bg-[var(--line)] mx-0.5 shrink-0" aria-hidden="true" />

      {/* ── History ── */}
      <div className="flex items-center gap-0.5 shrink-0" role="group" aria-label="History">
        <button
          type="button"
          onClick={p.onUndo}
          disabled={p.disabled || !p.canUndo}
          aria-label="Undo"
          title="Undo"
          className={`${btn} ${idle}`}
        >
          <Undo2 className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={p.onRedo}
          disabled={p.disabled || !p.canRedo}
          aria-label="Redo"
          title="Redo"
          className={`${btn} ${idle}`}
        >
          <Redo2 className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={p.onClear}
          disabled={p.disabled}
          aria-label="Clear canvas"
          title="Clear canvas"
          className={`${btn} ${idle}`}
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
    </div>
  )
}

// ── FloatingPageNav ────────────────────────────────────────────────────────────

export type FloatingPageNavProps = {
  pages: WhiteboardPage[]
  activePageIndex: number
  viewMode: DeckViewMode
  filmstripOpen: boolean
  onViewModeChange: (mode: DeckViewMode) => void
  onPageChange: (index: number) => void
  onToggleFilmstrip: () => void
  onAddPage: () => void
}

export function FloatingPageNav({
  pages,
  activePageIndex,
  viewMode,
  filmstripOpen,
  onViewModeChange,
  onPageChange,
  onToggleFilmstrip,
  onAddPage,
}: FloatingPageNavProps) {
  const navBtn =
    'inline-flex h-7 min-w-7 items-center justify-center rounded-md border border-[var(--line)] text-slate-600 hover:bg-[var(--bg-soft)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors'
  const toggleActive =
    'border-[var(--emerald)] bg-[var(--emerald-tint)] text-[var(--emerald-dark)]'
  const toggleIdle =
    'border-[var(--line)] text-slate-500 hover:bg-[var(--bg-soft)]'

  return (
    <div
      className="absolute bottom-4 left-4 z-30 shadow-lg rounded-xl bg-white border border-slate-200 px-2 py-1.5 flex items-center gap-1.5 text-xs @max-[26rem]:bottom-16"
      aria-label="Page navigation"
    >
      {viewMode === 'single' && (
        <>
          <button
            type="button"
            disabled={activePageIndex === 0}
            onClick={() => onPageChange(navigatePage(activePageIndex, 'prev', pages.length))}
            aria-label="Previous page"
            title="Previous page"
            className={navBtn}
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>

          <span className="font-semibold text-[var(--navy)] tabular-nums px-1 select-none">
            {activePageIndex + 1} / {pages.length}
          </span>

          <button
            type="button"
            disabled={activePageIndex === pages.length - 1}
            onClick={() => onPageChange(navigatePage(activePageIndex, 'next', pages.length))}
            aria-label="Next page"
            title="Next page"
            className={navBtn}
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </>
      )}

      <button
        type="button"
        onClick={onAddPage}
        aria-label="Add page"
        title="Add page"
        className={`${navBtn} px-1.5 gap-0.5 text-[var(--navy)] font-semibold`}
      >
        <Plus className="h-3.5 w-3.5" />
      </button>

      <div className="h-5 w-px bg-[var(--line)] shrink-0" aria-hidden="true" />

      {/* View mode toggle */}
      <div className="inline-flex items-center rounded-lg border border-[var(--line)] bg-[var(--bg-soft)] p-0.5" role="group" aria-label="Page view mode">
        <button
          type="button"
          onClick={() => onViewModeChange('single')}
          aria-pressed={viewMode === 'single'}
          title="Single Page"
          aria-label="Single Page"
          className={`inline-flex h-6 w-6 items-center justify-center rounded-md transition-colors ${
            viewMode === 'single' ? 'bg-white text-[var(--navy)] shadow-sm' : 'text-slate-400'
          }`}
        >
          <Layers className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onViewModeChange('vertical_scroll')}
          aria-pressed={viewMode === 'vertical_scroll'}
          title="Vertical Scroll"
          aria-label="Vertical Scroll"
          className={`inline-flex h-6 w-6 items-center justify-center rounded-md transition-colors ${
            viewMode === 'vertical_scroll' ? 'bg-white text-[var(--navy)] shadow-sm' : 'text-slate-400'
          }`}
        >
          <ScrollText className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Filmstrip toggle */}
      <button
        type="button"
        onClick={onToggleFilmstrip}
        aria-pressed={filmstripOpen}
        title="Filmstrip"
        aria-label="Toggle filmstrip"
        className={`inline-flex h-7 w-7 items-center justify-center rounded-md border transition-colors ${
          filmstripOpen ? toggleActive : toggleIdle
        }`}
      >
        <LayoutGrid className="h-3.5 w-3.5" />
      </button>
    </div>
  )
}

// ── FloatingZoomCapsule ────────────────────────────────────────────────────────

export type FloatingZoomCapsuleProps = {
  zoom: number
  setZoom: (z: number) => void
  isFullscreen?: boolean
  onToggleFullscreen?: () => void
}

export function FloatingZoomCapsule({ zoom, setZoom, isFullscreen, onToggleFullscreen }: FloatingZoomCapsuleProps) {
  const zoomBy = (d: number) =>
    setZoom(Math.min(2.5, Math.max(1.0, Math.round((zoom + d) * 100) / 100)))

  const zBtn =
    'inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-600 hover:bg-[var(--bg-soft)] hover:text-[var(--navy)] transition-colors disabled:opacity-30 disabled:cursor-not-allowed'

  return (
    <div
      className="absolute bottom-4 right-4 z-30 shadow-lg rounded-xl bg-white border border-slate-200 px-2 py-1.5 flex items-center gap-2 text-xs"
      aria-label="Zoom controls"
    >
      <button
        type="button"
        onClick={() => zoomBy(-0.25)}
        disabled={zoom <= 1.0}
        aria-label="Zoom out"
        title="Zoom out"
        className={zBtn}
      >
        <Minus className="h-3.5 w-3.5" />
      </button>

      <button
        type="button"
        onClick={() => setZoom(1)}
        aria-label="Reset zoom to 100%"
        title="Reset zoom to 100%"
        className="min-w-8 px-1 py-0.5 text-center font-semibold text-slate-700 hover:bg-[var(--bg-soft)] rounded transition-colors tabular-nums"
      >
        {Math.round(zoom * 100)}%
      </button>

      <button
        type="button"
        onClick={() => zoomBy(0.25)}
        disabled={zoom >= 2.5}
        aria-label="Zoom in"
        title="Zoom in"
        className={zBtn}
      >
        <Plus className="h-3.5 w-3.5" />
      </button>

      {onToggleFullscreen && (
        <>
          <div className="h-5 w-px bg-[var(--line)] shrink-0" aria-hidden="true" />
          <button
            type="button"
            onClick={onToggleFullscreen}
            aria-label={isFullscreen ? 'Exit full screen' : 'Full screen'}
            title={isFullscreen ? 'Exit full screen' : 'Full screen'}
            className={zBtn}
          >
            {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>
        </>
      )}
    </div>
  )
}
