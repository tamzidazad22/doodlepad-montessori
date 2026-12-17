'use client'

import { useState, useRef, useCallback, useEffect, useMemo } from 'react'
import {
  X,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CheckCircle2,
  Undo2,
  Redo2,
  Trash2,
  PenLine,
  Highlighter,
  Type,
  Eraser,
  FileText,
  LayoutList,
  Camera,
  BookOpen,
  ExternalLink,
  Image as ImageIcon,
  FileCode,
  Paperclip,
  Calendar,
} from 'lucide-react'
import type { PDFDocumentLoadingTask, PDFDocumentProxy, RenderTask } from 'pdfjs-dist'
import BoardCanvas, { exportBoardPng, processImageFile, uid } from '@/components/whiteboard/WhiteboardCanvas'
import type { ToolId } from '@/components/whiteboard/WhiteboardCanvas'
import { detectTemplateType, getMaterialPdfUrl, isConvertibleToSlate } from '@/lib/template-doctor'
import {
  BOARD_WIDTH,
  type BoardObject,
  type BoardDoc,
  type History,
  createEmptyBoard,
  createHistory,
  commit,
  undo,
  redo,
  canUndo,
  canRedo,
  deserializeBoard,
} from '@/lib/whiteboard'

export type SlateTemplateMaterial = {
  id: string
  title: string
  url: string
  type: string
}

export type StudentAssignmentSlateProps = {
  assignment: {
    id: string
    title: string
    instructions?: string
    objectives?: string[]
    template_materials?: SlateTemplateMaterial[]
    type?: string
    due_date?: string | null
    submission_types?: string[]
  }
  templateMaterial?: SlateTemplateMaterial
  templateMaterials?: SlateTemplateMaterial[]
  existingDoc?: unknown
  existingSubmission?: unknown
  onClose: () => void
  onDraftSaved?: (submission: unknown) => void
  onSubmitted?: (submission: unknown) => void
}

const COLORS = [
  { value: '#0f172a', label: 'Navy' },
  { value: '#3b82f6', label: 'Blue' },
  { value: '#10b981', label: 'Emerald' },
  { value: '#f59e0b', label: 'Amber' },
  { value: '#ef4444', label: 'Red' },
  { value: '#8b5cf6', label: 'Purple' },
  { value: '#ffffff', label: 'White' },
]

const STROKE_WIDTHS: Array<{ value: number; label: string }> = [
  { value: 2, label: 'Fine' },
  { value: 4, label: 'Med' },
  { value: 8, label: 'Thick' },
  { value: 16, label: 'Marker' },
]

type SlateSlide = {
  id: string
  backgroundUrl?: string
  history: History
}

type SlateState = {
  slides: SlateSlide[]
  activeSlideIndex: number
}

type SlateBoardDoc = BoardDoc & {
  slides: Array<{ backgroundUrl?: string; objects: BoardObject[] }>
  activeSlideIndex: number
}

function getPdfPage(backgroundUrl?: string) {
  const match = backgroundUrl?.match(/^(.*)#doodlepad-pdf-page=([1-9]\d*)$/)
  return match ? { sourceUrl: match[1], pageNumber: Number(match[2]) } : null
}

function pdfSourceUrl(url: string) {
  return url.split('#', 1)[0]
}

function withPdfDeadline<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  let interrupt: (() => void) | undefined
  const deadline = new Promise<never>((_, reject) => {
    interrupt = () => reject(new Error('Worksheet could not be loaded.'))
    if (signal.aborted) {
      interrupt()
      return
    }
    timer = setTimeout(interrupt, 15000)
    signal.addEventListener('abort', interrupt, { once: true })
  })
  return Promise.race([work, deadline]).finally(() => {
    clearTimeout(timer)
    if (interrupt) signal.removeEventListener('abort', interrupt)
  })
}

function createSlide(id: string, backgroundUrl?: string, objects?: BoardObject[]): SlateSlide {
  return { id, backgroundUrl, history: createHistory(objects) }
}

function formatDueDate(dueDate: string | null | undefined): string {
  if (!dueDate) return ''
  try {
    const d = new Date(dueDate)
    if (isNaN(d.getTime())) return dueDate
    return d.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    })
  } catch {
    return dueDate
  }
}

function getMaterialDisplayInfo(mat: SlateTemplateMaterial): {
  icon: typeof FileText
  tag: string
  isImage: boolean
} {
  const detected = detectTemplateType(mat.url, mat.title)
  const rawType = (mat.type || '').toLowerCase()
  const lowerUrl = (mat.url || '').toLowerCase()
  const lowerTitle = (mat.title || '').toLowerCase()

  if (
    detected === 'image' ||
    rawType === 'image' ||
    /\.(png|jpe?g|gif|webp|svg|bmp)$/i.test(lowerUrl) ||
    /\.(png|jpe?g|gif|webp|svg|bmp)$/i.test(lowerTitle)
  ) {
    return { icon: ImageIcon, tag: 'Image', isImage: true }
  }

  if (
    detected === 'pdf' ||
    rawType === 'pdf' ||
    lowerUrl.includes('.pdf') ||
    lowerTitle.endsWith('.pdf')
  ) {
    return { icon: FileText, tag: 'PDF Document', isImage: false }
  }

  if (detected === 'google_docs' || rawType.includes('doc')) {
    return { icon: FileText, tag: 'Google Doc (Slate Ready)', isImage: false }
  }

  if (
    detected === 'google_slides' ||
    rawType.includes('slide') ||
    rawType.includes('presentation') ||
    /\.pptx?$/i.test(lowerUrl)
  ) {
    return { icon: FileText, tag: 'Google Slides (Slate Ready)', isImage: false }
  }

  if (
    detected === 'google_sheets' ||
    rawType.includes('sheet') ||
    /\.xlsx?$/i.test(lowerUrl)
  ) {
    return { icon: FileText, tag: 'Google Sheets (Slate Ready)', isImage: false }
  }

  if (detected === 'google_drawings' || rawType.includes('drawing')) {
    return { icon: FileText, tag: 'Google Drawing (Slate Ready)', isImage: false }
  }

  if (
    rawType.includes('code') ||
    /\.(js|ts|tsx|jsx|py|html|css|json|sql|sh|rb|java|c|cpp|rs)$/i.test(lowerUrl) ||
    /\.(js|ts|tsx|jsx|py|html|css|json|sql|sh|rb|java|c|cpp|rs)$/i.test(lowerTitle)
  ) {
    return { icon: FileCode, tag: 'Code File', isImage: false }
  }

  if (/^https?:\/\//i.test(mat.url)) {
    return { icon: ExternalLink, tag: 'Reference Link', isImage: false }
  }

  return { icon: Paperclip, tag: 'Attached File', isImage: false }
}

