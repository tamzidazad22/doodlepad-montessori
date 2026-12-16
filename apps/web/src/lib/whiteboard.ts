// Pure logic for the Whiteboard Studio. No React, no DOM, no network: everything here is
// serializable and unit tested (tests/whiteboard-studio.test.mjs).
//
// The board is a vector-ish document on a fixed logical canvas (BOARD_WIDTH x BOARD_HEIGHT). The
// client scales it to whatever size it needs, so mini student tiles, the full teacher board and
// exported PNGs all render from the same data.

export const BOARD_WIDTH = 1600
export const BOARD_HEIGHT = 900
export const BOARD_VERSION = 1
export const MAX_OBJECTS = 4000
export const MAX_POINTS_PER_STROKE = 3000
export const MAX_TEXT_LENGTH = 600
export const MAX_RESOURCES = 30 // matches resources() in learning-workflow.ts

export const BOARD_COLORS = [
  { id: 'navy', label: 'Navy', value: '#0f172a' },
  { id: 'emerald', label: 'Emerald', value: '#059669' },
  { id: 'blue', label: 'Blue', value: '#2563eb' },
  { id: 'amber', label: 'Amber', value: '#d97706' },
  { id: 'red', label: 'Red', value: '#dc2626' },
  { id: 'purple', label: 'Purple', value: '#7c3aed' },
] as const

/** Miro-style pastel sticky note colors with matching border and high-contrast text tints */
export const STICKY_NOTE_COLORS = [
  { id: 'yellow', label: 'Yellow', value: '#fef08a', bg: '#fef08a', border: '#facc15', text: '#1e293b' },
  { id: 'blue', label: 'Blue', value: '#bae6fd', bg: '#bae6fd', border: '#38bdf8', text: '#0c4a6e' },
  { id: 'green', label: 'Green', value: '#bbf7d0', bg: '#bbf7d0', border: '#4ade80', text: '#14532d' },
  { id: 'pink', label: 'Pink', value: '#fbcfe8', bg: '#fbcfe8', border: '#f472b6', text: '#831843' },
  { id: 'orange', label: 'Orange', value: '#fed7aa', bg: '#fed7aa', border: '#fb923c', text: '#7c2d12' },
  { id: 'purple', label: 'Purple', value: '#e9d5ff', bg: '#e9d5ff', border: '#c084fc', text: '#581c87' },
  { id: 'gray', label: 'Gray', value: '#e2e8f0', bg: '#e2e8f0', border: '#94a3b8', text: '#1e293b' },
] as const

export type StickyNoteColor = (typeof STICKY_NOTE_COLORS)[number]

export type StickyNoteTheme = {
  bg: string
  border: string
  text: string
}

export function getStickyNoteTheme(color?: string): StickyNoteTheme {
  if (!color) return STICKY_NOTE_COLORS[0]
  const exact = STICKY_NOTE_COLORS.find(
    (c) => c.value.toLowerCase() === color.toLowerCase() || c.id === color.toLowerCase(),
  )
  if (exact) return exact

  const lower = color.toLowerCase()
  if (lower === '#d97706' || lower === '#fef9c3' || lower === '#fef08a' || lower === 'amber' || lower === '#fbbf24') {
    return STICKY_NOTE_COLORS[0] // yellow
  }
  if (lower === '#2563eb' || lower === '#3b82f6' || lower === '#0284c7' || lower === 'blue' || lower === '#bae6fd') {
    return STICKY_NOTE_COLORS[1] // blue
  }
  if (lower === '#059669' || lower === '#10b981' || lower === 'emerald' || lower === 'green' || lower === '#bbf7d0') {
    return STICKY_NOTE_COLORS[2] // green
  }
  if (lower === '#dc2626' || lower === '#ef4444' || lower === '#e11d48' || lower === 'red' || lower === 'pink' || lower === '#fbcfe8') {
    return STICKY_NOTE_COLORS[3] // pink
  }
  if (lower === '#f97316' || lower === '#ea580c' || lower === 'orange' || lower === '#fed7aa') {
    return STICKY_NOTE_COLORS[4] // orange
  }
  if (lower === '#7c3aed' || lower === '#8b5cf6' || lower === 'purple' || lower === '#e9d5ff') {
    return STICKY_NOTE_COLORS[5] // purple
  }
  if (lower === '#0f172a' || lower === '#334155' || lower === '#64748b' || lower === 'navy' || lower === 'gray' || lower === '#e2e8f0') {
    return STICKY_NOTE_COLORS[6] // gray
  }
  return STICKY_NOTE_COLORS[0]
}

export const STROKE_WIDTHS = [2, 4, 8, 16] as const

export const BOARD_TEMPLATES = [
  { id: 'blank', label: 'Blank board' },
  { id: 'number_line', label: 'Number line' },
  { id: 'graph_grid', label: 'Graph grid' },
  { id: 'ten_frame', label: 'Ten frame' },
  { id: 'sentence_frame', label: 'Sentence frame' },
] as const

export type BoardTemplate = (typeof BOARD_TEMPLATES)[number]['id']
export type StrokeTool = 'pen' | 'highlighter'
export type ShapeKind = 'rectangle' | 'circle' | 'line' | 'arrow'
/** base = the author's own work; feedback = teacher markup layered over a student's board. */
export type BoardLayer = 'base' | 'feedback'
/** shared = one collaborative board per class/session that teacher, students and parents all draw on. */
export type BoardKind = 'teacher' | 'student' | 'feedback' | 'shared'

