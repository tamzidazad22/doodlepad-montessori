'use client'

import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, Copy, FileText, Film, Plus, ScrollText, Trash2, X } from 'lucide-react'
import type { BoardObject } from '@/lib/whiteboard'

export type WhiteboardPage = {
  id: string
  title?: string
  backgroundUrl?: string | null
  objects: BoardObject[]
  width?: number
  height?: number
}

export type PageDimensionPreset = '16:9' | 'letter-portrait' | 'letter-landscape' | 'custom'
export type DeckViewMode = 'single' | 'vertical_scroll'
export type PagePlacement = 'append' | 'after_current'
export type PushPageSelection = 'all' | 'current'

export const PAGE_PRESETS: Record<Exclude<PageDimensionPreset, 'custom'>, { name: string; width: number; height: number; description: string }> = {
  '16:9': { name: '16:9 Slides', width: 1600, height: 900, description: 'Presentation & smartboard slides' },
  'letter-portrait': { name: 'US Letter Portrait', width: 850, height: 1100, description: 'Worksheets & reading packets' },
  'letter-landscape': { name: 'US Letter Landscape', width: 1100, height: 850, description: 'Charts & two-column activities' },
}

const makeId = () => `page-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`

export function clampPageIndex(index: number, pageCount: number): number {
  return Math.max(0, Math.min(Math.max(0, pageCount - 1), index))
}

export function navigatePage(index: number, direction: 'prev' | 'next', pageCount: number): number {
  return clampPageIndex(index + (direction === 'next' ? 1 : -1), pageCount)
}

export function insertDeckPages(
  pages: WhiteboardPage[],
  additions: WhiteboardPage[],
  placement: PagePlacement,
  currentIndex: number,
): { pages: WhiteboardPage[]; activeIndex: number } {
  if (additions.length === 0) return { pages, activeIndex: clampPageIndex(currentIndex, pages.length) }
  const insertionIndex = placement === 'append' ? pages.length : clampPageIndex(currentIndex, pages.length) + 1
  return {
    pages: [...pages.slice(0, insertionIndex), ...additions, ...pages.slice(insertionIndex)],
    activeIndex: insertionIndex,
  }
}

export function duplicateDeckPage(
  pages: WhiteboardPage[],
  index: number,
  idFactory: () => string = makeId,
): { pages: WhiteboardPage[]; activeIndex: number } {
  const sourceIndex = clampPageIndex(index, pages.length)
  const source = pages[sourceIndex]
  if (!source) return { pages, activeIndex: 0 }
  const copy: WhiteboardPage = {
    ...source,
    id: idFactory(),
    title: source.title ? `${source.title} copy` : `Page ${sourceIndex + 1} copy`,
    objects: source.objects.map((object) => ({ ...object })),
  }
  return insertDeckPages(pages, [copy], 'after_current', sourceIndex)
}

export function deleteDeckPage(
  pages: WhiteboardPage[],
  index: number,
  activeIndex: number,
): { pages: WhiteboardPage[]; activeIndex: number } {
  if (pages.length <= 1) return { pages, activeIndex: 0 }
  const target = clampPageIndex(index, pages.length)
  const next = pages.filter((_, pageIndex) => pageIndex !== target)
  let nextActive = activeIndex
  if (target < activeIndex) nextActive -= 1
  if (target === activeIndex) nextActive = Math.min(target, next.length - 1)
  return { pages: next, activeIndex: clampPageIndex(nextActive, next.length) }
}

export function moveDeckPage(
  pages: WhiteboardPage[],
  index: number,
  direction: 'left' | 'right',
  activeIndex: number,
): { pages: WhiteboardPage[]; activeIndex: number } {
  const from = clampPageIndex(index, pages.length)
  const to = clampPageIndex(from + (direction === 'right' ? 1 : -1), pages.length)
  if (from === to) return { pages, activeIndex }
  const next = [...pages]
  const [page] = next.splice(from, 1)
  next.splice(to, 0, page)
  let nextActive = activeIndex
  if (activeIndex === from) nextActive = to
  else if (activeIndex === to) nextActive = from
  return { pages: next, activeIndex: nextActive }
}

export function serializeWhiteboardDeck(pages: WhiteboardPage[]): string {
  return JSON.stringify({ pages })
}