function restoreSlate(input: unknown, materials: SlateTemplateMaterial[], selected?: SlateTemplateMaterial): SlateState {
  let value = input
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value)
    } catch {
      value = undefined
    }
  }

  if (value && typeof value === 'object' && 'slides' in value && Array.isArray(value.slides) && value.slides.length) {
    const slides = value.slides.map((rawSlide, index) => {
      const slide = deserializeBoard(rawSlide)
      return createSlide(`saved-${index}`, slide.backgroundUrl, slide.objects)
    })
    const savedIndex = 'activeSlideIndex' in value ? value.activeSlideIndex : 0
    const activeSlideIndex = typeof savedIndex === 'number' && Number.isInteger(savedIndex)
      ? Math.max(0, Math.min(slides.length - 1, savedIndex))
      : 0
    return { slides, activeSlideIndex }
  }

  const legacy = deserializeBoard(value)
  if (materials.length <= 1) {
    const singleMat = selected || materials[0]
    const initialBg = legacy.backgroundUrl || (singleMat ? (getMaterialPdfUrl(singleMat.url, singleMat.title) || singleMat.url) : undefined)
    return {
      slides: [createSlide('single', initialBg, legacy.objects)],
      activeSlideIndex: 0,
    }
  }

  const slides = materials.map((material, index) => {
    const bg = getMaterialPdfUrl(material.url, material.title) || material.url
    return createSlide(`material-${index}`, bg)
  })
  const selectedIndex = materials.findIndex((material) => material.id === selected?.id)
  const legacyIndex = legacy.backgroundUrl
    ? materials.findIndex(({ url, title }) => {
        const converted = getMaterialPdfUrl(url, title)
        return (
          url === legacy.backgroundUrl ||
          (converted && legacy.backgroundUrl && legacy.backgroundUrl.startsWith(converted))
        )
      })
    : selectedIndex !== -1 || legacy.objects.length ? selectedIndex : 0

  if (legacyIndex === -1) {
    slides.push(createSlide('legacy', legacy.backgroundUrl, legacy.objects))
    return { slides, activeSlideIndex: slides.length - 1 }
  }
  slides[legacyIndex] = { ...slides[legacyIndex], history: createHistory(legacy.objects) }
  return { slides, activeSlideIndex: legacyIndex }
}

function expandPdfSlides(slate: SlateState, sourceUrl: string, pageCount: number): SlateState {
  const slides: SlateSlide[] = []
  let activeSlideIndex = 0
  let expanded = false
  for (const [index, slide] of slate.slides.entries()) {
    if (index === slate.activeSlideIndex) activeSlideIndex = slides.length
    if (!slide.backgroundUrl || getPdfPage(slide.backgroundUrl) || pdfSourceUrl(slide.backgroundUrl) !== sourceUrl) {
      slides.push(slide)
      continue
    }
    expanded = true
    for (let pageNumber = 1; pageNumber <= pageCount; pageNumber++) {
      const backgroundUrl = `${sourceUrl}#doodlepad-pdf-page=${pageNumber}`
      slides.push(pageNumber === 1
        ? { ...slide, backgroundUrl }
        : createSlide(`${slide.id}-page-${pageNumber}`, backgroundUrl))
    }
  }
  return expanded ? { slides, activeSlideIndex } : slate
}

function buildDoc(slate: SlateState, renderedPages: ReadonlyMap<string, string | null>, materials: SlateTemplateMaterial[]): SlateBoardDoc {
  const slides = slate.slides.map(({ backgroundUrl, history }) => ({
    backgroundUrl: backgroundUrl?.startsWith('blob:') ? undefined : backgroundUrl,
    objects: history.present,
  }))
  const active = slides[slate.activeSlideIndex]
  const backgroundUrl = (active.backgroundUrl && renderedPages.get(active.backgroundUrl)) || active.backgroundUrl

  const activeBgUrl = active.backgroundUrl
  const baseBgUrl = activeBgUrl?.split('#doodlepad-pdf-page=')[0]
  const matchedMat = activeBgUrl
    ? materials.find((m) => {
        const matBase = m.url.split('#')[0]
        const converted = getMaterialPdfUrl(m.url, m.title)
        return (
          m.url === activeBgUrl ||
          matBase === baseBgUrl ||
          (converted && activeBgUrl.startsWith(converted)) ||
          (converted && baseBgUrl === converted)
        )
      })
    : undefined

  let activeAttachmentPage = 1
  let activeAttachmentPageCount = 1
  if (matchedMat) {
    const matchBase = matchedMat.url.split('#')[0]
    activeAttachmentPageCount = 0
    for (let i = 0; i < slides.length; i++) {
      const sBg = slides[i].backgroundUrl
      if (!sBg) continue
      const sBase = sBg.split('#doodlepad-pdf-page=')[0]
      if (sBase === matchBase) {
        activeAttachmentPageCount++
        if (i === slate.activeSlideIndex) activeAttachmentPage = activeAttachmentPageCount
      }
    }
    if (activeAttachmentPageCount === 0) activeAttachmentPageCount = 1
  }

  return {
    ...createEmptyBoard('blank', undefined, undefined, backgroundUrl),
    objects: active.objects,
    slides,
    activeSlideIndex: slate.activeSlideIndex,
    activeAttachmentId: matchedMat?.id,
    activeAttachmentTitle: matchedMat?.title || (activeBgUrl ? undefined : 'Blank canvas'),
    activeAttachmentPage,
    activeAttachmentPageCount,
  } as any
}