/**
 * Per-object metadata. `by`/`byName` are the author stamp on shared-board objects (always set by the
 * server, never trusted from the client). `locked` pins teacher prompt templates in place: locked
 * objects cannot be dragged, resized, erased or cleared.
 */
export type ObjectAuthor = { by?: string; byName?: string; locked?: boolean }
export const MAX_AUTHOR_ID_LENGTH = 64
export const MAX_AUTHOR_NAME_LENGTH = 40

export type StrokeObject = {
  id: string
  type: 'stroke'
  tool: StrokeTool
  color: string
  width: number
  /** Flat [x0, y0, x1, y1, ...] in board coordinates. */
  points: number[]
} & ObjectAuthor
export type ShapeObject = {
  id: string
  type: 'shape'
  shape: ShapeKind
  color: string
  width: number
  x1: number
  y1: number
  x2: number
  y2: number
} & ObjectAuthor
export type TextObject = {
  id: string
  type: 'text'
  variant: 'text' | 'sticky'
  color: string
  x: number
  y: number
  text: string
  size: number
  width?: number
  height?: number
  bold?: boolean
  align?: 'left' | 'center' | 'right'
} & ObjectAuthor
export type ImageObject = {
  id: string
  type: 'image'
  url: string // data URL or media URL
  x: number
  y: number
  width: number
  height: number
} & ObjectAuthor
export type BoardObject = StrokeObject | ShapeObject | TextObject | ImageObject

export type BoardPageDoc = {
  id: string
  title?: string
  backgroundUrl?: string | null
  objects: BoardObject[]
  width?: number
  height?: number
}

export type BoardDoc = {
  v: number
  width: number
  height: number
  template: BoardTemplate
  objects: BoardObject[]
  title?: string
  backgroundUrl?: string
  broadcasting?: boolean
  /** Shared board only: the teacher switched collaborative drawing on. */
  collaborative?: boolean
  /** Shared board only: whether student drawing is frozen/locked */
  locked?: boolean
  /** Custom sentence starters for the sentence_frame template. */
  templatePrompts?: string[]
  /** Multi-page packet. Legacy consumers continue to use objects/backgroundUrl as the active page. */
  pages?: BoardPageDoc[]
  pushed_at?: string
  pushed_by?: string
  push_mode?: 'merge' | 'overwrite'
}

const COLOR_VALUES: string[] = [
  ...BOARD_COLORS.map((c) => c.value),
  ...STICKY_NOTE_COLORS.map((c) => c.value),
  '#fef9c3',
  '#fbbf24',
]
const TEMPLATE_IDS: string[] = BOARD_TEMPLATES.map((t) => t.id)
const SHAPES: ShapeKind[] = ['rectangle', 'circle', 'line', 'arrow']

export function createEmptyBoard(
  template: BoardTemplate = 'blank',
  templatePrompts?: string[],
  title?: string,
  backgroundUrl?: string,
): BoardDoc {
  let bg: string | undefined = undefined
  if (typeof backgroundUrl === 'string') {
    const trimmed = backgroundUrl.trim()
    if (
      trimmed.startsWith('data:image/') ||
      trimmed.startsWith('http://') ||
      trimmed.startsWith('https://') ||
      trimmed.startsWith('/') ||
      trimmed.startsWith('blob:')
    ) {
      bg = trimmed
    }
  }
  return {
    v: BOARD_VERSION,
    width: BOARD_WIDTH,
    height: BOARD_HEIGHT,
    template,
    ...(templatePrompts && templatePrompts.length > 0 ? { templatePrompts } : {}),
    ...(title && title.trim() ? { title: title.trim().slice(0, 120) } : {}),
    ...(bg ? { backgroundUrl: bg } : {}),
    objects: [],
  }
}

export function isBoardEmpty(doc: BoardDoc | null | undefined): boolean {
  return !doc || doc.objects.length === 0
}

const num = (v: unknown, min: number, max: number): number | null =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : null
const round = (n: number) => Math.round(n * 10) / 10
const clampX = (v: unknown) => num(v, -BOARD_WIDTH, BOARD_WIDTH * 2)
const clampY = (v: unknown) => num(v, -BOARD_HEIGHT, BOARD_HEIGHT * 2)

function cleanAuthor(o: Record<string, unknown>): ObjectAuthor {
  const out: ObjectAuthor = {}
  if (typeof o.by === 'string') {
    const by = o.by.trim()
    if (by && by.length <= MAX_AUTHOR_ID_LENGTH) out.by = by
  }
  if (typeof o.byName === 'string') {
    const byName = o.byName.trim().slice(0, MAX_AUTHOR_NAME_LENGTH)
    if (byName) out.byName = byName
  }
  if (o.locked === true) out.locked = true
  return out
}