export function deserializeWhiteboardDeck(input: unknown): WhiteboardPage[] {
  let value = input
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value)
    } catch {
      return []
    }
  }
  const rawPages = value && typeof value === 'object' && !Array.isArray(value)
    ? (value as { pages?: unknown }).pages
    : undefined
  if (!Array.isArray(rawPages)) return []
  return rawPages.flatMap((raw, index) => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return []
    const page = raw as Record<string, unknown>
    return [{
      id: typeof page.id === 'string' && page.id ? page.id : `page-${index + 1}`,
      ...(typeof page.title === 'string' && page.title.trim() ? { title: page.title.trim().slice(0, 120) } : {}),
      ...(typeof page.backgroundUrl === 'string' || page.backgroundUrl === null ? { backgroundUrl: page.backgroundUrl } : {}),
      objects: Array.isArray(page.objects) ? page.objects as BoardObject[] : [],
      ...(typeof page.width === 'number' && page.width > 0 ? { width: Math.round(page.width) } : {}),
      ...(typeof page.height === 'number' && page.height > 0 ? { height: Math.round(page.height) } : {}),
    }]
  })
}

export function buildSelectivePushPayload(
  pages: WhiteboardPage[],
  activeIndex: number,
  selection: PushPageSelection,
): { pages: WhiteboardPage[]; objects: BoardObject[]; backgroundUrl: string | null } {
  const current = pages[clampPageIndex(activeIndex, pages.length)] ?? { id: 'page-1', objects: [] }
  const selectedPages = selection === 'all' ? pages : [current]
  return {
    pages: selectedPages,
    objects: current.objects,
    backgroundUrl: current.backgroundUrl ?? null,
  }
}

export async function rasterizePdfPages(file: File, onProgress?: (current: number, total: number) => void): Promise<string[]> {
  const pdfjs = await import('pdfjs-dist')
    pdfjs.GlobalWorkerOptions.workerSrc = typeof window !== 'undefined'
      ? new URL('pdfjs-dist/build/pdf.worker.min.mjs', window.location.href).toString()
      : 'pdfjs-dist/build/pdf.worker.min.mjs'
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise
  const images: string[] = []
  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
    const page = await pdf.getPage(pageNumber)
    const natural = page.getViewport({ scale: 1 })
    const viewport = page.getViewport({ scale: 1600 / natural.width })
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(viewport.width)
    canvas.height = Math.round(viewport.height)
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Your browser could not prepare the PDF page.')
    await page.render({ canvas, canvasContext: context, viewport }).promise
    images.push(canvas.toDataURL('image/jpeg', 0.85))
    onProgress?.(pageNumber, pdf.numPages)
  }
  return images
}

type NavigationProps = {
  pages: WhiteboardPage[]
  activePageIndex: number
  viewMode: DeckViewMode
  filmstripOpen: boolean
  onViewModeChange: (mode: DeckViewMode) => void
  onPageChange: (index: number) => void
  onToggleFilmstrip: () => void
  onAddPage: () => void
}