export default function StudentAssignmentSlate({
  assignment,
  templateMaterial,
  templateMaterials,
  existingDoc,
  onClose,
  onDraftSaved,
  onSubmitted,
}: StudentAssignmentSlateProps) {
  const materials = useMemo(() => {
    const raw = [
      ...(templateMaterials || []),
      ...(assignment.template_materials || []),
      ...(templateMaterial ? [templateMaterial] : []),
    ].filter((m): m is SlateTemplateMaterial => Boolean(m && m.url))

    const unique: SlateTemplateMaterial[] = []
    const seenUrls = new Set<string>()
    const seenIds = new Set<string>()

    for (const item of raw) {
      if (item.id && seenIds.has(item.id)) continue
      if (seenUrls.has(item.url)) continue
      if (item.id) seenIds.add(item.id)
      seenUrls.add(item.url)
      unique.push(item)
    }
    return unique
  }, [assignment.template_materials, templateMaterial, templateMaterials])
  const initialSlate = useMemo(
    () => restoreSlate(existingDoc, materials, templateMaterial),
    [existingDoc, materials, templateMaterial],
  )
  const [slate, setSlate] = useState(initialSlate)
  const slateRef = useRef(initialSlate)
  const restoredSlate = useRef(initialSlate)
  const [pdfDocuments, setPdfDocuments] = useState(() => new Map<string, PDFDocumentProxy | null>())
  const [renderedPages, setRenderedPages] = useState(() => new Map<string, string | null>())
  const renderedPagesRef = useRef(renderedPages)
  const [tool, setTool] = useState<ToolId>('pen')
  const [color, setColor] = useState('#0f172a')
  const [strokeWidth, setStrokeWidth] = useState(4)
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'unsaved'>('saved')
  const [briefOpen, setBriefOpen] = useState(false)
  const [closing, setClosing] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [actionError, setActionError] = useState('')
  const [lastTimeCheck, setLastTimeCheck] = useState(Date.now)
  const [viewMode, setViewMode] = useState<'single' | 'scroll'>('single')
  const scrollContainerRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [photoUploading, setPhotoUploading] = useState(false)

  const handleInsertJournalPhoto = async (file: File) => {
    try {
      setPhotoUploading(true)
      const imageObj = await processImageFile(file, 200, 150)
      handleChange([...objects, imageObj])
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not attach journal photo.')
    } finally {
      setPhotoUploading(false)
    }
  }

  const handleInsertImageToCanvas = (imageUrl: string) => {
    if (isReadOnly) return
    const img = new window.Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      const maxW = 400
      const maxH = 300
      let w = img.naturalWidth || 300
      let h = img.naturalHeight || 200
      if (w > maxW || h > maxH) {
        const ratio = Math.min(maxW / w, maxH / h)
        w = Math.round(w * ratio)
        h = Math.round(h * ratio)
      }
      const newImage: BoardObject = {
        id: uid(),
        type: 'image',
        url: imageUrl,
        x: Math.round((BOARD_WIDTH - w) / 2),
        y: 100,
        width: w,
        height: h,
      }
      handleChange([...objects, newImage])
    }
    img.onerror = () => {
      const newImage: BoardObject = {
        id: uid(),
        type: 'image',
        url: imageUrl,
        x: 100,
        y: 100,
        width: 300,
        height: 200,
      }
      handleChange([...objects, newImage])
    }
    img.src = imageUrl
  }

  const handleUseAsBackground = (mat: SlateTemplateMaterial) => {
    if (isReadOnly) return
    const matIndex = materials.findIndex((m) => m.id === mat.id || m.url === mat.url)
    if (materials.length > 1 && matIndex !== -1) {
      handleAttachmentSwitch(matIndex)
    } else {
      const resolved = getMaterialPdfUrl(mat.url, mat.title) || mat.url
      handleSelectBackground(resolved)
    }
  }

  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pendingSave = useRef(Promise.resolve())
  const draftRevision = useRef(0)
  const savedRevision = useRef(0)
  const closeLock = useRef(false)
  const submitLock = useRef(false)
  const onDraftSavedRef = useRef(onDraftSaved)

  useEffect(() => {
    onDraftSavedRef.current = onDraftSaved
  }, [onDraftSaved])

  const flushAutoSave = useCallback(() => {
    if (saveTimer.current) clearTimeout(saveTimer.current)
    saveTimer.current = null
    if (draftRevision.current === savedRevision.current) return pendingSave.current

    pendingSave.current = pendingSave.current.then(async () => {
      const revision = draftRevision.current
      if (revision === savedRevision.current) return
      setSaveStatus('saving')
      try {
        const response = await fetch(`/api/assignments/${assignment.id}/submissions/draft`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ boardDoc: buildDoc(slateRef.current, renderedPagesRef.current, materials) }),
        })
        if (!response.ok) throw new Error('Draft could not be saved.')
        const data = await response.json().catch(() => null) as { submission?: unknown } | null
        savedRevision.current = revision
        if (revision === draftRevision.current) setSaveStatus('saved')
        if (data?.submission) onDraftSavedRef.current?.(data.submission)
      } catch {
        setSaveStatus('unsaved')
      }
    })
    return pendingSave.current
  }, [assignment.id])

  const scheduleAutoSave = useCallback(() => {
    draftRevision.current++
    setSaveStatus('unsaved')
    if (saveTimer.current) clearTimeout(saveTimer.current)
    if (!closeLock.current && !submitLock.current) saveTimer.current = setTimeout(flushAutoSave, 1200)
  }, [flushAutoSave])

  const updateSlate = useCallback((next: SlateState, save = false) => {
    if (next === slateRef.current) return
    slateRef.current = next
    setSlate(next)
    if (save) scheduleAutoSave()
  }, [scheduleAutoSave])

  useEffect(() => {
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current)
    }
  }, [])

  useEffect(() => {
    if (initialSlate === restoredSlate.current || draftRevision.current) return
    restoredSlate.current = initialSlate
    let next = initialSlate
    for (const [sourceUrl, pdf] of pdfDocuments) {
      if (pdf) next = expandPdfSlides(next, sourceUrl, pdf.numPages)
    }
    updateSlate(next)
  }, [initialSlate, pdfDocuments, updateSlate])

  const pdfSources = Array.from(new Set([
    ...materials
      .filter(({ title, type, url }) => isConvertibleToSlate(url, title) || type === 'pdf' || detectTemplateType(url, title) === 'pdf')
      .map(({ title, url }) => {
        const resolved = getMaterialPdfUrl(url, title) || url
        return pdfSourceUrl(resolved)
      }),
    ...initialSlate.slides.flatMap(({ backgroundUrl }) => {
      if (!backgroundUrl) return []
      const page = getPdfPage(backgroundUrl)
      if (page) return [page.sourceUrl]
      if (backgroundUrl.startsWith('/api/materials/convert-to-pdf')) return [pdfSourceUrl(backgroundUrl)]
      return isConvertibleToSlate(backgroundUrl) || detectTemplateType(backgroundUrl) === 'pdf'
        ? [pdfSourceUrl(getMaterialPdfUrl(backgroundUrl) || backgroundUrl)]
        : []
    }),
  ]))
  const pdfSourceKey = JSON.stringify(pdfSources)

  useEffect(() => {
    const sources = JSON.parse(pdfSourceKey) as string[]
    if (!sources.length) return
    const controller = new AbortController()
    const { signal } = controller
    const tasks = new Set<PDFDocumentLoadingTask>()

    const load = async () => {
      try {
        const pdfjs = await withPdfDeadline(import('pdfjs-dist'), signal)
        if (signal.aborted) return
        pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString()
        await Promise.all(sources.map(async (sourceUrl) => {
          let pdf: PDFDocumentProxy | null = null
          let task: PDFDocumentLoadingTask | undefined
          try {
            task = pdfjs.getDocument({ url: sourceUrl })
            tasks.add(task)
            pdf = await withPdfDeadline(task.promise, signal)
          } catch {
            if (task && tasks.delete(task)) void task.destroy().catch(() => {})
          }
          if (signal.aborted) return
          if (pdf) updateSlate(expandPdfSlides(slateRef.current, sourceUrl, pdf.numPages), draftRevision.current > 0)
          setPdfDocuments((previous) => new Map(previous).set(sourceUrl, pdf))
        }))
      } catch {
        if (!signal.aborted) setPdfDocuments(new Map(sources.map((sourceUrl) => [sourceUrl, null])))
      }
    }
    void load()

    return () => {
      controller.abort()
      for (const task of tasks) void task.destroy().catch(() => {})
      tasks.clear()
    }
  }, [pdfSourceKey, updateSlate])

  const { activeSlideIndex, slides } = slate
  const activeSlide = slides[activeSlideIndex]
  const { backgroundUrl, history } = activeSlide
  const objects = history.present
  const pdfPage = getPdfPage(backgroundUrl)
  const activePdfSource = pdfPage?.sourceUrl || (backgroundUrl && pdfSources.includes(pdfSourceUrl(backgroundUrl))
    ? pdfSourceUrl(backgroundUrl)
    : undefined)
  const activePdf = activePdfSource ? pdfDocuments.get(activePdfSource) : undefined
  const pdfPageNumber = pdfPage?.pageNumber
  const renderedPage = backgroundUrl ? renderedPages.get(backgroundUrl) : undefined

  useEffect(() => {
    if (!backgroundUrl || !pdfPageNumber || !activePdf || renderedPage !== undefined) return
    const controller = new AbortController()
    let stopped = false
    let renderTask: RenderTask | undefined
    const rasterizePage = async () => {
      const page = await activePdf.getPage(pdfPageNumber)
      if (controller.signal.aborted) return null
      const size = page.getViewport({ scale: 1 })
      const viewport = page.getViewport({ scale: BOARD_WIDTH / Math.max(size.width, size.height) })
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.ceil(viewport.width))
      canvas.height = Math.max(1, Math.ceil(viewport.height))
      renderTask = page.render({ canvas, viewport })
      await renderTask.promise
      return canvas.toDataURL('image/jpeg', 0.82)
    }
    const saveRenderedPage = (renderedUrl: string | null) => {
      if (stopped) return
      const images = new Map(renderedPagesRef.current).set(backgroundUrl, renderedUrl)
      renderedPagesRef.current = images
      setRenderedPages(images)
      const current = slateRef.current
      if (renderedUrl && draftRevision.current && current.slides[current.activeSlideIndex].backgroundUrl === backgroundUrl) {
        scheduleAutoSave()
      }
    }
    void withPdfDeadline(rasterizePage(), controller.signal).then(saveRenderedPage, () => {
      controller.abort()
      renderTask?.cancel()
      saveRenderedPage(null)
    })

    return () => {
      stopped = true
      controller.abort()
      renderTask?.cancel()
    }
  }, [activePdf, backgroundUrl, pdfPageNumber, renderedPage, scheduleAutoSave])

  useEffect(() => {
    if (viewMode !== 'scroll') return
    const controller = new AbortController()
    const rasterizeRemaining = async () => {
      const current = slateRef.current
      const indices = current.slides
        .map((_, i) => i)
        .filter((i) => i !== current.activeSlideIndex)
        .sort((a, b) => Math.abs(a - current.activeSlideIndex) - Math.abs(b - current.activeSlideIndex))
      for (const idx of indices) {
        if (controller.signal.aborted) return
        const slide = current.slides[idx]
        if (!slide.backgroundUrl) continue
        if (renderedPagesRef.current.has(slide.backgroundUrl)) continue
        const page = getPdfPage(slide.backgroundUrl)
        if (!page) continue
        const pdf = pdfDocuments.get(page.sourceUrl)
        if (!pdf) continue
        let renderTask: RenderTask | undefined
        try {
          const pdfPage = await pdf.getPage(page.pageNumber)
          if (controller.signal.aborted) return
          const size = pdfPage.getViewport({ scale: 1 })
          const viewport = pdfPage.getViewport({ scale: BOARD_WIDTH / Math.max(size.width, size.height) })
          const canvas = document.createElement('canvas')
          canvas.width = Math.max(1, Math.ceil(viewport.width))
          canvas.height = Math.max(1, Math.ceil(viewport.height))
          renderTask = pdfPage.render({ canvas, viewport })
          await renderTask.promise
          if (controller.signal.aborted) return
          const renderedUrl = canvas.toDataURL('image/jpeg', 0.82)
          const images = new Map(renderedPagesRef.current).set(slide.backgroundUrl, renderedUrl)
          renderedPagesRef.current = images
          setRenderedPages(new Map(images))
        } catch {
          if (controller.signal.aborted) return
          renderTask?.cancel()
          const images = new Map(renderedPagesRef.current).set(slide.backgroundUrl!, null)
          renderedPagesRef.current = images
          setRenderedPages(new Map(images))
        }
      }
    }
    void rasterizeRemaining()
    return () => controller.abort()
  }, [viewMode, pdfDocuments])

  const currentBackgroundUrl = activePdfSource ? renderedPage || undefined : backgroundUrl
  const isPdfLoading = !!activePdfSource && (activePdf === undefined || (!!pdfPage && !!activePdf && renderedPage === undefined))
  const pdfUnavailable = !!activePdfSource && (activePdf === null || renderedPage === null)
  const isCollab = assignment.type === 'real_time_collab' || assignment.submission_types?.includes('real_time_collab')
  const dueTime = isCollab && assignment.due_date ? Date.parse(assignment.due_date) : NaN
  const isPastTimeLimit = dueTime <= lastTimeCheck
  const isReadOnly = isPastTimeLimit || isPdfLoading || submitting || closing

  useEffect(() => {
    if (!Number.isFinite(dueTime) || isPastTimeLimit) return
    const delay = Math.max(0, Math.min(dueTime - Date.now(), 2_147_483_647))
    const timer = setTimeout(() => setLastTimeCheck(Date.now()), delay)
    return () => clearTimeout(timer)
  }, [dueTime, isPastTimeLimit, lastTimeCheck])

  const updateHistory = useCallback((change: (history: History) => History) => {
    if (isReadOnly || closeLock.current || submitLock.current) return
    const current = slateRef.current
    const slide = current.slides[current.activeSlideIndex]
    if (slide.id !== activeSlide.id) return
    const history = change(slide.history)
    if (history === slide.history) return
    const slides = [...current.slides]
    slides[current.activeSlideIndex] = { ...slide, history }
    updateSlate({ ...current, slides }, true)
  }, [activeSlide.id, isReadOnly, updateSlate])

  const handleChange = useCallback((next: BoardObject[]) => updateHistory((history) => commit(history, next)), [updateHistory])

  const handleSlideChange = (direction: number) => {
    if (closeLock.current || submitLock.current) return
    const current = slateRef.current
    const nextIndex = current.activeSlideIndex + direction
    if (nextIndex < 0 || nextIndex >= current.slides.length) return
    updateSlate({ ...current, activeSlideIndex: nextIndex }, !isPastTimeLimit)
  }

  const handleScrollChange = useCallback((slideIndex: number, next: BoardObject[]) => {
    if (isReadOnly || closeLock.current || submitLock.current) return
    const current = slateRef.current
    const slide = current.slides[slideIndex]
    if (!slide) return
    const newHistory = commit(slide.history, next)
    if (newHistory === slide.history) return
    const newSlides = [...current.slides]
    newSlides[slideIndex] = { ...slide, history: newHistory }
    updateSlate({ ...current, slides: newSlides, activeSlideIndex: slideIndex }, true)
  }, [isReadOnly, updateSlate])

  const handlePageJump = (index: number) => {
    if (closeLock.current || submitLock.current) return
    const current = slateRef.current
    if (index < 0 || index >= current.slides.length) return
    updateSlate({ ...current, activeSlideIndex: index }, !isPastTimeLimit)
    if (viewMode === 'scroll') {
      setTimeout(() => {
        scrollContainerRef.current?.querySelector(`[data-slide-index="${index}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }, 0)
    }
  }

  const handleSelectBackground = (url: string) => {
    if (isReadOnly || closeLock.current || submitLock.current) return
    const current = slateRef.current
    const slide = current.slides[current.activeSlideIndex]
    let next: SlateState = { ...current, slides: [{ ...slide, backgroundUrl: url || undefined }] }
    const sourceUrl = pdfSourceUrl(url)
    const pdf = pdfDocuments.get(sourceUrl)
    if (pdf) next = expandPdfSlides(next, sourceUrl, pdf.numPages)
    updateSlate(next, true)
  }

  const handleAttachmentSwitch = (materialIndex: number) => {
    if (isReadOnly || closeLock.current || submitLock.current) return
    const current = slateRef.current

    if (materialIndex < 0 || materialIndex >= materials.length) {
      const blankSlideIdx = current.slides.findIndex((s) => !s.backgroundUrl)
      if (blankSlideIdx !== -1) {
        updateSlate({ ...current, activeSlideIndex: blankSlideIdx }, !isPastTimeLimit)
      } else {
        const newSlides = [...current.slides, createSlide(`blank-${Date.now()}`)]
        updateSlate({ ...current, slides: newSlides, activeSlideIndex: newSlides.length - 1 }, true)
      }
      return
    }

    const targetMaterial = materials[materialIndex]
    const targetUrl = targetMaterial.url
    const targetBaseUrl = targetUrl.split('#')[0]
    const convertedUrl = getMaterialPdfUrl(targetMaterial.url, targetMaterial.title)

    const matchIdx = current.slides.findIndex((s) => {
      if (!s.backgroundUrl) return false
      const slideBaseUrl = s.backgroundUrl.split('#doodlepad-pdf-page=')[0]
      return (
        s.backgroundUrl === targetUrl ||
        slideBaseUrl === targetBaseUrl ||
        (convertedUrl && (s.backgroundUrl === convertedUrl || slideBaseUrl === convertedUrl))
      )
    })

    if (matchIdx !== -1) {
      updateSlate({ ...current, activeSlideIndex: matchIdx }, !isPastTimeLimit)
    }
  }

  const handleClose = async () => {
    if (closeLock.current || submitLock.current) return
    closeLock.current = true
    setClosing(true)
    setActionError('')
    while (savedRevision.current !== draftRevision.current) {
      const revision = draftRevision.current
      await flushAutoSave()
      if (savedRevision.current < revision) {
        closeLock.current = false
        setClosing(false)
        setActionError('Your work couldn’t be saved. Try closing again.')
        return
      }
    }
    onClose()
  }

  const handleSubmit = async () => {
    if (closeLock.current || submitLock.current || isReadOnly) return
    submitLock.current = true
    setSubmitting(true)
    setActionError('')
    try {
      if (saveTimer.current) clearTimeout(saveTimer.current)
      saveTimer.current = null
      await pendingSave.current
      let pngDataUrl = ''
      try {
        pngDataUrl = exportBoardPng('blank', [objects], undefined, currentBackgroundUrl)
      } catch (err) {
        console.warn('Canvas export to PNG failed (likely cross-origin tainted canvas):', err)
      }
      const currentDoc = buildDoc(slateRef.current, renderedPagesRef.current, materials)
      const attachments = []
      if (pngDataUrl && pngDataUrl.startsWith('data:image/')) {
        attachments.push({
          file_name: 'annotated_worksheet.png',
          url: pngDataUrl,
          mime_type: 'image/png',
        })
      }
      const res = await fetch(`/api/assignments/${assignment.id}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          submission_type: 'whiteboard_drawing',
          content: '',
          attachments,
          boardDoc: currentDoc,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Submission failed.')
      setSubmitted(true)
      setTimeout(() => {
        onSubmitted?.(data.submission)
        onClose()
      }, 2000)
    } catch (error) {
      submitLock.current = false
      setSubmitting(false)
      setActionError(error instanceof Error ? error.message : 'Your work could not be submitted. Try again.')
      if (draftRevision.current !== savedRevision.current) saveTimer.current = setTimeout(flushAutoSave, 1200)
    }
  }

  const saveLabel =
    saveStatus === 'saving'
      ? 'Saving…'
      : saveStatus === 'saved'
        ? 'Saved to cloud'
        : 'Unsaved changes'

  const saveLabelClass =
    saveStatus === 'saved'
      ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
      : 'text-amber-700 bg-amber-50 border-amber-200'

  const activeMaterial = materials.find(({ url, title }) => {
    const converted = getMaterialPdfUrl(url, title)
    return (
      url === backgroundUrl ||
      (converted && backgroundUrl?.startsWith(converted)) ||
      (activePdfSource && pdfSourceUrl(url) === activePdfSource) ||
      (converted && activePdfSource && pdfSourceUrl(converted) === activePdfSource)
    )
  })
  const activeMaterialIndex = activeMaterial ? materials.indexOf(activeMaterial) : -1

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-900/80 backdrop-blur-sm">
      {/* Header */}
      <header className="flex shrink-0 flex-wrap items-center gap-3 border-b border-slate-200 bg-white px-4 py-3">
        <h2 className="flex-1 truncate text-sm font-bold text-slate-900">{assignment.title}</h2>

        {materials.length > 1 && (
          <div className="flex items-center gap-1.5" data-testid="slate-attachment-switcher">
            <select
              aria-label="Select attachment"
              value={activeMaterialIndex}
              onChange={(e) => handleAttachmentSwitch(Number(e.target.value))}
              disabled={submitting || closing}
              className="rounded-[9px] border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-800 shadow-2xs hover:bg-white focus:border-slate-400 focus:outline-hidden max-w-[220px] truncate"
            >
              <option value={-1}>Blank canvas</option>
              {materials.map((mat, idx) => (
                <option key={mat.id} value={idx}>
                  {mat.title}
                </option>
              ))}
            </select>
          </div>
        )}

        {slides.length > 1 ? (
          <>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setViewMode('single')}
                className={`inline-flex items-center gap-1 rounded-[9px] px-2 py-1.5 text-[11px] font-semibold ${
                  viewMode === 'single'
                    ? 'bg-[var(--navy)] text-white'
                    : 'border border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <FileText className="h-3.5 w-3.5" />
                Single Page
              </button>
              <button
                type="button"
                onClick={() => setViewMode('scroll')}
                className={`inline-flex items-center gap-1 rounded-[9px] px-2 py-1.5 text-[11px] font-semibold ${
                  viewMode === 'scroll'
                    ? 'bg-[var(--navy)] text-white'
                    : 'border border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <LayoutList className="h-3.5 w-3.5" />
                Vertical Scroll
              </button>
            </div>

            <select
              value={activeSlideIndex}
              onChange={(e) => handlePageJump(Number(e.target.value))}
              disabled={submitting || closing}
              className="rounded-[9px] border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-800 shadow-2xs hover:bg-white focus:border-slate-400 focus:outline-hidden"
            >
              {slides.map((_, i) => (
                <option key={i} value={i}>
                  Page {i + 1} of {slides.length}
                </option>
              ))}
            </select>

            {viewMode === 'single' && (
              <nav aria-label="Assignment slides" onKeyDown={(event) => event.stopPropagation()} className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleSlideChange(-1)}
                  disabled={activeSlideIndex === 0 || submitting || closing}
                  aria-label="Previous slide"
                  className="inline-flex min-h-9 items-center gap-1 rounded-[9px] border border-slate-200 px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  Prev
                </button>
                <span aria-live="polite" className="whitespace-nowrap text-xs font-semibold tabular-nums text-slate-700" title={activeMaterial?.title}>
                  {activeMaterial?.title ? `${activeMaterial.title} - ` : ''}Page {activeSlideIndex + 1} of {slides.length}
                </span>
                <button
                  type="button"
                  onClick={() => handleSlideChange(1)}
                  disabled={activeSlideIndex === slides.length - 1 || submitting || closing}
                  aria-label="Next slide"
                  className="inline-flex min-h-9 items-center gap-1 rounded-[9px] border border-slate-200 px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  Next
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </nav>
            )}
          </>
        ) : materials.length > 0 && (
          <div className="flex items-center gap-1.5" data-testid="slate-background-selector">
            <span className="whitespace-nowrap text-[11px] font-semibold text-slate-500">
              Background
            </span>
            <select
              aria-label="Select background attachment"
              value={activeMaterial?.url || backgroundUrl || ''}
              onChange={(e) => handleSelectBackground(e.target.value)}
              disabled={isReadOnly}
              className="rounded-[9px] border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-800 shadow-2xs hover:bg-white focus:border-slate-400 focus:outline-hidden"
            >
              <option value="">Blank canvas</option>
              {backgroundUrl && !activeMaterial && <option value={backgroundUrl}>Saved background</option>}
              {materials.map((mat) => (
                <option key={mat.id} value={mat.url}>
                  {mat.title}
                </option>
              ))}
            </select>
          </div>
        )}

        <button
          type="button"
          onClick={() => setBriefOpen((open) => !open)}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
            briefOpen
              ? 'border-slate-300 bg-slate-100 text-slate-900 shadow-2xs'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
          data-testid="assignment-brief-toggle"
          aria-label="Assignment Brief & Materials"
          title="Assignment Brief & Materials"
        >
          <BookOpen className="h-3.5 w-3.5 text-slate-600" />
          <span>Assignment Brief &amp; Materials</span>
          {materials.length > 0 && (
            <span className="ml-1 inline-flex items-center justify-center rounded-full bg-slate-100 px-1.5 py-0.2 text-[10px] font-semibold text-slate-700 border border-slate-200">
              {materials.length}
            </span>
          )}
        </button>

        <span
          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${saveLabelClass}`}
        >
          {saveLabel}
        </span>

        <button
          type="button"
          onClick={handleClose}
          disabled={submitting || closing}
          className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 disabled:opacity-40"
          title="Close"
        >
          <X className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={handleSubmit}
          disabled={isReadOnly}
          className="rounded-[9px] bg-[var(--navy)] px-4 py-2 text-xs font-bold text-white hover:bg-[var(--navy-hover)] disabled:opacity-50"
        >
          {submitting ? 'Submitting…' : 'Turn in assignment'}
        </button>
      </header>

      {/* Banner */}
      {isPastTimeLimit && (
        <div className="bg-rose-100 border-b border-rose-200 p-2 text-center text-xs font-semibold text-rose-800">
          Collab session has ended. Canvas is locked.
        </div>
      )}

      {isPdfLoading && (
        <div role="status" className="border-b border-slate-200 bg-slate-50 p-2 text-center text-xs font-semibold text-slate-600">
          Loading worksheet…
        </div>
      )}
      {pdfUnavailable && (
        <div role="status" className="border-b border-amber-200 bg-amber-50 p-2 text-center text-xs font-semibold text-amber-800">
          This worksheet couldn&apos;t load. You can still draw or{' '}
          <a href={`${activePdfSource}${pdfPageNumber ? `#page=${pdfPageNumber}` : ''}`} target="_blank" rel="noreferrer" className="underline">
            open the original PDF
          </a>.
        </div>
      )}
      {actionError && (
        <div role="alert" className="border-b border-rose-200 bg-rose-50 p-2 text-center text-xs font-semibold text-rose-800">
          {actionError}
        </div>
      )}

      {/* Canvas & Sidebar layout */}
      <div className="relative flex flex-1 overflow-hidden bg-slate-100">
        <div className="flex flex-1 flex-col overflow-hidden">
          {/* Toolbar */}
          <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-slate-200 bg-white px-3 py-2">
          {/* Drawing tools */}
          <div className="flex items-center gap-1">
            {(
              [
                { id: 'pen' as ToolId, Icon: PenLine, label: 'Pen' },
                { id: 'highlighter' as ToolId, Icon: Highlighter, label: 'Highlighter' },
                { id: 'text' as ToolId, Icon: Type, label: 'Text' },
                { id: 'eraser' as ToolId, Icon: Eraser, label: 'Eraser' },
              ] as const
            ).map(({ id, Icon, label }) => (
              <button
                key={id}
                type="button"
                disabled={isReadOnly}
                onClick={() => setTool(id)}
                className={`inline-flex items-center gap-1 rounded-[9px] px-2.5 py-1.5 text-[11px] font-semibold ${
                  tool === id
                    ? 'bg-[var(--navy)] text-white'
                    : 'border border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            ))}
          </div>

          <div className="h-5 w-px bg-slate-200" />

          {/* Color palette */}
          <div className="flex items-center gap-1">
            {COLORS.map((c) => (
              <button
                key={c.value}
                type="button"
                disabled={isReadOnly}
                onClick={() => setColor(c.value)}
                title={c.label}
                className={`h-6 w-6 rounded-full border-2 transition-transform hover:scale-110 ${
                  color === c.value ? 'border-slate-700 scale-110' : 'border-slate-300'
                }`}
                style={{ backgroundColor: c.value }}
              />
            ))}
          </div>

          <div className="h-5 w-px bg-slate-200" />

          {/* Stroke widths */}
          <div className="flex items-center gap-1">
            {STROKE_WIDTHS.map((s) => (
              <button
                key={s.value}
                type="button"
                disabled={isReadOnly}
                onClick={() => setStrokeWidth(s.value)}
                className={`rounded-[7px] px-2 py-1 text-[10px] font-semibold ${
                  strokeWidth === s.value
                    ? 'bg-[var(--navy)] text-white'
                    : 'border border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          <div className="h-5 w-px bg-slate-200" />

          {/* History controls */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => updateHistory(undo)}
              disabled={!canUndo(history) || isReadOnly}
              title="Undo"
              className="rounded-[9px] border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => updateHistory(redo)}
              disabled={!canRedo(history) || isReadOnly}
              title="Redo"
              className="rounded-[9px] border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => handleChange([])}
              disabled={isReadOnly}
              title="Clear board"
              className="inline-flex items-center gap-1 rounded-[9px] border border-rose-200 px-2 py-1.5 text-[11px] font-medium text-rose-600 hover:bg-rose-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear
            </button>
          </div>

          <div className="h-5 w-px bg-slate-200" />

          {/* Attach Journal Photo */}
          <div className="flex items-center gap-1">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) {
                  void handleInsertJournalPhoto(file)
                  e.target.value = ''
                }
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isReadOnly || photoUploading}
              title="Upload Journal Photo"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 transition-colors disabled:opacity-40"
            >
              <Camera className="h-3.5 w-3.5 text-slate-600" />
              <span>{photoUploading ? 'Attaching…' : 'Attach Journal Photo'}</span>
            </button>
          </div>
        </div>

        {/* Canvas */}
        <div ref={scrollContainerRef} className="flex flex-1 items-start justify-center overflow-auto p-4">
          {viewMode === 'single' || slides.length <= 1 ? (
            <BoardCanvas
              key={activeSlide.id}
              objects={objects}
              template="blank"
              backgroundUrl={currentBackgroundUrl}
              tool={tool}
              color={color}
              width={strokeWidth}
              zoom={1}
              readOnly={isReadOnly}
              onChange={handleChange}
              className="max-h-full h-full shadow-lg border-slate-300"
            />
          ) : (
            <div className="flex w-full max-w-4xl flex-col gap-6">
              {slides.map((slide, index) => {
                const slidePdfPage = getPdfPage(slide.backgroundUrl)
                const slidePdfSource = slidePdfPage?.sourceUrl || (slide.backgroundUrl && pdfSources.includes(pdfSourceUrl(slide.backgroundUrl)) ? pdfSourceUrl(slide.backgroundUrl) : undefined)
                const slideRendered = slide.backgroundUrl ? renderedPages.get(slide.backgroundUrl) : undefined
                const slideBgUrl = slidePdfSource ? slideRendered || undefined : slide.backgroundUrl

                return (
                  <div
                    key={slide.id}
                    data-slide-index={index}
                    className={`relative rounded-lg ${index === activeSlideIndex ? 'ring-2 ring-blue-500 ring-offset-2' : ''}`}
                    onPointerDown={() => {
                      if (index !== slateRef.current.activeSlideIndex) {
                        updateSlate({ ...slateRef.current, activeSlideIndex: index }, !isPastTimeLimit)
                      }
                    }}
                  >
                    <div className="absolute left-2 top-2 z-10 rounded-md bg-slate-900/70 px-2 py-0.5 text-xs font-semibold text-white">
                      Page {index + 1} of {slides.length}
                    </div>
                    <BoardCanvas
                      key={slide.id}
                      objects={slide.history.present}
                      template="blank"
                      backgroundUrl={slideBgUrl}
                      tool={tool}
                      color={color}
                      width={strokeWidth}
                      zoom={1}
                      readOnly={isReadOnly}
                      onChange={(next: BoardObject[]) => handleScrollChange(index, next)}
                      className="w-full shadow-lg border-slate-300"
                    />
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>

        {/* Collapsible Assignment Brief & Materials Drawer / Sidebar */}
        {briefOpen && (
          <aside
            className="flex w-80 md:w-90 shrink-0 flex-col border-l border-slate-200 bg-white shadow-xl z-20 animate-in slide-in-from-right duration-150"
            data-testid="assignment-brief-drawer"
            aria-label="Assignment Brief and Materials"
          >
            {/* Drawer Header */}
            <div className="flex shrink-0 items-center justify-between border-b border-slate-200 bg-slate-50/80 px-4 py-3">
              <div className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-slate-700" />
                <h3 className="text-xs font-bold text-slate-900">Assignment Brief &amp; Materials</h3>
              </div>
              <button
                type="button"
                onClick={() => setBriefOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-600 transition-colors"
                aria-label="Close brief drawer"
                title="Close"
                data-testid="assignment-brief-close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Drawer Content */}
            <div className="flex-1 overflow-y-auto p-4 space-y-5">
              {/* Section 1: Instructions & Objectives */}
              <div>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Instructions &amp; Objectives
                  </h4>
                  {assignment.due_date && (
                    <span
                      className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600"
                      data-testid="assignment-due-date"
                    >
                      <Calendar className="h-3 w-3 text-slate-400" />
                      Due: {formatDueDate(assignment.due_date)}
                    </span>
                  )}
                </div>

                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  {assignment.instructions ? (
                    <p
                      className="whitespace-pre-wrap text-xs leading-relaxed text-slate-700"
                      data-testid="assignment-instructions"
                    >
                      {assignment.instructions}
                    </p>
                  ) : (
                    <p className="text-xs italic text-slate-400" data-testid="assignment-no-instructions">
                      No specific instructions provided for this assignment.
                    </p>
                  )}

                  {(assignment.objectives?.length ?? 0) > 0 && (
                    <div className="mt-3 border-t border-slate-200 pt-2.5" data-testid="assignment-objectives">
                      <h5 className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Key Objectives
                      </h5>
                      <ul className="space-y-1 list-disc pl-4 text-xs text-slate-700">
                        {assignment.objectives!.map((obj, i) => (
                          <li key={i}>{obj}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </div>

              {/* Section 2: Accompanying Materials & Reference Links */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Attached Materials &amp; Links
                  </h4>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                    {materials.length} {materials.length === 1 ? 'item' : 'items'}
                  </span>
                </div>

                {materials.length === 0 ? (
                  <p
                    className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-3 text-center text-xs text-slate-500"
                    data-testid="no-materials-note"
                  >
                    No extra materials attached to this assignment.
                  </p>
                ) : (
                  <div className="space-y-2.5" data-testid="assignment-materials-list">
                    {materials.map((mat) => {
                      const info = getMaterialDisplayInfo(mat)
                      const MatIcon = info.icon

                      return (
                        <div
                          key={mat.id || mat.url}
                          className="flex flex-col gap-2 rounded-lg border border-slate-200 bg-white p-3 shadow-2xs hover:border-slate-300 transition-colors"
                          data-testid={`material-card-${mat.id || 'item'}`}
                        >
                          <div className="flex items-start gap-2.5">
                            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-slate-100 text-slate-600">
                              <MatIcon className="h-4 w-4" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="truncate text-xs font-bold text-slate-900" title={mat.title}>
                                {mat.title || 'Untitled Material'}
                              </p>
                              <div className="mt-0.5 flex items-center gap-2">
                                <span className="inline-block rounded-sm bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                                  {info.tag}
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="mt-1 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2">
                            <a
                              href={mat.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 transition-colors"
                              data-testid="open-material-external"
                            >
                              <ExternalLink className="h-3.5 w-3.5 text-slate-500" />
                              Open in New Tab
                            </a>

                            {info.isImage && !isReadOnly && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleInsertImageToCanvas(mat.url)}
                                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                                  title="Insert image onto canvas as an object"
                                  data-testid="insert-image-canvas"
                                >
                                  Insert to Canvas
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleUseAsBackground(mat)}
                                  className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2 py-1 text-[11px] font-medium text-blue-700 hover:bg-blue-100 transition-colors"
                                  title="Set as worksheet background"
                                  data-testid="use-as-background"
                                >
                                  Use as Background
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>
          </aside>
        )}
      </div>

      {/* Celebration overlay */}
      {submitted && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-emerald-900/80">
          <div className="rounded-2xl bg-white p-8 text-center shadow-2xl">
            <CheckCircle2 className="mx-auto h-16 w-16 text-emerald-500" />
            <p className="mt-4 text-xl font-bold text-slate-900">Great job! 🎉</p>
            <p className="mt-1 text-sm text-slate-600">Your assignment has been submitted.</p>
          </div>
        </div>
      )}
    </div>
  )
}