export function cleanObject(raw: unknown, index: number): BoardObject | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const o = raw as Record<string, unknown>
  const id = typeof o.id === 'string' && o.id && o.id.length <= 64 ? o.id : `o${index}`
  const color = typeof o.color === 'string' && COLOR_VALUES.includes(o.color) ? o.color : COLOR_VALUES[0]
  const author = cleanAuthor(o)
  if (o.type === 'stroke') {
    if (!Array.isArray(o.points)) return null
    const pts: number[] = []
    for (let i = 0; i + 1 < o.points.length && pts.length < MAX_POINTS_PER_STROKE * 2; i += 2) {
      const x = clampX(o.points[i])
      const y = clampY(o.points[i + 1])
      if (x === null || y === null) return null
      pts.push(round(x), round(y))
    }
    if (pts.length < 2) return null
    return {
      id,
      type: 'stroke',
      tool: o.tool === 'highlighter' ? 'highlighter' : 'pen',
      color,
      width: num(o.width, 1, 64) ?? 4,
      points: pts,
      ...author,
    }
  }
  if (o.type === 'shape') {
    const x1 = clampX(o.x1)
    const y1 = clampY(o.y1)
    const x2 = clampX(o.x2)
    const y2 = clampY(o.y2)
    if (x1 === null || y1 === null || x2 === null || y2 === null) return null
    if (!SHAPES.includes(o.shape as ShapeKind)) return null
    return { id, type: 'shape', shape: o.shape as ShapeKind, color, width: num(o.width, 1, 64) ?? 4, x1: round(x1), y1: round(y1), x2: round(x2), y2: round(y2), ...author }
  }
  if (o.type === 'text') {
    const x = clampX(o.x)
    const y = clampY(o.y)
    if (x === null || y === null || typeof o.text !== 'string') return null
    const text = o.text.slice(0, MAX_TEXT_LENGTH)
    if (!text.trim()) return null
    const isSticky = o.variant === 'sticky'
    const width = num(o.width, isSticky ? 60 : 40, BOARD_WIDTH)
    const height = num(o.height, isSticky ? 60 : 20, BOARD_HEIGHT)
    const bold = o.bold === true ? true : undefined
    const align = o.align === 'left' || o.align === 'center' || o.align === 'right' ? (o.align as 'left' | 'center' | 'right') : undefined
    return {
      id,
      type: 'text',
      variant: isSticky ? 'sticky' : 'text',
      color,
      x: round(x),
      y: round(y),
      text,
      size: num(o.size, 10, 120) ?? 32,
      ...(width !== null ? { width: round(width) } : {}),
      ...(height !== null ? { height: round(height) } : {}),
      ...(bold ? { bold } : {}),
      ...(align ? { align } : {}),
      ...author,
    }
  }
  if (o.type === 'image') {
    const x = clampX(o.x)
    const y = clampY(o.y)
    const width = num(o.width, 10, BOARD_WIDTH * 2)
    const height = num(o.height, 10, BOARD_HEIGHT * 2)
    if (x === null || y === null || width === null || height === null) return null
    if (typeof o.url !== 'string' || !o.url.trim()) return null
    const url = o.url.trim()
    if (!url.startsWith('data:image/') && !url.startsWith('http://') && !url.startsWith('https://') && !url.startsWith('/') && !url.startsWith('blob:')) {
      return null
    }
    return { id, type: 'image', url, x: round(x), y: round(y), width: round(width), height: round(height), ...author }
  }
  return null
}