export function WhiteboardPageNavigation({
  pages,
  activePageIndex,
  viewMode,
  filmstripOpen,
  onViewModeChange,
  onPageChange,
  onToggleFilmstrip,
  onAddPage,
}: NavigationProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--line)] bg-white p-2 shadow-2xs" aria-label="Whiteboard page controls">
      <div className="inline-flex rounded-lg border border-[var(--line)] bg-[var(--bg-soft)] p-0.5" role="group" aria-label="Page view mode">
        <button type="button" onClick={() => onViewModeChange('single')} aria-pressed={viewMode === 'single'} className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold ${viewMode === 'single' ? 'bg-white text-[var(--navy)] shadow-sm' : 'text-slate-500'}`}>
          <FileText className="h-3.5 w-3.5" /> <span>Single Page</span>
        </button>
        <button type="button" onClick={() => onViewModeChange('vertical_scroll')} aria-pressed={viewMode === 'vertical_scroll'} className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold ${viewMode === 'vertical_scroll' ? 'bg-white text-[var(--navy)] shadow-sm' : 'text-slate-500'}`}>
          <ScrollText className="h-3.5 w-3.5" /> <span>Vertical Scroll</span>
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {viewMode === 'single' && (
          <>
            <button type="button" disabled={activePageIndex === 0} onClick={() => onPageChange(navigatePage(activePageIndex, 'prev', pages.length))} className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--line)] px-2 text-xs font-semibold text-slate-700 disabled:opacity-40">
              <ChevronLeft className="h-3.5 w-3.5" /> Prev
            </button>
            <label className="sr-only" htmlFor="whiteboard-page-jump">Jump to page</label>
            <select id="whiteboard-page-jump" value={activePageIndex} onChange={(event) => onPageChange(Number(event.target.value))} className="h-8 rounded-full border border-[var(--line)] bg-[var(--bg-soft)] px-3 text-xs font-semibold text-[var(--navy)]">
              {pages.map((page, index) => <option key={page.id} value={index}>Page {index + 1} of {pages.length}</option>)}
            </select>
            <button type="button" disabled={activePageIndex === pages.length - 1} onClick={() => onPageChange(navigatePage(activePageIndex, 'next', pages.length))} className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--line)] px-2 text-xs font-semibold text-slate-700 disabled:opacity-40">
              Next <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </>
        )}
        <button type="button" onClick={onToggleFilmstrip} aria-pressed={filmstripOpen} className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold ${filmstripOpen ? 'border-[var(--emerald)] bg-[var(--emerald-tint)] text-[var(--emerald-dark)]' : 'border-[var(--line)] text-slate-700'}`}>
          <Film className="h-3.5 w-3.5" /> Filmstrip
        </button>
        <button type="button" onClick={onAddPage} className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--navy)] px-3 text-xs font-bold text-white hover:bg-[var(--navy-hover)]">
          <Plus className="h-3.5 w-3.5" /> Add Page
        </button>
      </div>
    </div>
  )
}

type FilmstripProps = {
  pages: WhiteboardPage[]
  activePageIndex: number
  open: boolean
  onPageChange: (index: number) => void
  onMove: (index: number, direction: 'left' | 'right') => void
  onDuplicate: (index: number) => void
  onDelete: (index: number) => void
  onAddPage: () => void
}

export function WhiteboardFilmstrip({ pages, activePageIndex, open, onPageChange, onMove, onDuplicate, onDelete, onAddPage }: FilmstripProps) {
  if (!open) return null
  return (
    <section className="rounded-xl border border-[var(--line)] bg-[var(--bg-soft)] p-3" aria-label="Whiteboard filmstrip">
      <div className="flex gap-3 overflow-x-auto pb-1">
        {pages.map((page, index) => (
          <article key={page.id} className={`w-48 shrink-0 rounded-xl border bg-white p-2 ${index === activePageIndex ? 'border-[var(--emerald)] ring-2 ring-[var(--emerald-tint)]' : 'border-[var(--line)]'}`}>
            <button type="button" className="block w-full text-left" onClick={() => onPageChange(index)} aria-current={index === activePageIndex ? 'page' : undefined}>
              <div className="flex aspect-video items-center justify-center overflow-hidden rounded-lg border border-[var(--line)] bg-white" style={page.backgroundUrl ? { backgroundImage: `url(${page.backgroundUrl})`, backgroundPosition: 'center', backgroundSize: 'contain', backgroundRepeat: 'no-repeat' } : undefined}>
                {!page.backgroundUrl && <span className="text-xs font-semibold text-slate-400">{page.objects.length} object{page.objects.length === 1 ? '' : 's'}</span>}
              </div>
              <p className="mt-2 truncate text-xs font-bold text-[var(--navy)]">{page.title || `Page ${index + 1}`}</p>
              <p className="text-[10px] text-slate-500">{page.width ?? 1600} × {page.height ?? 900}</p>
            </button>
            <div className="mt-2 flex items-center justify-between gap-1">
              <button type="button" disabled={index === 0} onClick={() => onMove(index, 'left')} aria-label={`Move page ${index + 1} left`} className="rounded-md p-1 text-slate-500 hover:bg-[var(--bg-soft)] disabled:opacity-30"><ArrowLeft className="h-3.5 w-3.5" /></button>
              <button type="button" disabled={index === pages.length - 1} onClick={() => onMove(index, 'right')} aria-label={`Move page ${index + 1} right`} className="rounded-md p-1 text-slate-500 hover:bg-[var(--bg-soft)] disabled:opacity-30"><ArrowRight className="h-3.5 w-3.5" /></button>
              <button type="button" onClick={() => onDuplicate(index)} aria-label={`Duplicate page ${index + 1}`} className="rounded-md p-1 text-slate-500 hover:bg-[var(--bg-soft)]"><Copy className="h-3.5 w-3.5" /></button>
              <button type="button" disabled={pages.length === 1} onClick={() => onDelete(index)} aria-label={`Delete page ${index + 1}`} className="rounded-md p-1 text-red-500 hover:bg-red-50 disabled:opacity-30"><Trash2 className="h-3.5 w-3.5" /></button>
            </div>
          </article>
        ))}
        <button type="button" onClick={onAddPage} className="flex min-h-32 w-36 shrink-0 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-white text-xs font-bold text-slate-600 hover:border-[var(--emerald)] hover:text-[var(--emerald-dark)]">
          <Plus className="h-5 w-5" /> Blank Page
        </button>
      </div>
    </section>
  )
}

type AddPageModalProps = {
  open: boolean
  initialTab: 'blank' | 'upload'
  onClose: () => void
  onAddPages: (pages: WhiteboardPage[], placement: PagePlacement) => void
}

async function rasterizeImage(file: File): Promise<{ url: string; width: number; height: number }> {
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve()
      image.onerror = () => reject(new Error(`Could not read ${file.name}.`))
      image.src = url
    })
    const scale = Math.min(1, 1600 / image.naturalWidth)
    const width = Math.max(1, Math.round(image.naturalWidth * scale))
    const height = Math.max(1, Math.round(image.naturalHeight * scale))
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Your browser could not prepare the image.')
    context.drawImage(image, 0, 0, width, height)
    return { url: canvas.toDataURL('image/jpeg', 0.85), width, height }
  } finally {
    URL.revokeObjectURL(url)
  }
}

export function WhiteboardAddPageModal({ open, initialTab, onClose, onAddPages }: AddPageModalProps) {
  const [tab, setTab] = useState<'blank' | 'upload'>(initialTab)
  const [preset, setPreset] = useState<PageDimensionPreset>('16:9')
  const [title, setTitle] = useState('')
  const [customWidth, setCustomWidth] = useState(1600)
  const [customHeight, setCustomHeight] = useState(900)
  const [placement, setPlacement] = useState<PagePlacement>('append')
  const [files, setFiles] = useState<File[]>([])
  const [progress, setProgress] = useState<{ current: number; total: number } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (open) {
      setTab(initialTab)
      setError(null)
      setProgress(null)
    }
  }, [open, initialTab])

  const dimensions = useMemo(() => preset === 'custom'
    ? { width: Math.max(200, customWidth), height: Math.max(200, customHeight) }
    : PAGE_PRESETS[preset], [preset, customWidth, customHeight])

  if (!open) return null

  const addBlank = () => {
    onAddPages([{ id: makeId(), title: title.trim() || undefined, objects: [], width: dimensions.width, height: dimensions.height }], placement)
    setTitle('')
    onClose()
  }

  const uploadFiles = async () => {
    if (files.length === 0) return
    setBusy(true)
    setError(null)
    try {
      const pages: WhiteboardPage[] = []
      for (const file of files) {
        if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
          const images = await rasterizePdfPages(file, (current, total) => setProgress({ current, total }))
          pages.push(...images.map((backgroundUrl, index) => ({ id: makeId(), title: `${file.name.replace(/\.pdf$/i, '')} – ${index + 1}`, backgroundUrl, objects: [], width: 1600, height: undefined })))
        } else {
          const image = await rasterizeImage(file)
          pages.push({ id: makeId(), title: file.name.replace(/\.[^.]+$/, ''), backgroundUrl: image.url, objects: [], width: image.width, height: image.height })
        }
      }
      onAddPages(pages, placement)
      setFiles([])
      onClose()
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : 'The document could not be processed. Try again.')
    } finally {
      setBusy(false)
      setProgress(null)
    }
  }

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-900/45 p-4" role="dialog" aria-modal="true" aria-label="Add whiteboard pages" onClick={onClose}>
      <div className="w-full max-w-2xl space-y-4 rounded-2xl border border-[var(--line)] bg-white p-5 shadow-xl" onClick={(event) => event.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div><h2 className="text-lg font-bold text-[var(--navy)]">Add pages</h2><p className="text-sm text-slate-500">Create a blank canvas or turn a document into whiteboard pages.</p></div>
          <button type="button" onClick={onClose} aria-label="Close add page dialog" className="rounded-lg p-1.5 text-slate-500 hover:bg-[var(--bg-soft)]"><X className="h-4 w-4" /></button>
        </div>
        <div className="inline-flex rounded-lg border border-[var(--line)] bg-[var(--bg-soft)] p-0.5" role="tablist">
          <button type="button" role="tab" aria-selected={tab === 'blank'} onClick={() => setTab('blank')} className={`rounded-md px-3 py-1.5 text-xs font-semibold ${tab === 'blank' ? 'bg-white text-[var(--navy)] shadow-sm' : 'text-slate-500'}`}>Blank Page</button>
          <button type="button" role="tab" aria-selected={tab === 'upload'} onClick={() => setTab('upload')} className={`rounded-md px-3 py-1.5 text-xs font-semibold ${tab === 'upload' ? 'bg-white text-[var(--navy)] shadow-sm' : 'text-slate-500'}`}>Upload Document / PDF</button>
        </div>
        {tab === 'blank' ? (
          <div className="space-y-4">
            <div className="grid gap-2 sm:grid-cols-2">
              {(Object.entries(PAGE_PRESETS) as [Exclude<PageDimensionPreset, 'custom'>, (typeof PAGE_PRESETS)[Exclude<PageDimensionPreset, 'custom'>]][]).map(([id, option]) => (
                <button key={id} type="button" onClick={() => setPreset(id)} className={`rounded-xl border p-3 text-left ${preset === id ? 'border-[var(--emerald)] bg-[var(--emerald-tint)]' : 'border-[var(--line)]'}`}>
                  <span className="block text-sm font-bold text-[var(--navy)]">{option.name}</span><span className="block text-xs text-slate-500">{option.width} × {option.height} · {option.description}</span>
                </button>
              ))}
              <button type="button" onClick={() => setPreset('custom')} className={`rounded-xl border p-3 text-left ${preset === 'custom' ? 'border-[var(--emerald)] bg-[var(--emerald-tint)]' : 'border-[var(--line)]'}`}><span className="block text-sm font-bold text-[var(--navy)]">Custom</span><span className="block text-xs text-slate-500">Choose width and height</span></button>
            </div>
            {preset === 'custom' && <div className="flex gap-3"><label className="text-xs font-semibold text-slate-600">Width<input type="number" min={200} max={5000} value={customWidth} onChange={(event) => setCustomWidth(Number(event.target.value))} className="mt-1 block h-9 w-full rounded-lg border border-[var(--line)] px-2" /></label><label className="text-xs font-semibold text-slate-600">Height<input type="number" min={200} max={5000} value={customHeight} onChange={(event) => setCustomHeight(Number(event.target.value))} className="mt-1 block h-9 w-full rounded-lg border border-[var(--line)] px-2" /></label></div>}
            <label className="block text-xs font-semibold text-slate-600">Page title (optional)<input value={title} maxLength={120} onChange={(event) => setTitle(event.target.value)} className="mt-1 block h-9 w-full rounded-lg border border-[var(--line)] px-3 text-sm" /></label>
          </div>
        ) : (
          <div className="space-y-3"><label className="block rounded-xl border border-dashed border-slate-300 bg-[var(--bg-soft)] p-6 text-center text-sm font-semibold text-slate-700">Choose PDF or image files<input type="file" multiple accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp" onChange={(event) => setFiles(Array.from(event.target.files ?? []))} className="mt-3 block w-full text-xs font-normal" /></label>{files.length > 0 && <p className="text-xs text-slate-500">{files.map((file) => file.name).join(', ')}</p>}{progress && <p role="status" className="text-sm font-semibold text-[var(--emerald-dark)]">Processing page {progress.current} of {progress.total}...</p>}{error && <p role="alert" className="text-sm font-medium text-red-600">{error}</p>}</div>
        )}
        <fieldset className="flex flex-wrap gap-4"><legend className="mb-1 text-xs font-semibold text-slate-600">Placement</legend><label className="flex items-center gap-2 text-sm text-slate-700"><input type="radio" checked={placement === 'append'} onChange={() => setPlacement('append')} className="accent-[var(--emerald)]" /> Append to End</label><label className="flex items-center gap-2 text-sm text-slate-700"><input type="radio" checked={placement === 'after_current'} onChange={() => setPlacement('after_current')} className="accent-[var(--emerald)]" /> Insert After Current Page</label></fieldset>
        <div className="flex justify-end gap-2"><button type="button" onClick={onClose} className="h-10 rounded-lg border border-[var(--line)] px-4 text-sm font-semibold text-slate-700">Cancel</button>{tab === 'blank' ? <button type="button" onClick={addBlank} className="h-10 rounded-lg bg-[var(--navy)] px-4 text-sm font-bold text-white">Add Blank Page</button> : <button type="button" disabled={busy || files.length === 0} onClick={() => void uploadFiles()} className="h-10 rounded-lg bg-[var(--navy)] px-4 text-sm font-bold text-white disabled:opacity-50">{busy ? 'Processing…' : 'Upload & Create Pages'}</button>}</div>
      </div>
    </div>
  )
}