/** Defensive parse of anything that claims to be a board (JSON string or object). Never throws. */
export function deserializeBoard(input: unknown): BoardDoc {
  let value: unknown = input
  if (typeof input === 'string') {
    try {
      value = JSON.parse(input)
    } catch {
      return createEmptyBoard()
    }
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return createEmptyBoard()
  const d = value as Record<string, unknown>
  const template = typeof d.template === 'string' && TEMPLATE_IDS.includes(d.template) ? (d.template as BoardTemplate) : 'blank'
  const objects: BoardObject[] = []
  if (Array.isArray(d.objects)) {
    for (let i = 0; i < d.objects.length && objects.length < MAX_OBJECTS; i++) {
      const cleaned = cleanObject(d.objects[i], i)
      if (cleaned) objects.push(cleaned)
    }
  }
  const templatePrompts: string[] = []
  if (Array.isArray(d.templatePrompts)) {
    for (const p of d.templatePrompts) {
      if (typeof p === 'string' && p.trim()) {
        templatePrompts.push(p.trim().slice(0, 100))
      }
    }
  }
  const title = typeof d.title === 'string' && d.title.trim() ? d.title.trim().slice(0, 120) : undefined
  let backgroundUrl: string | undefined = undefined
  if (typeof d.backgroundUrl === 'string') {
    const bg = d.backgroundUrl.trim()
    if (
      bg.startsWith('data:image/') ||
      bg.startsWith('http://') ||
      bg.startsWith('https://') ||
      bg.startsWith('/') ||
      bg.startsWith('blob:')
    ) {
      backgroundUrl = bg
    }
  }
  const pages: BoardPageDoc[] = []
  if (Array.isArray(d.pages)) {
    for (let pageIndex = 0; pageIndex < d.pages.length && pages.length < 200; pageIndex += 1) {
      const rawPage = d.pages[pageIndex]
      if (!rawPage || typeof rawPage !== 'object' || Array.isArray(rawPage)) continue
      const page = rawPage as Record<string, unknown>
      const pageObjects: BoardObject[] = []
      if (Array.isArray(page.objects)) {
        for (let objectIndex = 0; objectIndex < page.objects.length && pageObjects.length < MAX_OBJECTS; objectIndex += 1) {
          const cleaned = cleanObject(page.objects[objectIndex], objectIndex)
          if (cleaned) pageObjects.push(cleaned)
        }
      }
      let pageBackgroundUrl: string | null | undefined
      if (page.backgroundUrl === null) pageBackgroundUrl = null
      else if (typeof page.backgroundUrl === 'string') {
        const bg = page.backgroundUrl.trim()
        if (bg.startsWith('data:image/') || bg.startsWith('http://') || bg.startsWith('https://') || bg.startsWith('/') || bg.startsWith('blob:')) {
          pageBackgroundUrl = bg
        }
      }
      const pageTitle = typeof page.title === 'string' && page.title.trim() ? page.title.trim().slice(0, 120) : undefined
      const pageWidth = num(page.width, 200, 5000)
      const pageHeight = num(page.height, 200, 5000)
      pages.push({
        id: typeof page.id === 'string' && page.id.trim() ? page.id.trim().slice(0, 80) : `page-${pageIndex + 1}`,
        ...(pageTitle ? { title: pageTitle } : {}),
        ...(pageBackgroundUrl !== undefined ? { backgroundUrl: pageBackgroundUrl } : {}),
        objects: pageObjects,
        ...(pageWidth !== null ? { width: Math.round(pageWidth) } : {}),
        ...(pageHeight !== null ? { height: Math.round(pageHeight) } : {}),
      })
    }
  }
  return {
    v: BOARD_VERSION,
    width: BOARD_WIDTH,
    height: BOARD_HEIGHT,
    template,
    objects,
    ...(title ? { title } : {}),
    ...(backgroundUrl ? { backgroundUrl } : {}),
    broadcasting: d.broadcasting === true ? true : undefined,
    ...(d.collaborative === true ? { collaborative: true } : {}),
    ...(d.locked === true ? { locked: true } : {}),
    ...(templatePrompts.length > 0 ? { templatePrompts } : {}),
    ...(pages.length > 0 ? { pages } : {}),
    ...(typeof d.pushed_at === 'string' && d.pushed_at ? { pushed_at: d.pushed_at } : {}),
    ...(typeof d.pushed_by === 'string' && d.pushed_by ? { pushed_by: d.pushed_by } : {}),
    ...(d.push_mode === 'overwrite' || d.push_mode === 'merge' ? { push_mode: d.push_mode } : {}),
  }
}

export function serializeBoard(doc: BoardDoc): string {
  return JSON.stringify(deserializeBoard(doc))
}

// ---- Undo / redo -----------------------------------------------------------------------------

export type History = { past: BoardObject[][]; present: BoardObject[]; future: BoardObject[][] }
export const MAX_HISTORY = 100

export const createHistory = (objects: BoardObject[] = []): History => ({ past: [], present: objects, future: [] })

/** Commit a new object list. Clears redo. */
export function commit(h: History, next: BoardObject[]): History {
  return { past: [...h.past, h.present].slice(-MAX_HISTORY), present: next, future: [] }
}
export function undo(h: History): History {
  if (!h.past.length) return h
  return { past: h.past.slice(0, -1), present: h.past[h.past.length - 1], future: [h.present, ...h.future] }
}
export function redo(h: History): History {
  if (!h.future.length) return h
  return { past: [...h.past, h.present], present: h.future[0], future: h.future.slice(1) }
}
export const canUndo = (h: History) => h.past.length > 0
export const canRedo = (h: History) => h.future.length > 0

// ---- Eraser (object eraser keeps the model vector) --------------------------------------------

function distToSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number) {
  const dx = x2 - x1
  const dy = y2 - y1
  const len2 = dx * dx + dy * dy
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len2))
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy))
}

export function objectHit(o: BoardObject, x: number, y: number, radius: number): boolean {
  if (o.type === 'stroke') {
    const reach = radius + o.width / 2
    if (o.points.length === 2) return Math.hypot(x - o.points[0], y - o.points[1]) <= reach
    for (let i = 0; i + 3 < o.points.length; i += 2) {
      if (distToSegment(x, y, o.points[i], o.points[i + 1], o.points[i + 2], o.points[i + 3]) <= reach) return true
    }
    return false
  }
  if (o.type === 'shape') {
    const reach = radius + o.width / 2
    if (o.shape === 'line' || o.shape === 'arrow') return distToSegment(x, y, o.x1, o.y1, o.x2, o.y2) <= reach
    if (o.shape === 'rectangle') {
      const l = Math.min(o.x1, o.x2)
      const r = Math.max(o.x1, o.x2)
      const t = Math.min(o.y1, o.y2)
      const b = Math.max(o.y1, o.y2)
      return (
        distToSegment(x, y, l, t, r, t) <= reach ||
        distToSegment(x, y, r, t, r, b) <= reach ||
        distToSegment(x, y, r, b, l, b) <= reach ||
        distToSegment(x, y, l, b, l, t) <= reach
      )
    }
    const cx = (o.x1 + o.x2) / 2
    const cy = (o.y1 + o.y2) / 2
    const rx = Math.abs(o.x2 - o.x1) / 2 || 1
    const ry = Math.abs(o.y2 - o.y1) / 2 || 1
    const norm = Math.hypot((x - cx) / rx, (y - cy) / ry)
    return Math.abs(norm - 1) * Math.min(rx, ry) <= reach
  }
  if (o.type === 'image') {
    return x >= o.x - radius && x <= o.x + o.width + radius && y >= o.y - radius && y <= o.y + o.height + radius
  }
  if (o.type === 'text') {
    if (o.variant === 'sticky') {
      const bounds = getObjectBounds(o)
      const w = bounds?.w ?? Math.max(160, o.width ?? 220)
      const h = bounds?.h ?? Math.max(120, o.height ?? 200)
      return x >= o.x - radius && x <= o.x + w + radius && y >= o.y - radius && y <= o.y + h + radius
    }
    const w = Math.max(40, o.text.length * o.size * 0.55)
    const h = o.size * 1.4 * (o.text.split('\n').length || 1)
    return x >= o.x - radius && x <= o.x + w + radius && y >= o.y - radius && y <= o.y + h + radius
  }
  return false
}

/** Remove every object touched by an eraser at (x, y). Returns the same array when nothing is hit. */
export function eraseAt(objects: BoardObject[], x: number, y: number, radius: number): BoardObject[] {
  const kept = objects.filter((o) => o.locked === true || !objectHit(o, x, y, radius))
  return kept.length === objects.length ? objects : kept
}

/** What Clear leaves behind: only locked objects survive. */
export function clearUnlocked(objects: BoardObject[]): BoardObject[] {
  return objects.filter((o) => o.locked === true)
}

// ---- Prompt templates (teacher-placed prompt objects that can be locked) -----------------------

export const THEME_STARTERS = [
  'Notice & Wonder',
  'What if...',
  'Why do you think...',
  'How might we...',
  'What do you notice about...',
]

export function applyThemeStarter(
  value: string,
  starter: string,
  starters: readonly string[] = THEME_STARTERS,
): string {
  const trimmed = value.trim()
  if (!trimmed) {
    return starter + ' '
  }

  // Check if value already starts with any starter (sorted by length descending)
  const sorted = [...starters].sort((a, b) => b.length - a.length)
  const matched = sorted.find((s) => trimmed.startsWith(s) || value.startsWith(s))

  if (matched) {
    const source = trimmed.startsWith(matched) ? trimmed : value
    const rest = source.slice(matched.length).replace(/^[\s:]+/, '')
    return rest ? `${starter} ${rest}` : `${starter} `
  }

  // Also check without trailing punctuation / dots (e.g., 'What if' for 'What if...')
  const matchedBase = sorted.find((s) => {
    const base = s.replace(/\.+$/, '').trim()
    return base.length > 0 && (trimmed.startsWith(base) || value.startsWith(base))
  })

  if (matchedBase) {
    const base = matchedBase.replace(/\.+$/, '').trim()
    const source = trimmed.startsWith(base) ? trimmed : value
    const rest = source.slice(base.length).replace(/^[\s:.]+/, '')
    return rest ? `${starter} ${rest}` : `${starter} `
  }

  // If value does not start with any starter: prepend s + ' ' + value.trim()
  return `${starter} ${trimmed}`
}

/** Stable prefix of the Weekly Theme Question starter sticky. Used to recognise prompt objects. */
export const THEME_PROMPT_PREFIX = '\u{1F4A1} Weekly Theme Question:\n'

export function themePromptText(question: string): string {
  return `${THEME_PROMPT_PREFIX}${question}\n\nBrainstorm & observe:`
}

/** Object-based prompt templates. Sentence-frame prompts are board background data, not objects. */
export function isPromptTemplateObject(o: BoardObject): boolean {
  return o.type === 'text' && o.variant === 'sticky' && o.text.startsWith(THEME_PROMPT_PREFIX)
}

export type PromptLockState = 'none' | 'unlocked' | 'mixed' | 'locked'

export function promptTemplateLockState(objects: BoardObject[]): PromptLockState {
  const prompts = objects.filter(isPromptTemplateObject)
  if (!prompts.length) return 'none'
  const locked = prompts.filter((o) => o.locked === true).length
  if (locked === 0) return 'unlocked'
  return locked === prompts.length ? 'locked' : 'mixed'
}

/** Lock or unlock every prompt template object. Other objects are returned untouched. */
export function setPromptTemplatesLocked(objects: BoardObject[], locked: boolean): BoardObject[] {
  let changed = false
  const next = objects.map((o) => {
    if (!isPromptTemplateObject(o) || (o.locked === true) === locked) return o
    changed = true
    if (locked) return { ...o, locked: true }
    const { locked: _drop, ...rest } = o
    void _drop
    return rest as BoardObject
  })
  return changed ? next : objects
}

// ---- Snapshot export -------------------------------------------------------------------------

export type SnapshotExport = {
  title: string
  filename: string
  png_data_url: string
  json: string
  object_count: number
  empty: boolean
}

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'board'

export function buildSnapshotExport(input: { title: string; doc: BoardDoc; pngDataUrl: string; stamp?: string }): SnapshotExport {
  const doc = deserializeBoard(input.doc)
  const stamp = (input.stamp || new Date().toISOString()).slice(0, 10)
  return {
    title: input.title.trim().slice(0, 120) || 'Whiteboard',
    filename: `${slug(input.title)}-${stamp}.png`,
    png_data_url: input.pngDataUrl,
    json: JSON.stringify(doc),
    object_count: doc.objects.length,
    empty: doc.objects.length === 0,
  }
}

export function isPngDataUrl(value: unknown): value is string {
  return typeof value === 'string' && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(value)
}

// ---- Session materials bridge ----------------------------------------------------------------

export type SavedBoardFile = { file_id: string; title: string }
export type SavedStudentFile = SavedBoardFile & { student_id: string }

export type SessionMaterialsPayload = {
  session_id: string
  class_id: string
  saved_at: string
  teacher: SavedBoardFile | null
  students: SavedStudentFile[]
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const isUuid = (v: unknown): v is string => typeof v === 'string' && UUID.test(v)

/** Body of POST /api/whiteboard/materials. Drops empty or malformed entries. */
export function buildSessionMaterialsPayload(input: {
  sessionId: string
  classId: string
  teacher?: SavedBoardFile | null
  students?: SavedStudentFile[]
  savedAt?: string
}): SessionMaterialsPayload {
  const keep = (f: SavedBoardFile | null | undefined) => (f && isUuid(f.file_id) ? { file_id: f.file_id, title: (f.title || 'Whiteboard').trim().slice(0, 200) } : null)
  const students: SavedStudentFile[] = []
  for (const s of input.students ?? []) {
    const f = keep(s)
    if (f && isUuid(s.student_id) && !students.some((x) => x.student_id === s.student_id)) students.push({ ...f, student_id: s.student_id })
  }
  return {
    session_id: input.sessionId,
    class_id: input.classId,
    saved_at: input.savedAt || new Date().toISOString(),
    teacher: keep(input.teacher),
    students,
  }
}

type SnapshotLike = {
  resources?: { title: string; url?: string; file_id?: string }[]
  whiteboard_work?: { saved_at: string; student_id: string; file_id: string; title: string }[]
  [key: string]: unknown
}

/**
 * Append whiteboard output to a session's activity snapshot. Backward compatible: the teacher board
 * becomes an ordinary resource (file_id), student drawings are kept teacher-side in
 * `whiteboard_work` (students receive only explicit snapshot fields, so peers never see them).
 * Idempotent per file_id; resources stay within the 30 item cap.
 */
export function mergeSessionMaterials(snapshot: SnapshotLike | null | undefined, payload: SessionMaterialsPayload): SnapshotLike {
  const base: SnapshotLike = { ...(snapshot ?? {}) }
  const resources = Array.isArray(base.resources) ? [...base.resources] : []
  if (payload.teacher && !resources.some((r) => r.file_id === payload.teacher!.file_id)) {
    if (resources.length >= MAX_RESOURCES) throw new Error('This session already has 30 materials. Remove one before saving the board.')
    resources.push({ title: payload.teacher.title, file_id: payload.teacher.file_id })
  }
  const work = Array.isArray(base.whiteboard_work) ? [...base.whiteboard_work] : []
  for (const s of payload.students) {
    if (!work.some((w) => w.file_id === s.file_id)) work.push({ saved_at: payload.saved_at, student_id: s.student_id, file_id: s.file_id, title: s.title })
  }
  base.resources = resources
  base.whiteboard_work = work.slice(-200)
  return base
}

// ---- Gradebook evidence ----------------------------------------------------------------------

export type EvidenceRequest = {
  classId: string
  studentId: string
  skillId: string
  level: number
  note: string
  evidence: { file_id: string; title: string }[]
}

/** Body of POST /api/gradebook/scores that links a saved drawing as evidence. */
export function buildEvidencePayload(input: {
  classId: string
  studentId: string
  skillId: string
  level: number
  fileId: string
  title: string
  note?: string
}): EvidenceRequest {
  if (!isUuid(input.fileId)) throw new Error('Save the drawing first.')
  const level = Number.isInteger(input.level) ? Math.min(4, Math.max(0, input.level)) : 0
  return {
    classId: input.classId,
    studentId: input.studentId,
    skillId: input.skillId,
    level,
    note: (input.note ?? '').slice(0, 2000),
    evidence: [{ file_id: input.fileId, title: (input.title || 'Whiteboard drawing').trim().slice(0, 120) }],
  }
}

// ---- Live board plumbing ---------------------------------------------------------------------

export const LIVE_POLL_MS = 3000
export const DRAWING_WINDOW_MS = 8000

export type StudentStatus = 'active' | 'drawing' | 'ready'
export const STATUS_LABEL: Record<StudentStatus, string> = {
  active: 'Active',
  drawing: 'Drawing',
  ready: 'Ready for review',
}

export function deriveStudentStatus(input: { updatedAt?: string | null; ready?: boolean; now?: number }): StudentStatus {
  if (input.ready) return 'ready'
  const t = input.updatedAt ? Date.parse(input.updatedAt) : NaN
  const now = input.now ?? Date.now()
  return Number.isFinite(t) && now - t <= DRAWING_WINDOW_MS ? 'drawing' : 'active'
}

/** Stable unique key for one board row: scope (session, else class) + student + kind. */
export function boardKey(input: { sessionId?: string | null; classId: string; studentId?: string | null; kind: BoardKind }): string {
  const scope = input.sessionId ? `s:${input.sessionId}` : `c:${input.classId}`
  if (input.kind === 'shared') return `${scope}|shared|shared`
  return `${scope}|${input.kind === 'teacher' ? 'teacher' : input.studentId || 'unknown'}|${input.kind}`
}

export function studentInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return '?'
  return ((parts[0][0] || '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase()
}

export function sessionHeading(session: { title?: string | null } | null | undefined, className: string | null | undefined): string {
  if (!session) return 'Whiteboard'
  return `Session: ${session.title?.trim() || 'Untitled session'} - ${className?.trim() || 'Class'}`
}

export function whiteboardHref(sessionId: string, classId: string): string {
  return `/whiteboard?session=${encodeURIComponent(sessionId)}&class=${encodeURIComponent(classId)}`
}

/** Shared class string for the navy primary button look (Doodlepad brand: navy fill, white text). */
export const BOARD_BUTTON_NAVY = 'border-2 border-[var(--navy)] bg-[var(--navy)] text-white hover:bg-[var(--navy-hover)] transition-colors'

/** Distinct border/badge colors for participant presence pills, cycled by student index. */
export const PARTICIPANT_COLORS = ['#2563eb', '#059669', '#d97706', '#dc2626', '#7c3aed', '#0891b2'] as const

// ---- Parent access (pure, server-verified on every request) -----------------------------------

/**
 * The children a parent may draw as in a class (and optional session): linked to their family, admitted,
 * enrolled in the class and, when a session is chosen, in that session. Order follows `linkedChildIds`.
 */
export function parentAllowedChildIds(
  linkedChildIds: readonly string[],
  classStudentIds: readonly string[] | null | undefined,
  sessionStudentIds?: readonly string[] | null,
): string[] {
  const inClass = new Set(classStudentIds ?? [])
  const inSession = sessionStudentIds ? new Set(sessionStudentIds) : null
  return [...new Set(linkedChildIds)].filter((id) => inClass.has(id) && (!inSession || inSession.has(id)))
}

export type ParentWriteDecision = { ok: true; studentId: string } | { ok: false; status: number; error: string }

/** Parents can only write the 'student' board of a child they are currently allowed to act as. */
export function authorizeParentWrite(kind: unknown, studentId: unknown, allowedChildIds: readonly string[]): ParentWriteDecision {
  if (kind !== 'student') return { ok: false, status: 403, error: 'You can only change your child\u2019s board.' }
  if (typeof studentId !== 'string' || !isUuid(studentId)) return { ok: false, status: 400, error: 'Choose who is drawing.' }
  if (!allowedChildIds.includes(studentId)) return { ok: false, status: 403, error: 'That child is not in this class.' }
  return { ok: true, studentId }
}

/** Whether a board row is visible to a parent: the teacher board, or any board of an allowed child. */
export function parentCanSeeBoard(row: { kind: string; student_id: string | null }, allowedChildIds: readonly string[]): boolean {
  if (row.kind === 'teacher') return true
  return row.student_id !== null && allowedChildIds.includes(row.student_id)
}

// ---- Interactive Object Resizing Logic --------------------------------------------------------

export type ResizeCorner = 'tl' | 'tr' | 'bl' | 'br' | 'ml' | 'mr' | 'mt' | 'mb'

export type ObjectBounds = { x: number; y: number; w: number; h: number }

export function getObjectBounds(o: BoardObject): ObjectBounds | null {
  if (o.type === 'text') {
    if (o.variant === 'sticky') {
      const minW = Math.max(160, Math.round(o.size * 4.8))
      const minH = Math.max(120, Math.round(o.size * 3.6))
      const lines = o.text.split('\n')
      const contentW = Math.max(...lines.map((l) => l.length * o.size * 0.6), 60) + Math.max(36, Math.round(o.size * 1.1))
      const contentH = lines.length * o.size * 1.35 + Math.max(32, Math.round(o.size * 1.0))
      const w = o.width ?? Math.max(minW, contentW)
      const h = o.height ?? Math.max(minH, contentH)
      return { x: o.x, y: o.y, w, h }
    }
    const lines = o.text.split('\n')
    const naturalW = Math.max(...lines.map((l) => l.length * o.size * 0.6), 40) + 16
    const naturalH = Math.max(1, lines.length) * o.size * 1.3 + 6
    const w = o.width ?? naturalW
    const h = o.height ?? naturalH
    return { x: o.x, y: o.y, w, h }
  }
  if (o.type === 'image') return { x: o.x, y: o.y, w: o.width, h: o.height }
  if (o.type === 'shape') {
    const minX = Math.min(o.x1, o.x2)
    const maxX = Math.max(o.x1, o.x2)
    const minY = Math.min(o.y1, o.y2)
    const maxY = Math.max(o.y1, o.y2)
    return { x: minX - 8, y: minY - 8, w: maxX - minX + 16, h: maxY - minY + 16 }
  }
  return null
}

export function resizeBoardObject(
  o: BoardObject,
  corner: ResizeCorner,
  dx: number,
  dy: number,
  initialBounds?: ObjectBounds,
): BoardObject {
  const bounds = initialBounds ?? getObjectBounds(o)
  if (!bounds) return o

  if (o.type === 'image') {
    const origW = o.width
    const origH = o.height
    let proposedW = origW
    let proposedH = origH
    if (corner === 'br') {
      proposedW = origW + dx
      proposedH = origH + dy
    } else if (corner === 'tr') {
      proposedW = origW + dx
      proposedH = origH - dy
    } else if (corner === 'bl') {
      proposedW = origW - dx
      proposedH = origH + dy
    } else if (corner === 'tl') {
      proposedW = origW - dx
      proposedH = origH - dy
    }

    const scaleX = proposedW / origW
    const scaleY = proposedH / origH
    let scaleFactor: number
    if (Math.abs(dx) > 0 && Math.abs(dy) === 0) {
      scaleFactor = scaleX
    } else if (Math.abs(dy) > 0 && Math.abs(dx) === 0) {
      scaleFactor = scaleY
    } else if (scaleX < 1 && scaleY < 1) {
      scaleFactor = Math.min(scaleX, scaleY)
    } else {
      scaleFactor = Math.max(scaleX, scaleY)
    }

    const minScale = Math.max(30 / origW, 30 / origH)
    const maxScale = Math.min((BOARD_WIDTH * 2) / origW, (BOARD_HEIGHT * 2) / origH)
    scaleFactor = Math.max(minScale, Math.min(maxScale, scaleFactor))

    const newW = Math.round(origW * scaleFactor)
    const newH = Math.round(origH * scaleFactor)

    let newX = o.x
    let newY = o.y
    if (corner === 'br') {
      newX = o.x
      newY = o.y
    } else if (corner === 'tr') {
      newX = o.x
      newY = o.y + origH - newH
    } else if (corner === 'bl') {
      newX = o.x + origW - newW
      newY = o.y
    } else if (corner === 'tl') {
      newX = o.x + origW - newW
      newY = o.y + origH - newH
    }

    return {
      ...o,
      x: round(clampX(newX) ?? newX),
      y: round(clampY(newY) ?? newY),
      width: newW,
      height: newH,
    }
  }

  if (o.type === 'shape') {
    const minX = Math.min(o.x1, o.x2)
    const maxX = Math.max(o.x1, o.x2)
    const minY = Math.min(o.y1, o.y2)
    const maxY = Math.max(o.y1, o.y2)

    let newMinX = minX
    let newMaxX = maxX
    let newMinY = minY
    let newMaxY = maxY

    if (corner === 'br') {
      newMaxX = Math.max(minX + 20, maxX + dx)
      newMaxY = Math.max(minY + 20, maxY + dy)
    } else if (corner === 'tr') {
      newMaxX = Math.max(minX + 20, maxX + dx)
      newMinY = Math.min(maxY - 20, minY + dy)
    } else if (corner === 'bl') {
      newMinX = Math.min(maxX - 20, minX + dx)
      newMaxY = Math.max(minY + 20, maxY + dy)
    } else if (corner === 'tl') {
      newMinX = Math.min(maxX - 20, minX + dx)
      newMinY = Math.min(maxY - 20, minY + dy)
    }

    const isX1Left = o.x1 <= o.x2
    const isY1Top = o.y1 <= o.y2

    const finalX1 = isX1Left ? newMinX : newMaxX
    const finalX2 = isX1Left ? newMaxX : newMinX
    const finalY1 = isY1Top ? newMinY : newMaxY
    const finalY2 = isY1Top ? newMaxY : newMinY

    return {
      ...o,
      x1: round(clampX(finalX1) ?? finalX1),
      y1: round(clampY(finalY1) ?? finalY1),
      x2: round(clampX(finalX2) ?? finalX2),
      y2: round(clampY(finalY2) ?? finalY2),
    }
  }

  if (o.type === 'text') {
    const origW = bounds.w
    const origH = bounds.h
    let proposedW = origW
    let proposedH = origH
    if (corner === 'br') {
      proposedW = origW + dx
      proposedH = origH + dy
    } else if (corner === 'tr') {
      proposedW = origW + dx
      proposedH = origH - dy
    } else if (corner === 'bl') {
      proposedW = origW - dx
      proposedH = origH + dy
    } else if (corner === 'tl') {
      proposedW = origW - dx
      proposedH = origH - dy
    } else if (corner === 'mr') {
      proposedW = origW + dx
    } else if (corner === 'ml') {
      proposedW = origW - dx
    } else if (corner === 'mb') {
      proposedH = origH + dy
    } else if (corner === 'mt') {
      proposedH = origH - dy
    }

    if (o.variant === 'sticky') {
      const minW = 100
      const minH = 80
      const maxW = BOARD_WIDTH
      const maxH = BOARD_HEIGHT
      const newW = Math.max(minW, Math.min(maxW, Math.round(proposedW)))
      const newH = Math.max(minH, Math.min(maxH, Math.round(proposedH)))

      let newX = o.x
      let newY = o.y
      if (corner === 'tl' || corner === 'ml' || corner === 'bl') newX = o.x + origW - newW
      if (corner === 'tl' || corner === 'tr' || corner === 'mt') newY = o.y + origH - newH

      return {
        ...o,
        x: round(clampX(newX) ?? newX),
        y: round(clampY(newY) ?? newY),
        width: newW,
        height: newH,
      }
    }

    const minW = 40
    const minH = 20
    const newW = Math.max(minW, Math.round(proposedW))
    const newH = Math.max(minH, Math.round(proposedH))

    let newX = o.x
    let newY = o.y
    if (corner === 'tl' || corner === 'ml' || corner === 'bl') newX = o.x + origW - newW
    if (corner === 'tl' || corner === 'tr' || corner === 'mt') newY = o.y + origH - newH

    return {
      ...o,
      x: round(clampX(newX) ?? newX),
      y: round(clampY(newY) ?? newY),
      width: newW,
      height: newH,
    }
  }

  return o
}

/**
 * Determines if a student has active draft work on an interactive whiteboard/slate.
 * An active draft exists when the student has not yet submitted (status === 'not_submitted'
 * or 'draft') but has drawn one or more strokes/objects on the board document.
 */
export function hasActiveDraftSlate(submission: unknown): boolean {
  if (!submission || typeof submission !== 'object' || Array.isArray(submission)) return false
  const sub = submission as Record<string, unknown>
  const status = (sub.status as string) || 'not_submitted'
  if (status !== 'not_submitted' && status !== 'draft') return false

  const quizAnswers = sub.quiz_answers
  if (!quizAnswers || typeof quizAnswers !== 'object' || Array.isArray(quizAnswers)) return false

  const boardDoc = (quizAnswers as Record<string, unknown>)._board_doc
  if (!boardDoc || typeof boardDoc !== 'object' || Array.isArray(boardDoc)) return false

  const objects = (boardDoc as Record<string, unknown>).objects
  return Array.isArray(objects) && objects.length > 0
}

